// Archive / folder importer.
// Reads a .rar / .zip / folder / single video, extracts it to a temp folder,
// reads the duration of every media file, then deletes the temp folder.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');

const MEDIA_EXT = new Set([
  '.mp4', '.mov', '.mkv', '.avi', '.webm', '.m4v', '.wmv', '.flv', '.mpg', '.mpeg',
  '.mts', '.m2ts', '.mxf', '.3gp', '.ogv', '.mp3', '.wav', '.aac', '.m4a', '.flac', '.ogg',
]);

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

class ImportError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

function isJunk(rel) {
  const parts = rel.split(/[\\/]/);
  return parts.some((p) => p === '__MACOSX' || p.startsWith('._') || p === '.DS_Store' || p === 'Thumbs.db');
}

function isMedia(rel) {
  return MEDIA_EXT.has(path.extname(rel).toLowerCase()) && !isJunk(rel);
}

async function walk(dir, base = dir, out = []) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await walk(full, base, out);
    else if (e.isFile()) out.push({ full, rel: path.relative(base, full) });
  }
  return out;
}

let mmPromise = null;
function loadMusicMetadata() {
  if (!mmPromise) mmPromise = import('music-metadata');
  return mmPromise;
}

async function probeMedia(file) {
  try {
    const mm = await loadMusicMetadata();
    const meta = await mm.parseFile(file, { duration: true, skipCovers: true });
    const rawDur = meta?.format?.duration;
    const durationSec = Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur * 1000) / 1000 : 0;
    const vTrack = (meta?.format?.trackInfo || []).find((t) => t.video || t.type === 1);
    const rawFps = vTrack?.video?.frameRate || meta?.format?.framerate || 0;
    const vDur = Number.isFinite(vTrack?.duration) && vTrack.duration > 0 ? vTrack.duration : rawDur || 0;
    const fps = Number.isFinite(rawFps) && rawFps > 0 ? Math.round(rawFps * 100) / 100 : 0;
    const frames = rawFps > 0 && vDur > 0 ? Math.round(vDur * rawFps) : 0;
    return { durationSec, fps, frames };
  } catch {
    return { durationSec: 0, fps: 0, frames: 0 };
  }
}

async function extractRar(src, dest, onProgress) {
  const { createExtractorFromFile } = require('node-unrar-js');
  let extractor;
  try {
    extractor = await createExtractorFromFile({ filepath: src, targetPath: dest });
  } catch (e) {
    throw new ImportError('RAR_OPEN', 'RAR file could not be opened: ' + (e.message || e));
  }
  let headers;
  try {
    const list = extractor.getFileList();
    headers = [...list.fileHeaders];
  } catch (e) {
    const msg = String(e.message || e);
    if (/password/i.test(msg)) throw new ImportError('PASSWORD', 'Archive is password protected');
    throw new ImportError('RAR_LIST', msg);
  }
  const wanted = headers.filter((h) => !h.flags.directory && isMedia(h.name));
  if (!wanted.length) return 0;
  const names = wanted.map((h) => h.name);
  let done = 0;
  try {
    const { files } = extractor.extract({ files: names });
    for (const f of files) {
      done += 1;
      onProgress({ phase: 'extract', current: done, total: wanted.length, file: path.basename(f.fileHeader.name) });
      // yield to the event loop so the progress events can flush
      await new Promise((r) => setImmediate(r));
    }
  } catch (e) {
    const msg = String(e.message || e);
    if (/password/i.test(msg)) throw new ImportError('PASSWORD', 'Archive is password protected');
    throw new ImportError('RAR_EXTRACT', msg);
  }
  return wanted.length;
}

async function extractZip(src, dest, onProgress) {
  const extract = require('extract-zip');
  let count = 0;
  await extract(src, {
    dir: dest,
    onEntry: (entry, zipfile) => {
      count += 1;
      onProgress({ phase: 'extract', current: count, total: zipfile.entryCount, file: path.basename(entry.fileName) });
    },
  });
}

/**
 * @param {string} src absolute path
 * @param {(p:object)=>void} onProgress
 * @returns {Promise<{name:string, source:string, kind:string, files:Array}>}
 */
async function analyze(src, onProgress = () => {}) {
  const stat = await fsp.stat(src);
  const base = path.basename(src);
  const ext = path.extname(base).toLowerCase();
  const name = stat.isDirectory() ? base : base.slice(0, base.length - ext.length);

  let tmp = null;
  let list = []; // {full, rel}
  let kind = 'folder';

  try {
    if (stat.isDirectory()) {
      onProgress({ phase: 'scan', current: 0, total: 0 });
      list = (await walk(src)).filter((f) => isMedia(f.rel));
    } else if (ext === '.rar' || ext === '.zip') {
      kind = ext.slice(1);
      tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'roto-import-'));
      onProgress({ phase: 'extract', current: 0, total: 0 });
      if (ext === '.rar') await extractRar(src, tmp, onProgress);
      else await extractZip(src, tmp, onProgress);
      list = (await walk(tmp)).filter((f) => isMedia(f.rel));
    } else if (MEDIA_EXT.has(ext)) {
      kind = 'video';
      list = [{ full: src, rel: base }];
    } else {
      throw new ImportError('UNSUPPORTED', 'Unsupported file type: ' + (ext || base));
    }

    if (!list.length) throw new ImportError('EMPTY', 'No video files were found inside');

    // Strip a single common top-level folder (archives usually contain "ProjectName/…").
    const tops = new Set(list.map((f) => f.rel.split(/[\\/]/)[0]));
    const stripRoot = list.every((f) => f.rel.split(/[\\/]/).length > 1) && tops.size === 1;

    list.sort((a, b) => collator.compare(a.rel, b.rel));

    const files = [];
    let i = 0;
    for (const f of list) {
      i += 1;
      onProgress({ phase: 'probe', current: i, total: list.length, file: path.basename(f.rel) });
      const [st, media] = await Promise.all([fsp.stat(f.full), probeMedia(f.full)]);
      let rel = f.rel.split(path.sep).join('/');
      if (stripRoot) rel = rel.split('/').slice(1).join('/');
      const folder = path.posix.dirname(rel) === '.' ? '' : path.posix.dirname(rel);
      files.push({
        name: path.posix.basename(rel),
        folder,
        size: st.size,
        durationSec: media.durationSec,
        frames: media.frames,
        fps: media.fps,
      });
    }
    return { name, source: base, kind, files };
  } finally {
    if (tmp) fsp.rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { analyze, ImportError, MEDIA_EXT };
