// Bridge to Electron (window.roto). Falls back to a browser mock so the UI can be previewed with `npm run web`.
const mockFiles = (n, seed) => {
  let s = seed;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  return Array.from({ length: n }, (_, i) => {
    const durationSec = Math.round((0.5 + rnd() * 9) * 1000) / 1000;
    return {
      name: `${i + 1}${rnd() > 0.8 ? '-' + (1 + Math.floor(rnd() * 3)) : ''}.mp4`,
      folder: '',
      size: Math.round(300000 + rnd() * 3e6),
      durationSec,
      fps: 24,
      frames: Math.round(durationSec * 24),
    };
  });
};

const mock = {
  isElectron: false,
  async load() {
    if (import.meta.env.DEV && location.search.includes('demo')) {
      const { makeDemo } = await import('./demo.js');
      const d = makeDemo();
      if (location.search.includes('light')) d.settings.theme = 'light';
      return d;
    }
    try {
      return JSON.parse(localStorage.getItem('roto-data') || 'null');
    } catch {
      return null;
    }
  },
  async save(d) {
    localStorage.setItem('roto-data', JSON.stringify(d));
    return true;
  },
  async pickSource() {
    return '/mock/Demo Heiress roto 180s.rar';
  },
  pathForFile: (f) => `/mock/${f.name}`,
  async analyze(src) {
    await new Promise((r) => setTimeout(r, 400));
    const base = src.split('/').pop();
    return {
      ok: true,
      result: {
        name: base.replace(/\.[^.]+$/, ''),
        source: base,
        kind: 'rar',
        files: mockFiles(24, base.length * 7),
      },
    };
  },
  onProgress: () => () => {},
  async exportFile({ defaultName, content, binary }) {
    const blob = new Blob([binary ? Uint8Array.from(atob(content), (c) => c.charCodeAt(0)) : content]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = defaultName;
    a.click();
    return defaultName;
  },
  async importBackup() {
    return null;
  },
  async invoiceFontCss() {
    return '';
  },
  async invoicePdf({ html, defaultName }) {
    // Browser preview only: open the invoice in a new tab so it can be printed to PDF.
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(html);
      w.document.close();
    }
    return defaultName;
  },
  async showFile() {},
  async openDataDir() {},
  async openUrl(url) {
    if (url) window.open(url, '_blank');
  },
  async info() {
    return { version: 'web', dataDir: 'localStorage', platform: 'web' };
  },
  async checkUpdate() {
    return { ok: true, current: '1.4.0', latest: '1.4.0', hasUpdate: false };
  },
  async downloadUpdate() {
    return { ok: false, error: 'Desktop app only' };
  },
  onUpdateProgress: () => () => {},
};

export const api = typeof window !== 'undefined' && window.roto ? window.roto : mock;
