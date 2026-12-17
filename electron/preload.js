// Strict bridge: web pages can only use these named channels. No Node access in pages.
const { contextBridge, ipcRenderer } = require('electron');
const SEND = ['mic:state', 'cmd', 'clap', 'task:hide', 'task:expand', 'settings-changed'];
const ON = ['listener:config', 'task:prompt', 'task:stop', 'task:read', 'task:wake'];
contextBridge.exposeInMainWorld('zeno', {
  isElectron: true,
  send: (c, p) => { if (SEND.includes(c)) ipcRenderer.send(c, p); },
  on: (c, f) => { if (!ON.includes(c)) return () => {}; const h = (_e, p) => f(p); ipcRenderer.on(c, h); return () => ipcRenderer.removeListener(c, h); },
  getToken: () => ipcRenderer.invoke('get-token'),
});
