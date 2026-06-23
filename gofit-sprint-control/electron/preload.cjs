const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("gofitDesktop", {
  openDisplay: () => ipcRenderer.invoke("gofit:open-display"),
  showAdmin: () => ipcRenderer.invoke("gofit:show-admin"),
});
