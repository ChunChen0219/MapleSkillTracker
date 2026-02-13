const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  // 視窗選擇
  openWindowSelector: () => ipcRenderer.send("open-window-selector"),
  requestWindowsList: () => ipcRenderer.send("request-windows-list"),
  onWindowsList: (callback) =>
    ipcRenderer.on("windows-list", (e, data) => callback(data)),
  onWindowsListError: (callback) =>
    ipcRenderer.on("windows-list-error", (e, data) => callback(data)),
  selectWindow: (title) => ipcRenderer.send("window-selected", title),

  // 技能觸發
  onSkillTriggered: (callback) =>
    ipcRenderer.on("skill-triggered", (e, data) => callback(data)),

  // 通知
  showNotification: (data) => ipcRenderer.send("show-notification", data),
  onShowNotification: (callback) =>
    ipcRenderer.on("show-notification", (e, data) => callback(data)),

  // 快捷鍵
  updateHotkey: (data) => ipcRenderer.send("update-hotkey", data),
  onHotkeyUpdated: (callback) =>
    ipcRenderer.on("hotkey-updated", (e, data) => callback(data)),

  // 技能設定
  updateSkillConfig: (data) => ipcRenderer.send("update-skill-config", data),

  // 設定
  onSettingsLoaded: (callback) =>
    ipcRenderer.on("settings-loaded", (e, data) => callback(data)),

  // 視窗控制
  minimizeWindow: () => ipcRenderer.send("minimize-window"),
  closeWindow: () => ipcRenderer.send("close-window"),
});
