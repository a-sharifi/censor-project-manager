const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const { analyze } = require('./importer.cjs');

const isDev = !!process.env.ROTO_DEV;

if (process.env.ROTO_DATA_DIR) app.setPath('userData', process.env.ROTO_DATA_DIR);

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win = null;
const dataFile = () => path.join(app.getPath('userData'), 'data.json');
const backupDir = () => path.join(app.getPath('userData'), 'backups');

/* ---------- storage (atomic JSON + rolling backups) ---------- */
async function readJson(file) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function loadData() {
  const main = await readJson(dataFile());
  if (main) return main;
  // fall back to the newest backup if the main file is missing / corrupted
  try {
    const files = (await fsp.readdir(backupDir())).filter((f) => f.endsWith('.json')).sort().reverse();
    for (const f of files) {
      const d = await readJson(path.join(backupDir(), f));
      if (d) return d;
    }
  } catch {}
  return null;
}

let writing = Promise.resolve();
function saveData(data) {
  writing = writing.then(async () => {
    const file = dataFile();
    await fsp.mkdir(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(data), 'utf8');
    await fsp.rename(tmp, file);
  });
  return writing.then(() => true);
}

async function rotateBackup() {
  try {
    if (!fs.existsSync(dataFile())) return;
    await fsp.mkdir(backupDir(), { recursive: true });
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
    await fsp.copyFile(dataFile(), path.join(backupDir(), `data-${stamp}.json`));
    const files = (await fsp.readdir(backupDir())).filter((f) => f.endsWith('.json')).sort();
    for (const f of files.slice(0, Math.max(0, files.length - 20))) {
      await fsp.rm(path.join(backupDir(), f), { force: true });
    }
  } catch {}
}

/* ---------- invoice PDF ---------- */
let fontCssCache = null;
function invoiceFontCss() {
  if (fontCssCache) return fontCssCache;
  const weights = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800 };
  fontCssCache = Object.entries(weights)
    .map(([name, w]) => {
      const b64 = fs.readFileSync(path.join(__dirname, 'fonts', `Vazirmatn-UI-${name}.woff2`)).toString('base64');
      return `@font-face{font-family:'Vazirmatn UI';font-weight:${w};font-style:normal;src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
    })
    .join('\n');
  return fontCssCache;
}

async function htmlToPdf(html) {
  const tmp = path.join(app.getPath('temp'), `roto-invoice-${Date.now()}.html`);
  await fsp.writeFile(tmp, html, 'utf8');
  const w = new BrowserWindow({
    show: false,
    width: 794,
    height: 1123,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  try {
    await w.loadFile(tmp);
    await w.webContents.executeJavaScript('document.fonts.ready.then(() => true)');
    return await w.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      margins: { marginType: 'none' },
    });
  } finally {
    w.destroy();
    fsp.rm(tmp, { force: true }).catch(() => {});
  }
}

/* ---------- window ---------- */
function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1040,
    minHeight: 680,
    show: false,
    backgroundColor: '#0b0b14',
    title: 'Roto Manager',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://') && !url.startsWith('http://localhost')) e.preventDefault();
  });
  if (isDev) win.loadURL('http://localhost:5173');
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  // Headless self-test used by `npm run smoke` / CI (no effect for normal users).
  if (process.env.ROTO_SMOKE) {
    win.webContents.on('console-message', (_e, level, message) => console.log(`[renderer:${level}]`, message));
    win.webContents.on('did-fail-load', (_e, code, desc) => {
      console.log('SMOKE FAIL load', code, desc);
      app.exit(1);
    });
    win.webContents.on('did-finish-load', async () => {
      try {
        if (process.env.ROTO_SMOKE_HTML) {
          // PDF self-test: render the given HTML file through the real htmlToPdf()
          const html = await fsp.readFile(process.env.ROTO_SMOKE_HTML, 'utf8');
          const pdf = await htmlToPdf(html);
          await fsp.writeFile(process.env.ROTO_SMOKE_PDF_OUT, pdf);
          console.log('SMOKE PDF:', pdf.length, 'bytes');
          app.exit(0);
          return;
        }
        await new Promise((r) => setTimeout(r, 1200));
        const text = await win.webContents.executeJavaScript('document.body.innerText.slice(0,300)');
        console.log('SMOKE TEXT:', JSON.stringify(text));
        if (process.env.ROTO_SMOKE_ARCHIVE) {
          const r = await win.webContents.executeJavaScript(
            `window.roto.analyze(${JSON.stringify(process.env.ROTO_SMOKE_ARCHIVE)}).then(r => r.ok ? ({ok:true,n:r.result.files.length,total:r.result.files.reduce((s,f)=>s+f.durationSec,0),name:r.result.name}) : r)`,
          );
          console.log('SMOKE ANALYZE:', JSON.stringify(r));
        }
        app.exit(0);
      } catch (e) {
        console.log('SMOKE ERROR', e);
        app.exit(1);
      }
    });
  }
}

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  await rotateBackup();
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  writing.finally(() => app.quit());
});

/* ---------- IPC ---------- */
function registerIpc() {
  ipcMain.handle('store:load', () => loadData());
  ipcMain.handle('store:save', (_e, data) => saveData(data));

  ipcMain.handle('dialog:pickSource', async (_e, kind) => {
    const props = kind === 'folder' ? ['openDirectory'] : ['openFile'];
    const res = await dialog.showOpenDialog(win, {
      title: kind === 'folder' ? 'انتخاب پوشه پروژه' : 'انتخاب فایل فشرده پروژه',
      properties: props,
      filters:
        kind === 'folder'
          ? undefined
          : [
              { name: 'Archive / Video', extensions: ['rar', 'zip', 'mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v'] },
              { name: 'All files', extensions: ['*'] },
            ],
    });
    return res.canceled ? null : res.filePaths[0];
  });

  ipcMain.handle('import:analyze', async (e, src) => {
    try {
      const result = await analyze(src, (p) => {
        if (!e.sender.isDestroyed()) e.sender.send('import:progress', p);
      });
      return { ok: true, result };
    } catch (err) {
      return { ok: false, code: err.code || 'ERROR', message: String(err.message || err) };
    }
  });

  ipcMain.handle('file:export', async (_e, { defaultName, content, filters, binary }) => {
    const res = await dialog.showSaveDialog(win, { defaultPath: defaultName, filters });
    if (res.canceled || !res.filePath) return null;
    await fsp.writeFile(res.filePath, binary ? Buffer.from(content, 'base64') : content, binary ? undefined : 'utf8');
    return res.filePath;
  });

  ipcMain.handle('backup:import', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: 'بازیابی نسخه پشتیبان',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (res.canceled) return null;
    return readJson(res.filePaths[0]);
  });

  /* ----- invoices ----- */
  ipcMain.handle('invoice:fontCss', () => invoiceFontCss());

  ipcMain.handle('invoice:pdf', async (_e, { html, defaultName }) => {
    const res = await dialog.showSaveDialog(win, {
      title: 'ذخیره فایل PDF فاکتور',
      defaultPath: defaultName,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (res.canceled || !res.filePath) return null;
    const pdf = await htmlToPdf(html);
    await fsp.writeFile(res.filePath, pdf);
    return res.filePath;
  });

  ipcMain.handle('app:showFile', (_e, p) => shell.showItemInFolder(p));
  ipcMain.handle('app:openDataDir', () => shell.openPath(app.getPath('userData')));
  ipcMain.handle('app:openUrl', (_e, url) => {
    if (typeof url === 'string' && /^https:\/\//.test(url)) return shell.openExternal(url);
    return false;
  });
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    dataDir: app.getPath('userData'),
    platform: process.platform,
  }));

  /* ----- auto-update check & download from GitHub Releases ----- */
  const cmpVer = (a, b) => {
    const pa = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i += 1) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    }
    return 0;
  };

  ipcMain.handle('app:checkUpdate', async () => {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch('https://api.github.com/repos/a-sharifi/censor-project-manager/releases/latest', {
        headers: { 'User-Agent': 'Roto-Manager-Updater', Accept: 'application/vnd.github+json' },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const rel = await res.json();
      const current = app.getVersion();
      const latest = String(rel.tag_name || '').replace(/^v/i, '');
      const hasUpdate = !!latest && cmpVer(latest, current) > 0;
      const assets = rel.assets || [];
      let asset = null;
      if (process.platform === 'win32') {
        asset = assets.find((a) => /\.exe$/i.test(a.name)) || assets.find((a) => /\.zip$/i.test(a.name));
      } else if (process.platform === 'linux') {
        asset = process.env.APPIMAGE
          ? assets.find((a) => /\.AppImage$/i.test(a.name)) || assets.find((a) => /\.deb$/i.test(a.name))
          : assets.find((a) => /\.deb$/i.test(a.name)) || assets.find((a) => /\.AppImage$/i.test(a.name));
      }
      return {
        ok: true,
        current,
        latest,
        hasUpdate,
        url: rel.html_url || 'https://github.com/a-sharifi/censor-project-manager/releases',
        notes: rel.body || '',
        asset: asset ? { name: asset.name, url: asset.browser_download_url, size: asset.size } : null,
      };
    } catch (e) {
      return { ok: false, error: String(e.message || e) };
    }
  });

  ipcMain.handle('app:downloadUpdate', async (e, { url, name }) => {
    if (!url || !/^https:\/\/github\.com\//.test(url)) return { ok: false, error: 'Invalid URL' };
    try {
      const safeName = path.basename(name || 'roto-manager-update');
      const dest = path.join(app.getPath('downloads'), safeName);
      const res = await fetch(url, { headers: { 'User-Agent': 'Roto-Manager-Updater' } });
      if (!res.ok || !res.body) return { ok: false, error: `HTTP ${res.status}` };
      const total = Number(res.headers.get('content-length') || 0);
      let received = 0;
      const out = fs.createWriteStream(dest);
      const reader = res.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        out.write(Buffer.from(value));
        received += value.byteLength;
        if (!e.sender.isDestroyed()) {
          e.sender.send('update:progress', { received, total, pct: total ? received / total : 0 });
        }
      }
      await new Promise((resolve, reject) => {
        out.end(resolve);
        out.on('error', reject);
      });
      if (/\.AppImage$/i.test(dest)) {
        await fsp.chmod(dest, 0o755).catch(() => {});
        shell.showItemInFolder(dest);
      } else {
        await shell.openPath(dest);
      }
      return { ok: true, path: dest };
    } catch (err) {
      return { ok: false, error: String(err.message || err) };
    }
  });
}
