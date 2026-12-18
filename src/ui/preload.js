const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('fenix', {
  orden: (nombre, dato) => ipcRenderer.send('ui', nombre, dato),
  sugerir: (t) => ipcRenderer.invoke('ui-sugerir', t),
  alEstado: (fn) => ipcRenderer.on('estado', (_e, s) => fn(s)),
  alEvento: (fn) => ipcRenderer.on('evento', (_e, n, d) => fn(n, d)),
});
