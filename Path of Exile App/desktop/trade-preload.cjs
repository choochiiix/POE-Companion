const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Set();
let latest;
ipcRenderer.on('companion-trade:item', (_event, value) => {
  if (typeof value?.text !== 'string' || typeof value.league !== 'string') return;
  if (!listeners.size) latest = value;
  for (const listener of listeners) listener(value);
});

contextBridge.exposeInMainWorld('companionTrade', {
  configure: (value) => ipcRenderer.invoke('companion-trade:configure', value),
  getSettings: () => ipcRenderer.invoke('companion-trade:settings'),
  onSettingsChanged: (callback) => {
    const listener = (_event, settings) => callback(settings);
    ipcRenderer.on('companion-trade:changed', listener);
    return () => { ipcRenderer.off('companion-trade:changed', listener); };
  },
  onItem: (callback) => {
    if (typeof callback !== 'function') return () => {};
    listeners.add(callback);
    if (latest !== undefined) {
      const value = latest;
      latest = undefined;
      callback(value);
    }
    return () => { listeners.delete(callback); };
  },
  dismiss: () => { ipcRenderer.send('companion-trade:dismiss'); },
});
