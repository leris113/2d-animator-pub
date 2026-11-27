const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('flipdeskDesktop', {
  isElectron: true,
  platform: process.platform,
  onOpenProjectFile: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('flipdesk:open-project-file', listener);
    return () => ipcRenderer.removeListener('flipdesk:open-project-file', listener);
  },
  getDesktopInfo: () => ipcRenderer.invoke('flipdesk:get-desktop-info'),
});
