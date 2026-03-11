let currentSettings = {};
let selectedPosition = "bottom-right";

// 載入設定
window.electronAPI.onSettingsLoaded((settings) => {
  currentSettings = settings;
  applySettingsToUI(settings);
});

// 初始載入
window.electronAPI.getSettings().then((settings) => {
  currentSettings = settings;
  applySettingsToUI(settings);
});

function applySettingsToUI(settings) {
  // 快捷鍵
  document.getElementById("seagullHotkey").value = settings.hotkeys.seagull;
  document.getElementById("octopusHotkey").value = settings.hotkeys.octopus;

  // 通知位置
  selectedPosition = settings.notification.position;
  document.querySelectorAll(".position-option").forEach((option) => {
    if (option.dataset.position === selectedPosition) {
      option.classList.add("selected");
    } else {
      option.classList.remove("selected");
    }
  });

  document.getElementById("xOffset").value = settings.notification.xOffset;
  document.getElementById("yOffset").value = settings.notification.yOffset;

  // 技能參數
  document.getElementById("pirateMaxHP").value = settings.skills.pirate.maxHP;
  document.getElementById("pirateThreshold").value =
    settings.skills.pirate.threshold;
  document.getElementById("pirateCooldown").value =
    settings.skills.pirate.cooldown;
  document.getElementById("seagullCooldown").value =
    settings.skills.seagull.cooldown;
  document.getElementById("octopusCooldown").value =
    settings.skills.octopus.cooldown;
}

// 位置選擇
document.querySelectorAll(".position-option").forEach((option) => {
  option.addEventListener("click", () => {
    document.querySelectorAll(".position-option").forEach((opt) => {
      opt.classList.remove("selected");
    });
    option.classList.add("selected");
    selectedPosition = option.dataset.position;
  });
});

// 測試通知
document.getElementById("testNotificationBtn").addEventListener("click", () => {
  window.electronAPI.testNotification(selectedPosition);
});

// 儲存設定
document.getElementById("saveSettingsBtn").addEventListener("click", () => {
  const newSettings = {
    hotkeys: {
      seagull: document.getElementById("seagullHotkey").value.trim() || "F1",
      octopus: document.getElementById("octopusHotkey").value.trim() || "F2",
    },
    notification: {
      position: selectedPosition,
      xOffset: parseInt(document.getElementById("xOffset").value) || 20,
      yOffset: parseInt(document.getElementById("yOffset").value) || 20,
    },
    skills: {
      pirate: {
        maxHP: parseInt(document.getElementById("pirateMaxHP").value) || 1000,
        threshold:
          parseInt(document.getElementById("pirateThreshold").value) || 50,
        cooldown:
          parseInt(document.getElementById("pirateCooldown").value) || 60,
      },
      seagull: {
        cooldown:
          parseInt(document.getElementById("seagullCooldown").value) || 5,
      },
      octopus: {
        cooldown:
          parseInt(document.getElementById("octopusCooldown").value) || 10,
      },
    },
  };

  window.electronAPI.saveSettings(newSettings);
});
