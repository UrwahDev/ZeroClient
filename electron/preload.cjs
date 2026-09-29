const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("peraDesktop", {
  platform: process.platform,
  minimize: () => ipcRenderer.invoke("window:minimize"),
  maximize: () => ipcRenderer.invoke("window:maximize"),
  close: () => ipcRenderer.invoke("window:close"),
  storeRead: () => ipcRenderer.invoke("store:read"),
  storeWrite: (data) => ipcRenderer.invoke("store:write", data),
  authSessionRead: () => ipcRenderer.invoke("auth:readSession"),
  authSessionWrite: (data) => ipcRenderer.invoke("auth:writeSession", data),
  authSessionClear: () => ipcRenderer.invoke("auth:clearSession"),
  pickFile: (options) => ipcRenderer.invoke("dialog:pickFile", options),
  pickFolder: (options) => ipcRenderer.invoke("dialog:pickFolder", options),
  openPath: (targetPath) => ipcRenderer.invoke("path:open", targetPath),
  showItemInFolder: (targetPath) => ipcRenderer.invoke("path:showItem", targetPath),
  ensureProfileFolders: (profileId) => ipcRenderer.invoke("profile:ensureFolders", profileId),
  scanProfileContent: (payload) => ipcRenderer.invoke("profile:scanContent", payload),
  importModpack: (payload) => ipcRenderer.invoke("profile:importModpack", payload),
  deleteProfileFiles: (profileId) => ipcRenderer.invoke("profile:deleteFiles", profileId),
  resolveContentIcon: (payload) => ipcRenderer.invoke("content:resolveIcon", payload),
  installModrinthContent: (payload) => ipcRenderer.invoke("modrinth:installContent", payload),
  uninstallModrinthContent: (payload) => ipcRenderer.invoke("modrinth:uninstallContent", payload),
  cancelContentInstall: (installId) => ipcRenderer.invoke("modrinth:cancelContentInstall", installId),
  onContentInstallProgress: (callback) => {
    const listener = (_event, update) => callback(update);
    ipcRenderer.on("modrinth:contentInstallProgress", listener);
    return () => ipcRenderer.removeListener("modrinth:contentInstallProgress", listener);
  },
  installMinecraftVersion: (payload) => ipcRenderer.invoke("minecraft:installVersion", payload),
  getMinecraftInstallation: (payload) => ipcRenderer.invoke("minecraft:getInstallation", payload),
  launchMinecraft: (payload) => ipcRenderer.invoke("minecraft:launch", payload),
  stopMinecraft: (payload) => ipcRenderer.invoke("minecraft:stop", payload),
  cancelMinecraftInstall: (installId) => ipcRenderer.invoke("minecraft:cancelInstall", installId),
  onMinecraftInstallProgress: (callback) => {
    const listener = (_event, update) => callback(update);
    ipcRenderer.on("minecraft:installProgress", listener);
    return () => ipcRenderer.removeListener("minecraft:installProgress", listener);
  },
  onMinecraftLaunchUpdate: (callback) => {
    const listener = (_event, update) => callback(update);
    ipcRenderer.on("minecraft:launchUpdate", listener);
    return () => ipcRenderer.removeListener("minecraft:launchUpdate", listener);
  },
  downloadFile: (payload) => ipcRenderer.invoke("desktop:downloadFile", payload),
  cancelDownload: (downloadId) => ipcRenderer.invoke("desktop:cancelDownload", downloadId),
  onDownloadProgress: (callback) => {
    const listener = (_event, update) => callback(update);
    ipcRenderer.on("desktop:downloadProgress", listener);
    return () => ipcRenderer.removeListener("desktop:downloadProgress", listener);
  },
  installModrinthModpack: (payload) => ipcRenderer.invoke("modrinth:installModpack", payload),
  cancelModrinthInstall: (installId) => ipcRenderer.invoke("modrinth:cancelInstall", installId),
  onInstallProgress: (callback) => {
    const listener = (_event, update) => callback(update);
    ipcRenderer.on("modrinth:installProgress", listener);
    return () => ipcRenderer.removeListener("modrinth:installProgress", listener);
  },
  setDiscordPresenceEnabled: (enabled) => ipcRenderer.invoke("discord:setEnabled", enabled),
  updateDiscordActivity: (payload) => ipcRenderer.invoke("discord:updateActivity", payload),
  clearDiscordActivity: () => ipcRenderer.invoke("discord:clearActivity"),
  showDesktopNotification: (payload) => ipcRenderer.invoke("desktop:notify", payload),
});
