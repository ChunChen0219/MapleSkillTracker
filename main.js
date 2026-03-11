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
let clockWindow; // ★ 時鐘視窗
let monitoringInterval;

// ── 通知堆疊管理 ──────────────────────────────────────────
const NOTIF_WIDTH = 300;
const NOTIF_HEIGHT = 100;
const NOTIF_GAP = 8;
const NOTIF_MARGIN = 20;
const NOTIF_DURATION = 3500;

// 目前存活的通知 [{ win, id }]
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
    blackwater: "KeyJ", // ★ 黑水預設 J
  },
  clockHotkey: null, // ★ 時鐘重置快捷鍵
  windowPosition: { x: 100, y: 100 },
  skills: {
    seagull: { cooldown: 5 },
    octopus: { cooldown: 10 },
    bullseye: { duration: 31, earlyNotify: 5 },
    infinity: { cooldown: 420 },
    holyShield: { cooldown: 180 },
    blackwater: { cooldown: 70, earlyNotify: 5 }, // ★ 黑水
  },
};

// ── 載入設定 ──────────────────────────────────────────────
function loadSettings() {
  try {
    if (fs.existsSync(settingsPath)) {
      const data = fs.readFileSync(settingsPath, "utf8");
      const loaded = JSON.parse(data);
      // 深度合併，避免覆蓋新增的預設值
      settings = deepMerge(settings, loaded);
      console.log("✅ 設定已載入");
    }
  } catch (error) {
    console.error("❌ 載入設定失敗:", error);
  }
}

function deepMerge(target, source) {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (
      source[key] !== null &&
      typeof source[key] === "object" &&
      !Array.isArray(source[key]) &&
      typeof target[key] === "object"
    ) {
      result[key] = deepMerge(target[key], source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

// ── 儲存設定 ──────────────────────────────────────────────
function saveSettings() {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
    console.log("✅ 設定已儲存");
  } catch (error) {
    console.error("❌ 儲存設定失敗:", error);
  }
}

// ── 建立主視窗 ────────────────────────────────────────────
function createMainWindow() {
  const { x, y } = settings.windowPosition;

  mainWindow = new BrowserWindow({
    width: 320,
    height: 800, // 容納六個技能卡片 + 底部署名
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
  setupKeyboardHooks();

  mainWindow.on("moved", () => {
    const bounds = mainWindow.getBounds();
    settings.windowPosition = { x: bounds.x, y: bounds.y };
    saveSettings();
  });

  mainWindow.webContents.on("did-finish-load", () => {
    console.log("✅ 主視窗載入完成");
    mainWindow.webContents.send("settings-loaded", settings);
  });
}

// ── ★ 建立時鐘視窗 ────────────────────────────────────────
function createClockWindow() {
  if (clockWindow && !clockWindow.isDestroyed()) {
    clockWindow.focus();
    return;
  }

  clockWindow = new BrowserWindow({
    width: 300,
    height: 300,
    minWidth: 120,
    minHeight: 100,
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
    console.log("✅ 時鐘視窗載入完成");
    // 傳送時鐘相關設定
    clockWindow.webContents.send("clock-settings-loaded", {
      clockHotkey: settings.clockHotkey,
    });
  });

  clockWindow.on("closed", () => {
    clockWindow = null;
  });
}

// ── 鍵盤監聽 ──────────────────────────────────────────────
function setupKeyboardHooks() {
  console.log("🎹 設定鍵盤監聽...");

  uIOhook.on("keydown", (e) => {
    const keyCode = e.keycode;

    // 技能快捷鍵
    Object.keys(settings.hotkeys).forEach((skillId) => {
      if (matchesHotkey(keyCode, settings.hotkeys[skillId])) {
        console.log(`⚔️ ${skillId} 技能觸發!`);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("skill-triggered", skillId);
        }
      }
    });

    // ★ 時鐘重置快捷鍵
    if (
      settings.clockHotkey &&
      matchesHotkey(keyCode, settings.clockHotkey) &&
      clockWindow &&
      !clockWindow.isDestroyed()
    ) {
      console.log("🕐 時鐘重置!");
      clockWindow.webContents.send("clock-reset");
    }
  });

  uIOhook.start();
  console.log("✅ 鍵盤監聽已啟動");
}

// ── 按鍵比對（完整對應表）────────────────────────────────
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

    Alt: 56,
    AltLeft: 56,
    AltRight: 3640,
    Shift: 42,
    ShiftLeft: 42,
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
    Escape: 1,
    CapsLock: 58,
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

  if (
    hotkeyString === "Ctrl" ||
    hotkeyString === "CtrlLeft" ||
    hotkeyString === "CtrlRight"
  ) {
    return keyCode === 29 || keyCode === 3613;
  }

  return keyMap[hotkeyString] === keyCode;
}

// ── 通知視窗 ──────────────────────────────────────────────
// ── 通知堆疊視窗 ──────────────────────────────────────────
function createNotificationWindow(skillData) {
  const cursorPoint = screen.getCursorScreenPoint();
  const currentDisplay = screen.getDisplayNearestPoint(cursorPoint);
  const { width, height, x: dx, y: dy } = currentDisplay.workArea;

  // 計算此通知的 Y 位置（從右下角往上疊）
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

  win.loadFile(notifFile);
  win.webContents.on("did-finish-load", () => {
    win.webContents.send("show-notification", skillData);
  });

  activeNotifs.push({ win, id });

  // 到期自動關閉
  setTimeout(() => removeNotif(id), NOTIF_DURATION);

  win.on("closed", () => {
    const idx = activeNotifs.findIndex((n) => n.id === id);
    if (idx !== -1) activeNotifs.splice(idx, 1);
    repositionNotifs();
  });
}

// 移除指定通知並重排
function removeNotif(id) {
  const idx = activeNotifs.findIndex((n) => n.id === id);
  if (idx === -1) return;
  const { win } = activeNotifs[idx];
  activeNotifs.splice(idx, 1);
  if (!win.isDestroyed()) win.close();
  repositionNotifs();
}

// 重新排列所有存活通知的位置
function repositionNotifs() {
  const cursorPoint = screen.getCursorScreenPoint();
  const currentDisplay = screen.getDisplayNearestPoint(cursorPoint);
  const { width, height, x: dx, y: dy } = currentDisplay.workArea;
  const posX = dx + width - NOTIF_WIDTH - NOTIF_MARGIN;
  activeNotifs.forEach(({ win }, i) => {
    if (!win.isDestroyed()) {
      const posY =
        dy +
        height -
        NOTIF_HEIGHT -
        NOTIF_MARGIN -
        i * (NOTIF_HEIGHT + NOTIF_GAP);
      win.setPosition(posX, Math.round(posY));
    }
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
            s.name.trim() !== "" &&
            !s.name.includes("Task Manager") &&
            !s.name.includes("Program Manager")
        )
        .map((s) => ({ id: s.id, title: s.name }));

      windowSelectorWindow.webContents.send("windows-list", windows);
    } catch (error) {
      windowSelectorWindow.webContents.send(
        "windows-list-error",
        error.message
      );
    }
  });
}

// ── IPC 事件 ──────────────────────────────────────────────
ipcMain.on("open-window-selector", () => createWindowSelector());

ipcMain.on("show-notification", (event, data) => {
  console.log("🔔 顯示通知:", data.name);
  createNotificationWindow(data);
});

ipcMain.on("update-hotkey", (event, data) => {
  console.log("🔄 更新快捷鍵:", data);
  settings.hotkeys[data.skill] = data.hotkey;
  saveSettings();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("hotkey-updated", data);
  }
});

ipcMain.on("update-skill-config", (event, data) => {
  console.log("🔄 更新技能設定:", data);
  if (data.skillId === "bullseye") {
    settings.skills.bullseye.duration = data.duration;
    settings.skills.bullseye.earlyNotify = data.earlyNotify;
  } else if (data.skillId === "holyShield") {
    settings.skills.holyShield.cooldown = data.cooldown;
  } else if (data.skillId === "blackwater") {
    // ★ 黑水提前通知秒數
    settings.skills.blackwater.earlyNotify = data.earlyNotify;
  }
  saveSettings();
});

// ★ 時鐘視窗開關
ipcMain.on("open-clock-window", () => {
  console.log("🕐 開啟時鐘視窗");
  createClockWindow();
});

ipcMain.on("close-clock-window", () => {
  if (clockWindow && !clockWindow.isDestroyed()) {
    clockWindow.close();
  }
});

// ★ 時鐘快捷鍵更新
ipcMain.on("update-clock-hotkey", (event, hotkey) => {
  console.log("🔄 更新時鐘快捷鍵:", hotkey);
  settings.clockHotkey = hotkey;
  saveSettings();
});

ipcMain.on("minimize-window", () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on("close-window", () => {
  uIOhook.stop();
  app.quit();
});

// ── 啟動 ──────────────────────────────────────────────────
app.whenReady().then(() => {
  console.log("🚀 應用程式啟動");
  createMainWindow();
});

app.on("window-all-closed", () => {
  if (monitoringInterval) clearInterval(monitoringInterval);
  uIOhook.stop();
  if (process.platform !== "darwin") app.quit();
});

app.on("will-quit", () => {
  uIOhook.stop();
});
