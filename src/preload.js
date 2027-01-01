const { contextBridge, ipcRenderer } = require('electron')
const sends = ['send', 'stop', 'answer', 'settings', 'sign-in', 'hide', 'fresh', 'want-focus', 'talk', 'teach', 'pcm', 'speaking', 'say-aloud', 'mic-state', 'zones', 'drag']
contextBridge.exposeInMainWorld('juno', {
  on: (f) => ipcRenderer.on('juno', (_e, m) => f(m)),
  tell: (name, value) => { if (sends.includes(name)) ipcRenderer.send(name, value) },
  ready: () => ipcRenderer.invoke('ready'),
  record: (on) => ipcRenderer.invoke('record', on),
  shortcut: (s) => ipcRenderer.invoke('shortcut', s),
  auth: () => ipcRenderer.invoke('auth')
})
