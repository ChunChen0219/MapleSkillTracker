const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  desktopCapturer,
} = require("electron");
const path = require("path");
const fs = require("fs");
const { uIOhook } = require("uiohook-napi");

let mainWindow;
let windowSelectorWindow;
let clockWindow;
let settingsWindow;
let monitoringInterval;

// ── 通知堆疊 ──────────────────────────────────────────────
const NOTIF_WIDTH = 300;
const NOTIF_HEIGHT = 100;
const NOTIF_GAP = 8;
const NOTIF_MARGIN = 20;
const NOTIF_DURATION = 3500;
const activeNotifs = [];
let notifIdCounter = 0;

// ── 設定檔 ────────────────────────────────────────────────
const settingsPath = path.join(app.getPath("userData"), "settings.json");

let settings = {
  hotkeys: {
    seagull: "KeyV",
    octopus: "KeyB",
    bullseye: "KeyN",
    infinity: "KeyM",
    holyShield: "KeyH",
    blackwater: "KeyJ",
    blackwater2: null,
  },
  clockHotkey: null,
  windowPosition: { x: 100, y: 100 },
  skills: {
    seagull: { cooldown: 5, earlyNotify: 0, muted: false, sound: null },
    octopus: { cooldown: 10, earlyNotify: 0, muted: false },
    bullseye: { duration: 31, earlyNotify: 5, muted: false },
    infinity: { cooldown: 420, earlyNotify: 0, muted: false },
    holyShield: { cooldown: 180, earlyNotify: 0, muted: false },
    blackwater: { cooldown: 70, earlyNotify: 5, muted: false },
    blackwater2: { cooldown: 70, earlyNotify: 5, muted: false },
  },
  clock: {
    monsterCooldown: 45,
    monsterHotkey: null,
  },
  notifScreen: "cursor", // "cursor" | "primary" | "secondary"
  customSkills: [], // 使用者自定義技能
};

// ── 設定管理 ──────────────────────────────────────────────
function loadSettings() {
  try {
    if (fs.existsSync(settingsPath)) {
      settings = deepMerge(
        settings,
        JSON.parse(fs.readFileSync(settingsPath, "utf8"))
      );
      console.log("✅ 設定載入");
    }
  } catch (e) {
    console.error("❌ 設定載入失敗:", e);
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
  } catch (e) {
    console.error("❌ 設定儲存失敗:", e);
  }
}

function deepMerge(target, source) {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (
      source[key] !== null &&
      source[key] !== undefined &&
      typeof source[key] === "object" &&
      !Array.isArray(source[key]) &&
      target[key] !== null &&
      typeof target[key] === "object"
    ) {
      result[key] = deepMerge(target[key], source[key]);
    } else if (source[key] !== undefined) {
      result[key] = source[key];
    }
    // source[key] === undefined 時保留 target 的預設值
  }
  return result;
}

// ── 主視窗 ────────────────────────────────────────────────
function createMainWindow() {
  const { x, y } = settings.windowPosition;
  mainWindow = new BrowserWindow({
    width: 320,
    height: 800, // 多一張黑水備用卡片
    x,
    y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadFile("index.html");
  loadSettings();
  monsterCooldown = settings.clock?.monsterCooldown || 45; // ★ 確保初始值正確
  setupKeyboardHooks();

  mainWindow.on("moved", () => {
    const b = mainWindow.getBounds();
    settings.windowPosition = { x: b.x, y: b.y };
    saveSettings();
  });

  // ★ 每秒重新強制置頂（對抗全螢幕遊戲）
  setInterval(() => {
    if (mainWindow && !mainWindow.isDestroyed())
      mainWindow.setAlwaysOnTop(true, "screen-saver");
    if (clockWindow && !clockWindow.isDestroyed())
      clockWindow.setAlwaysOnTop(true, "screen-saver");
    // 通知視窗也重新置頂
    activeNotifs.forEach(({ win }) => {
      if (!win.isDestroyed()) win.setAlwaysOnTop(true, "screen-saver");
    });
  }, 1000);

  mainWindow.webContents.on("did-finish-load", () => {
    mainWindow.webContents.send("settings-loaded", settings);
  });
}

// ── 設定視窗 ──────────────────────────────────────────
function createSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 520,
    height: 560,
    frame: true,
    resizable: false,
    parent: mainWindow,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  settingsWindow.setMenu(null);
  settingsWindow.loadFile("settings.html");

  settingsWindow.webContents.on("did-finish-load", () => {
    settingsWindow.webContents.send("settings-loaded", settings);
    settingsWindow.webContents.send(
      "custom-skills-loaded",
      settings.customSkills || []
    );
  });

  settingsWindow.on("closed", () => {
    settingsWindow = null;
  });
}

// ── 時鐘視窗 ──────────────────────────────────────────────
function createClockWindow() {
  if (clockWindow && !clockWindow.isDestroyed()) {
    clockWindow.focus();
    return;
  }

  clockWindow = new BrowserWindow({
    width: 600,
    height: 260,
    minWidth: 200,
    minHeight: 150,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: true,
    movable: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  clockWindow.loadFile("clock.html");

  clockWindow.webContents.on("did-finish-load", () => {
    clockWindow.webContents.send("clock-settings-loaded", {
      clockHotkey: settings.clockHotkey,
      bwCooldown: settings.skills.blackwater?.cooldown || 70, // ★ 防呆
      bwEarlyNotify: settings.skills.blackwater?.earlyNotify || 0,
      monsterCooldown: settings.clock.monsterCooldown || 45,
      monsterHotkey: settings.clock.monsterHotkey || null,
    });
  });

  clockWindow.on("closed", () => {
    clockWindow = null;
  });
}

// ── 鍵盤監聽 ──────────────────────────────────────────────
function setupKeyboardHooks() {
  uIOhook.on("keydown", (e) => {
    // 技能快捷鍵（隱藏技能完全略過）
    for (const skillId of Object.keys(settings.hotkeys)) {
      const hk = settings.hotkeys[skillId];
      if (!hk) continue;
      if (settings.skills[skillId]?.muted) continue; // ★ 隱藏 = 停用
      if (matchesHotkey(e.keycode, hk)) {
        if (mainWindow && !mainWindow.isDestroyed())
          mainWindow.webContents.send("skill-triggered", skillId);

        // 黑水觸發時同步時鐘視窗
        if (skillId === "blackwater") syncBWToClockWindow();
      }
    }

    // 時鐘10秒重置
    if (
      settings.clockHotkey &&
      matchesHotkey(e.keycode, settings.clockHotkey)
    ) {
      if (clockWindow && !clockWindow.isDestroyed())
        clockWindow.webContents.send("clock-reset");
    }

    // Monster 快捷鍵
    if (
      settings.clock.monsterHotkey &&
      matchesHotkey(e.keycode, settings.clock.monsterHotkey)
    ) {
      triggerMonsterClock();
    }

    // 自定義技能快捷鍵
    if (settings.customSkills) {
      for (const cs of settings.customSkills) {
        if (cs.hotkey && matchesHotkey(e.keycode, cs.hotkey)) {
          if (cs.muted) continue;
          if (mainWindow && !mainWindow.isDestroyed())
            mainWindow.webContents.send("skill-triggered", cs.id);
        }
      }
    }
  });

  uIOhook.start();
  console.log("✅ 鍵盤監聽啟動");
}

// ── 黑水計時器（時鐘視窗獨立） ──────────────────────────
let bwClockRemaining = 0;
let bwClockIsReady = true;
let bwClockTimer = null;

// ── Monster 計時器 ────────────────────────────────────────
let monsterCooldown = 45; // 會在 app ready 後從 settings 覆蓋
let monsterRemaining = 0;
let monsterIsReady = true;
let monsterTimer = null;

// 當主視窗黑水觸發時也同步到時鐘視窗
function syncBWToClockWindow() {
  if (!bwClockIsReady) return;
  bwClockIsReady = false;
  bwClockRemaining = settings.skills.blackwater.cooldown || 70; // ★ 防呆
  broadcastBW();

  if (bwClockTimer) clearInterval(bwClockTimer);
  bwClockTimer = setInterval(() => {
    bwClockRemaining--;
    broadcastBW();
    if (bwClockRemaining <= 0) {
      clearInterval(bwClockTimer);
      bwClockIsReady = true;
      broadcastBW();
    }
  }, 1000);
}

function broadcastBW() {
  if (clockWindow && !clockWindow.isDestroyed()) {
    clockWindow.webContents.send("clock-bw-update", {
      remaining: bwClockRemaining,
      isReady: bwClockIsReady,
      cooldown: settings.skills.blackwater?.cooldown || 70, // ★ 同步分母
    });
  }
}

function broadcastMonster() {
  if (clockWindow && !clockWindow.isDestroyed()) {
    clockWindow.webContents.send("clock-monster-update", {
      remaining: monsterRemaining,
      isReady: monsterIsReady,
      cooldown: monsterCooldown,
    });
  }
}

function triggerMonsterClock() {
  if (!monsterIsReady) return;
  monsterIsReady = false;
  monsterRemaining = monsterCooldown;
  broadcastMonster();
  monsterTimer = setInterval(() => {
    monsterRemaining--;
    broadcastMonster();
    if (monsterRemaining <= 0) {
      clearInterval(monsterTimer);
      monsterIsReady = true;
      broadcastMonster();
    }
  }, 1000);
}

function resetMonsterClock() {
  if (monsterTimer) {
    clearInterval(monsterTimer);
    monsterTimer = null;
  }
  monsterIsReady = true;
  monsterRemaining = 0;
  broadcastMonster();
}

// ── 按鍵對應表 ────────────────────────────────────────────
function matchesHotkey(keyCode, hotkeyString) {
  if (!hotkeyString) return false;
  const keyMap = {
    KeyA: 30,
    KeyB: 48,
    KeyC: 46,
    KeyD: 32,
    KeyE: 18,
    KeyF: 33,
    KeyG: 34,
    KeyH: 35,
    KeyI: 23,
    KeyJ: 36,
    KeyK: 37,
    KeyL: 38,
    KeyM: 50,
    KeyN: 49,
    KeyO: 24,
    KeyP: 25,
    KeyQ: 16,
    KeyR: 19,
    KeyS: 31,
    KeyT: 20,
    KeyU: 22,
    KeyV: 47,
    KeyW: 17,
    KeyX: 45,
    KeyY: 21,
    KeyZ: 44,
    Digit0: 11,
    Digit1: 2,
    Digit2: 3,
    Digit3: 4,
    Digit4: 5,
    Digit5: 6,
    Digit6: 7,
    Digit7: 8,
    Digit8: 9,
    Digit9: 10,
    F1: 59,
    F2: 60,
    F3: 61,
    F4: 62,
    F5: 63,
    F6: 64,
    F7: 65,
    F8: 66,
    F9: 67,
    F10: 68,
    F11: 87,
    F12: 88,
    Ctrl: 29,
    CtrlRight: 3613,
    Alt: 56,
    AltRight: 3640,
    Shift: 42,
    ShiftRight: 54,
    ArrowUp: 57416,
    ArrowDown: 57424,
    ArrowLeft: 57419,
    ArrowRight: 57421,
    Delete: 3667,
    Insert: 3666,
    Home: 3655,
    End: 3663,
    PageUp: 3657,
    PageDown: 3665,
    NumDelete: 61000,
    NumInsert: 61002,
    NumHome: 61003,
    NumEnd: 61007,
    NumPageUp: 61001,
    NumPageDown: 61009,
    Numpad0: 82,
    Numpad1: 79,
    Numpad2: 80,
    Numpad3: 81,
    Numpad4: 75,
    Numpad5: 76,
    Numpad6: 77,
    Numpad7: 71,
    Numpad8: 72,
    Numpad9: 73,
    NumpadAdd: 78,
    NumpadSubtract: 74,
    NumpadMultiply: 55,
    NumpadDivide: 57397,
    NumpadEnter: 57372,
    NumpadDecimal: 83,
    Space: 57,
    Enter: 28,
    Tab: 15,
    Backspace: 14,
    Minus: 12,
    Equal: 13,
    BracketLeft: 26,
    BracketRight: 27,
    Backslash: 43,
    Semicolon: 39,
    Quote: 40,
    Comma: 51,
    Period: 52,
    Slash: 53,
    Backquote: 41,
  };
  return keyMap[hotkeyString] === keyCode;
}

// ── 通知堆疊 ──────────────────────────────────────────────
function createNotificationWindow(skillData) {
  let targetDisplay;
  const allDisplays = screen.getAllDisplays();
  const notifScreen = settings.notifScreen || "cursor";

  if (notifScreen === "primary") {
    targetDisplay = screen.getPrimaryDisplay();
  } else if (notifScreen === "secondary") {
    const primary = screen.getPrimaryDisplay();
    targetDisplay = allDisplays.find((d) => d.id !== primary.id) || primary;
  } else {
    // cursor（預設）
    const cursorPoint = screen.getCursorScreenPoint();
    targetDisplay = screen.getDisplayNearestPoint(cursorPoint);
  }
  const { width, height, x: dx, y: dy } = targetDisplay.workArea;

  const posX = dx + width - NOTIF_WIDTH - NOTIF_MARGIN;
  const posY =
    dy +
    height -
    NOTIF_HEIGHT -
    NOTIF_MARGIN -
    activeNotifs.length * (NOTIF_HEIGHT + NOTIF_GAP);

  const notifFile = skillData.isRed
    ? "notification-red.html"
    : "notification.html";
  const id = ++notifIdCounter;

  const win = new BrowserWindow({
    width: NOTIF_WIDTH,
    height: NOTIF_HEIGHT,
    x: posX,
    y: Math.round(posY),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  win.setAlwaysOnTop(true, "screen-saver"); // ★ 強制最高層級
  win.loadFile(notifFile);
  win.webContents.on("did-finish-load", () => {
    win.webContents.send("show-notification", skillData);
  });

  activeNotifs.push({ win, id });
  setTimeout(() => removeNotif(id), NOTIF_DURATION);

  win.on("closed", () => {
    const idx = activeNotifs.findIndex((n) => n.id === id);
    if (idx !== -1) activeNotifs.splice(idx, 1);
    repositionNotifs();
  });
}

function removeNotif(id) {
  const idx = activeNotifs.findIndex((n) => n.id === id);
  if (idx === -1) return;
  const { win } = activeNotifs[idx];
  activeNotifs.splice(idx, 1);
  if (!win.isDestroyed()) win.close();
  repositionNotifs();
}

function repositionNotifs() {
  let repoDisplay;
  const repoScreen = settings.notifScreen || "cursor";
  if (repoScreen === "primary") {
    repoDisplay = screen.getPrimaryDisplay();
  } else if (repoScreen === "secondary") {
    const pri = screen.getPrimaryDisplay();
    repoDisplay = screen.getAllDisplays().find((d) => d.id !== pri.id) || pri;
  } else {
    repoDisplay = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  }
  const { width, height, x: dx, y: dy } = repoDisplay.workArea;
  const posX = dx + width - NOTIF_WIDTH - NOTIF_MARGIN;
  activeNotifs.forEach(({ win }, i) => {
    if (!win.isDestroyed())
      win.setPosition(
        posX,
        Math.round(
          dy +
            height -
            NOTIF_HEIGHT -
            NOTIF_MARGIN -
            i * (NOTIF_HEIGHT + NOTIF_GAP)
        )
      );
  });
}

// ── 視窗選擇器 ────────────────────────────────────────────
async function createWindowSelector() {
  if (windowSelectorWindow && !windowSelectorWindow.isDestroyed()) {
    windowSelectorWindow.focus();
    return;
  }

  windowSelectorWindow = new BrowserWindow({
    width: 500,
    height: 600,
    parent: mainWindow,
    modal: true,
    frame: false,
    transparent: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  windowSelectorWindow.loadFile("window-selector.html");
  windowSelectorWindow.webContents.on("did-finish-load", async () => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ["window"],
        thumbnailSize: { width: 1, height: 1 },
      });
      const windows = sources
        .filter(
          (s) =>
            s.name &&
            !s.name.includes("Task Manager") &&
            !s.name.includes("Program Manager")
        )
        .map((s) => ({ id: s.id, title: s.name }));
      windowSelectorWindow.webContents.send("windows-list", windows);
    } catch (e) {
      windowSelectorWindow.webContents.send("windows-list-error", e.message);
    }
  });
}

// ── IPC ───────────────────────────────────────────────────
ipcMain.on("open-window-selector", () => createWindowSelector());

ipcMain.on("show-notification", (e, data) => {
  createNotificationWindow(data);
});

ipcMain.on("update-hotkey", (e, data) => {
  settings.hotkeys[data.skill] = data.hotkey; // null = 無
  saveSettings();
  if (mainWindow && !mainWindow.isDestroyed())
    mainWindow.webContents.send("hotkey-updated", data);
});

ipcMain.on("update-skill-config", (e, data) => {
  if (!settings.skills[data.skillId]) {
    settings.skills[data.skillId] = {};
  }
  const s = settings.skills[data.skillId];
  if (data.duration !== undefined) s.duration = data.duration;
  if (data.earlyNotify !== undefined) s.earlyNotify = data.earlyNotify;
  if (data.cooldown !== undefined) s.cooldown = data.cooldown;
  if (data.muted !== undefined) s.muted = data.muted;
  saveSettings();

  // ★ 即時推送給主視窗更新卡片顯示
  if (data.muted !== undefined && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("skill-visibility-changed", {
      skillId: data.skillId,
      muted: data.muted,
    });
  }
});

// 時鐘視窗
ipcMain.on("open-settings", () => createSettingsWindow());

// ── 自定義技能 IPC ────────────────────────────────────────
ipcMain.on("add-custom-skill", (e, skill) => {
  if (!settings.customSkills) settings.customSkills = [];
  skill.id = "custom_" + Date.now();
  settings.customSkills.push(skill);
  saveSettings();
  if (mainWindow && !mainWindow.isDestroyed())
    mainWindow.webContents.send("custom-skills-updated", settings.customSkills);
});

ipcMain.on("update-custom-skill", (e, skill) => {
  const idx = settings.customSkills.findIndex((s) => s.id === skill.id);
  if (idx !== -1) {
    settings.customSkills[idx] = skill;
    saveSettings();
    if (mainWindow && !mainWindow.isDestroyed())
      mainWindow.webContents.send(
        "custom-skills-updated",
        settings.customSkills
      );
  }
});

ipcMain.on("delete-custom-skill", (e, skillId) => {
  settings.customSkills = settings.customSkills.filter((s) => s.id !== skillId);
  // 清除對應快捷鍵
  if (settings.hotkeys[skillId]) {
    delete settings.hotkeys[skillId];
  }
  saveSettings();
  if (mainWindow && !mainWindow.isDestroyed())
    mainWindow.webContents.send("custom-skills-updated", settings.customSkills);
});

ipcMain.handle("get-custom-skills", () => settings.customSkills || []);
ipcMain.on("update-notif-screen", (e, value) => {
  settings.notifScreen = value;
  saveSettings();
});

// 重置技能（強制清除時鐘視窗黑水計時）
ipcMain.on("reset-skill", (e, skillId) => {
  if (skillId === "blackwater" || skillId === "blackwater2") {
    if (bwClockTimer) {
      clearInterval(bwClockTimer);
      bwClockTimer = null;
    }
    bwClockIsReady = true;
    bwClockRemaining = 0;
    broadcastBW();
    // ★ 同步通知主視窗重置黑水卡片
    if (mainWindow && !mainWindow.isDestroyed())
      mainWindow.webContents.send("skill-reset", skillId);
  }
});
ipcMain.on("open-clock-window", () => createClockWindow());
ipcMain.on("close-clock-window", () => {
  if (clockWindow && !clockWindow.isDestroyed()) clockWindow.close();
});

ipcMain.on("update-clock-hotkey", (e, hotkey) => {
  settings.clockHotkey = hotkey;
  saveSettings();
});

ipcMain.on("trigger-monster", () => triggerMonsterClock());
ipcMain.on("update-monster-hotkey", (e, hotkey) => {
  settings.clock.monsterHotkey = hotkey;
  saveSettings();
});
ipcMain.on("reset-monster", () => resetMonsterClock());
ipcMain.on("update-monster-cooldown", (e, value) => {
  monsterCooldown = parseInt(value) || 45;
  settings.clock.monsterCooldown = monsterCooldown; // ★ 確保儲存
  saveSettings();
  if (clockWindow && !clockWindow.isDestroyed())
    clockWindow.webContents.send("clock-monster-update", {
      // ★ 用正確事件同步 cooldown
      remaining: monsterRemaining,
      isReady: monsterIsReady,
      cooldown: monsterCooldown,
    });
});

// update-clock-bw-cooldown: 已廢棄，黑水冷卻改由 update-skill-config 管理

// 主視窗黑水觸發後同步時鐘視窗（由 skill-triggered 在渲染層觸發 show-notification 之前）
// 這裡透過 update-skill-config 的 blackwater 觸發已在 setupKeyboardHooks 裡處理

ipcMain.on("minimize-window", () => {
  if (mainWindow) mainWindow.minimize();
});
ipcMain.on("close-window", () => {
  uIOhook.stop();
  app.quit();
});

// ── 啟動 ──────────────────────────────────────────────────
app.whenReady().then(() => {
  console.log("🚀 啟動");
  createMainWindow();
});

app.on("window-all-closed", () => {
  uIOhook.stop();
  if (process.platform !== "darwin") app.quit();
});

app.on("will-quit", () => uIOhook.stop());
