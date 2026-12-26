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
  getActiveContext: () => ipcRenderer.invoke('companion-trade:context'),
  compareLocally: (value) => ipcRenderer.send('companion-trade:compare-local', value),
  onContextRequest: (callback) => {
    const listener = (_event, requestId) => callback(requestId);
    ipcRenderer.on('companion-trade:context-request', listener);
    return () => { ipcRenderer.off('companion-trade:context-request', listener); };
  },
  replyContext: (requestId, value) => ipcRenderer.send('companion-trade:context-reply', requestId, value),
  onCompareLocal: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('companion-trade:compare-local', listener);
    return () => { ipcRenderer.off('companion-trade:compare-local', listener); };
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
