const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    togglePin: () => ipcRenderer.invoke('toggle-pin'),
    getPin: () => ipcRenderer.invoke('get-pin'),
    hideWindow: () => ipcRenderer.send('hide-window'),
    showNotification: (data) => ipcRenderer.send('show-notification', data),
    onWindowShown: (callback) => {
        const handler = () => callback();
        ipcRenderer.on('window-shown', handler);
        return () => {
            ipcRenderer.removeListener('window-shown', handler);
        };
    },
    isElectron: true
});