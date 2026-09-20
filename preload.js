const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  // 視窗選擇
  openWindowSelector: () => ipcRenderer.send("open-window-selector"),
  requestWindowsList: () => ipcRenderer.send("request-windows-list"),
  onWindowsList: (cb) => ipcRenderer.on("windows-list", (e, d) => cb(d)),
  onWindowsListError: (cb) =>
    ipcRenderer.on("windows-list-error", (e, d) => cb(d)),
  selectWindow: (t) => ipcRenderer.send("window-selected", t),

  // 技能觸發
  onSkillTriggered: (cb) => ipcRenderer.on("skill-triggered", (e, d) => cb(d)),

  // 通知
  showNotification: (d) => ipcRenderer.send("show-notification", d),
  onShowNotification: (cb) =>
    ipcRenderer.on("show-notification", (e, d) => cb(d)),

  // 快捷鍵
  updateHotkey: (d) => ipcRenderer.send("update-hotkey", d),
  onHotkeyUpdated: (cb) => ipcRenderer.on("hotkey-updated", (e, d) => cb(d)),

  // 技能設定（含 muted）
  updateSkillConfig: (d) => ipcRenderer.send("update-skill-config", d),

  // 設定
  onSettingsLoaded: (cb) => ipcRenderer.on("settings-loaded", (e, d) => cb(d)),

  // 視窗控制
  minimizeWindow: () => ipcRenderer.send("minimize-window"),
  closeWindow: () => ipcRenderer.send("close-window"),

  // 設定視窗
  openSettings: () => ipcRenderer.send("open-settings"),

  // ★ 時鐘視窗
  openClockWindow: () => ipcRenderer.send("open-clock-window"),
  closeClockWindow: () => ipcRenderer.send("close-clock-window"),

  // ★ 時鐘：10秒計時快捷鍵
  updateClockHotkey: (h) => ipcRenderer.send("update-clock-hotkey", h),
  onClockReset: (cb) => ipcRenderer.on("clock-reset", () => cb()),
  onClockSettingsLoaded: (cb) =>
    ipcRenderer.on("clock-settings-loaded", (e, d) => cb(d)),

  // 螢幕選擇
  updateNotifScreen: (v) => ipcRenderer.send("update-notif-screen", v),

  // 自定義技能
  addCustomSkill: (s) => ipcRenderer.send("add-custom-skill", s),
  updateCustomSkill: (s) => ipcRenderer.send("update-custom-skill", s),
  deleteCustomSkill: (id) => ipcRenderer.send("delete-custom-skill", id),
  getCustomSkills: () => ipcRenderer.invoke("get-custom-skills"),
  onCustomSkillsUpdated: (cb) =>
    ipcRenderer.on("custom-skills-updated", (e, d) => cb(d)),
  onCustomSkillsLoaded: (cb) =>
    ipcRenderer.on("custom-skills-loaded", (e, d) => cb(d)),

  // 重置技能
  resetSkill: (skillId) => ipcRenderer.send("reset-skill", skillId),
  onSkillReset: (cb) =>
    ipcRenderer.on("skill-reset", (e, skillId) => cb(skillId)),

  // Monster 計時器
  triggerMonster: () => ipcRenderer.send("trigger-monster"),
  updateMonsterHotkey: (h) => ipcRenderer.send("update-monster-hotkey", h),
  resetMonster: () => ipcRenderer.send("reset-monster"),
  updateMonsterCooldown: (v) => ipcRenderer.send("update-monster-cooldown", v),
  onClockMonsterUpdate: (cb) =>
    ipcRenderer.on("clock-monster-update", (e, d) => cb(d)),

  // ★ 設定頁即時同步
  onSkillVisibilityChanged: (cb) =>
    ipcRenderer.on("skill-visibility-changed", (e, d) => cb(d)),

  // ★ 黑水計時器（時鐘視窗內）
  updateClockBWCooldown: (v) => ipcRenderer.send("update-clock-bw-cooldown", v),
  onClockBWUpdate: (cb) => ipcRenderer.on("clock-bw-update", (e, d) => cb(d)),
});
