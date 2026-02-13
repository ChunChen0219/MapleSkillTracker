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
let overlayWindow;
let windowSelectorWindow;
let monitoringInterval;

// 設定檔
const settingsPath = path.join(app.getPath("userData"), "settings.json");

let settings = {
  hotkeys: {
    seagull: "KeyV",
    octopus: "KeyB",
    bullseye: "KeyN",
    infinity: "KeyM",
    holyShield: "KeyH",
  },
  windowPosition: { x: 100, y: 100 },
  skills: {
    seagull: { cooldown: 5 },
    octopus: { cooldown: 10 },
    bullseye: { duration: 31, earlyNotify: 5 },
    infinity: { cooldown: 420 },
    holyShield: { cooldown: 180 },
  },
};

// 載入設定
function loadSettings() {
  try {
    if (fs.existsSync(settingsPath)) {
      const data = fs.readFileSync(settingsPath, "utf8");
      const loaded = JSON.parse(data);
      settings = { ...settings, ...loaded };
      console.log("✅ 設定已載入");
    }
  } catch (error) {
    console.error("❌ 載入設定失敗:", error);
  }
}

// 儲存設定
function saveSettings() {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
    console.log("✅ 設定已儲存");
  } catch (error) {
    console.error("❌ 儲存設定失敗:", error);
  }
}

function createMainWindow() {
  const { x, y } = settings.windowPosition;

  mainWindow = new BrowserWindow({
    width: 320,
    height: 600,
    x: x,
    y: y,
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

// 使用 uiohook 監聽鍵盤
function setupKeyboardHooks() {
  console.log("🎹 設定鍵盤監聽...");

  uIOhook.on("keydown", (e) => {
    const keyCode = e.keycode;

    Object.keys(settings.hotkeys).forEach((skillId) => {
      const hotkey = settings.hotkeys[skillId];

      if (matchesHotkey(keyCode, hotkey)) {
        console.log(`⚔️ ${skillId} 技能觸發!`);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("skill-triggered", skillId);
        }
      }
    });
  });

  uIOhook.start();
  console.log("✅ 鍵盤監聽已啟動");
}

// 比對按鍵 - 完整鍵盤支援(包含主鍵盤和數字鍵盤的特殊鍵)
function matchesHotkey(keyCode, hotkeyString) {
  const keyMap = {
    // 字母鍵 A-Z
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

    // 數字鍵 0-9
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

    // F 功能鍵 F1-F12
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

    // 修飾鍵
    Alt: 56,
    AltLeft: 56,
    AltRight: 3640,
    Shift: 42,
    ShiftLeft: 42,
    ShiftRight: 54,

    // 方向鍵
    ArrowUp: 57416,
    ArrowDown: 57424,
    ArrowLeft: 57419,
    ArrowRight: 57421,

    // 主鍵盤區特殊功能鍵(正上方六顆)
    Delete: 3667, // Del
    Insert: 3666, // Ins
    Home: 3655, // Home
    End: 3663, // End
    PageUp: 3657, // PgUp
    PageDown: 3665, // PgDn

    // 數字鍵盤區特殊功能鍵(NumLock 關閉時)
    NumDelete: 61000, // Num . (Del)
    NumInsert: 61002, // Num 0 (Ins)
    NumHome: 61003, // Num 7 (Home)
    NumEnd: 61007, // Num 1 (End)
    NumPageUp: 61001, // Num 9 (PgUp)
    NumPageDown: 61009, // Num 3 (PgDn)

    // 數字鍵盤 0-9 (NumLock 開啟時)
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
    NumpadAdd: 78, // +
    NumpadSubtract: 74, // -
    NumpadMultiply: 55, // *
    NumpadDivide: 57397, // /
    NumpadEnter: 57372, // Enter
    NumpadDecimal: 83, // .

    // 其他常用鍵
    Space: 57, // 空白鍵
    Enter: 28, // Enter
    Tab: 15, // Tab
    Backspace: 14, // Backspace
    Escape: 1, // Esc
    CapsLock: 58, // Caps Lock

    // 符號鍵
    Minus: 12, // -
    Equal: 13, // =
    BracketLeft: 26, // [
    BracketRight: 27, // ]
    Backslash: 43, // \
    Semicolon: 39, // ;
    Quote: 40, // '
    Comma: 51, // ,
    Period: 52, // .
    Slash: 53, // /
    Backquote: 41, // `
  };

  // Ctrl 特殊處理:左右 Ctrl 都對應
  if (
    hotkeyString === "Ctrl" ||
    hotkeyString === "CtrlLeft" ||
    hotkeyString === "CtrlRight"
  ) {
    return keyCode === 29 || keyCode === 3613;
  }

  return keyMap[hotkeyString] === keyCode;
}

// 視窗選擇器
async function createWindowSelector() {
  console.log("🔍 開啟視窗選擇器...");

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
      console.log("📸 正在取得視窗列表...");

      const sources = await desktopCapturer.getSources({
        types: ["window"],
        thumbnailSize: { width: 1, height: 1 },
      });

      console.log("找到", sources.length, "個視窗");

      const windows = sources
        .filter(
          (source) =>
            source.name &&
            source.name.trim() !== "" &&
            !source.name.includes("Task Manager") &&
            !source.name.includes("Program Manager")
        )
        .map((source) => ({
          id: source.id,
          title: source.name,
        }));

      console.log("過濾後剩餘", windows.length, "個視窗");

      windowSelectorWindow.webContents.send("windows-list", windows);
    } catch (error) {
      console.error("取得視窗列表失敗:", error);
      windowSelectorWindow.webContents.send(
        "windows-list-error",
        error.message
      );
    }
  });
}

// 通知視窗
function createNotificationWindow(skillData) {
  const cursorPoint = screen.getCursorScreenPoint();
  const currentDisplay = screen.getDisplayNearestPoint(cursorPoint);

  const { width, height } = currentDisplay.workArea;
  const { x: displayX, y: displayY } = currentDisplay.workArea;

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.close();
  }

  overlayWindow = new BrowserWindow({
    width: 300,
    height: 120,
    x: displayX + width - 320,
    y: displayY + height - 150,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  overlayWindow.loadFile("notification.html");

  overlayWindow.webContents.on("did-finish-load", () => {
    overlayWindow.webContents.send("show-notification", skillData);
  });

  setTimeout(() => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.close();
    }
  }, 3000);
}

// IPC 事件
ipcMain.on("open-window-selector", () => {
  createWindowSelector();
});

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
  }

  saveSettings();
});

ipcMain.on("minimize-window", () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.on("close-window", () => {
  uIOhook.stop();
  app.quit();
});

app.whenReady().then(() => {
  console.log("🚀 應用程式啟動");
  createMainWindow();
});

app.on("window-all-closed", () => {
  if (monitoringInterval) {
    clearInterval(monitoringInterval);
  }
  uIOhook.stop();
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("will-quit", () => {
  uIOhook.stop();
});
