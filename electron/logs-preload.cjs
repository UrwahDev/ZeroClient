const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("zeroLogs", {
  minimize: () => ipcRenderer.invoke("logsWindow:minimize"),
  maximize: () => ipcRenderer.invoke("logsWindow:maximize"),
  closeWindow: () => ipcRenderer.invoke("logsWindow:close"),
  openLogsFolder: () => ipcRenderer.invoke("logsWindow:openLogsFolder"),
  focusSettings: () => ipcRenderer.invoke("logsWindow:focusMainSettings"),
  closeGame: () => ipcRenderer.invoke("logsWindow:closeGame"),
  onInit: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("installer-log:init", listener);
    return () => ipcRenderer.removeListener("installer-log:init", listener);
  },
  onUpdate: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("installer-log:update", listener);
    return () => ipcRenderer.removeListener("installer-log:update", listener);
  },
});
