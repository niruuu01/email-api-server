const { contextBridge, ipcRenderer } = require('electron');

// Expose limited IPC methods to the renderer
contextBridge.exposeInMainWorld('electronAPI', {
  // Used by printService to print HTML via system dialog
  printHTML: (html) => ipcRenderer.invoke('print-html', html),

  // Generic invoke used by emailService (send-otp-email, send-test-email)
  invoke: (channel, payload) => ipcRenderer.invoke(channel, payload),
});