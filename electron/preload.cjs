const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('roto', {
  isElectron: true,
  load: () => ipcRenderer.invoke('store:load'),
  save: (data) => ipcRenderer.invoke('store:save', data),
  pickSource: (kind) => ipcRenderer.invoke('dialog:pickSource', kind),
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  analyze: (src) => ipcRenderer.invoke('import:analyze', src),
  onProgress: (cb) => {
    const h = (_e, p) => cb(p);
    ipcRenderer.on('import:progress', h);
    return () => ipcRenderer.removeListener('import:progress', h);
  },
  exportFile: (opts) => ipcRenderer.invoke('file:export', opts),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  invoiceFontCss: () => ipcRenderer.invoke('invoice:fontCss'),
  invoicePdf: (opts) => ipcRenderer.invoke('invoice:pdf', opts),
  showFile: (p) => ipcRenderer.invoke('app:showFile', p),
  openDataDir: () => ipcRenderer.invoke('app:openDataDir'),
  openUrl: (url) => ipcRenderer.invoke('app:openUrl', url),
  info: () => ipcRenderer.invoke('app:info'),
  checkUpdate: () => ipcRenderer.invoke('app:checkUpdate'),
  downloadUpdate: (opts) => ipcRenderer.invoke('app:downloadUpdate', opts),
  onUpdateProgress: (cb) => {
    const h = (_e, p) => cb(p);
    ipcRenderer.on('update:progress', h);
    return () => ipcRenderer.removeListener('update:progress', h);
  },
});
