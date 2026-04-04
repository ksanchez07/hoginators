/**
 * Person 5 — popup UI. Central uiState + team integration (MODE_UPDATE, focusMode, storage).
 */

const STORAGE_KEY = "hoginators_ui_v1";

/** @typedef {string} UiModeKey */

/**
 * @type {{
 *   monitoring: boolean,
 *   modeKey: UiModeKey,
 *   isDistracted: boolean,
 *   bannerSeverity: "danger" | "warn",
 *   bannerMessage: string,
 * }}
 */
let uiState = {
  monitoring: false,
  modeKey: "idle",
  isDistracted: false,
  bannerSeverity: "danger",
  bannerMessage: "Distraction detected.",
};

const els = {
  modeLabel: document.getElementById("mode-label"),
  modeText: document.getElementById("mode-text"),
  modeDetail: document.getElementById("mode-detail"),
  toggle: document.getElementById("main-toggle"),
  audioToggle: document.getElementById("audio-toggle"),
  banner: document.getElementById("warning-banner"),
  warningMessage: document.getElementById("warning-message"),
};

/** Maps background `category` strings to CSS / display keys */
const CATEGORY_LABELS = {
  idle: "Idle",
  unknown: "Unknown",
  coding: "Coding",
  reading: "Reading",
  studying: "Studying",
  horror: "Horror",
  distracted: "Distraction",
};

function modeKeyToLabel(key) {
  return CATEGORY_LABELS[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

function normalizeCategoryToModeKey(cat) {
  if (!cat || cat === "unknown") return "idle";
  return cat;
}

/** When the URL is a distraction, show that in the label (not "Idle" + unknown category). */
function displayModeKey() {
  if (uiState.isDistracted) {
    return "distracted";
  }
  return uiState.modeKey;
}

function applyModeClasses(modeKey) {
  els.modeLabel.classList.remove(
    "mode-label--idle",
    "mode-label--coding",
    "mode-label--reading",
    "mode-label--distracted",
    "mode-label--studying",
    "mode-label--horror",
  );
  els.modeLabel.dataset.mode = modeKey;
  const map = {
    idle: "mode-label--idle",
    unknown: "mode-label--idle",
    coding: "mode-label--coding",
    reading: "mode-label--reading",
    distracted: "mode-label--distracted",
    studying: "mode-label--studying",
    horror: "mode-label--horror",
  };
  els.modeLabel.classList.add(map[modeKey] ?? "mode-label--idle");
}

function syncMonitoringDetail() {
  if (!uiState.monitoring) {
    els.modeDetail.textContent = "Focus mode off";
    return;
  }
  if (uiState.isDistracted) {
    els.modeDetail.textContent = "Focus mode on — distracting site detected.";
    return;
  }
  els.modeDetail.textContent =
    uiState.modeKey === "idle"
      ? "Focus mode on — waiting for page signal"
      : "Focus mode on — tracking active tab";
}

function render() {
  const shown = displayModeKey();
  els.modeText.textContent = modeKeyToLabel(shown);
  applyModeClasses(shown);

  els.toggle.setAttribute("aria-checked", uiState.monitoring ? "true" : "false");
  syncMonitoringDetail();

  const showBanner = uiState.monitoring && uiState.isDistracted;
  els.banner.classList.toggle("warning-banner--hidden", !showBanner);
  els.banner.setAttribute("aria-hidden", showBanner ? "false" : "true");
  els.warningMessage.textContent = uiState.bannerMessage;

  els.banner.classList.remove("warning-banner--severity-warn");
  if (showBanner && uiState.bannerSeverity === "warn") {
    els.banner.classList.add("warning-banner--severity-warn");
  }
}

function setToggleMonitoring(on) {
  uiState.monitoring = on;
  render();
  void persistState();
  void chrome.storage.local.set({ focusMode: on });
}

els.toggle.addEventListener("click", () => {
  setToggleMonitoring(!uiState.monitoring);
});

els.audioToggle.addEventListener("click", () => {
  const on = els.audioToggle.getAttribute("aria-checked") !== "true";
  els.audioToggle.setAttribute("aria-checked", on ? "true" : "false");
  void chrome.storage.local.set({ audioEnabled: on });
});

document.querySelectorAll("[data-mock]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const mock = /** @type {HTMLElement} */ (btn).dataset.mock;
    applyMockPreset(mock);
  });
});

/**
 * @param {string | undefined} preset
 */
function applyMockPreset(preset) {
  switch (preset) {
    case "coding":
      uiState.modeKey = "coding";
      uiState.isDistracted = false;
      break;
    case "reading":
      uiState.modeKey = "reading";
      uiState.isDistracted = false;
      break;
    case "distracted":
      uiState.modeKey = "distracted";
      uiState.isDistracted = true;
      uiState.bannerSeverity = "danger";
      uiState.bannerMessage = "Back to work — mock distraction.";
      break;
    case "idle":
    default:
      uiState.modeKey = "idle";
      uiState.isDistracted = false;
      break;
  }
  render();
  void persistState();
}

/**
 * @param {string} mode
 * @param {{ severity?: "warn" | "danger", message?: string }} [opts]
 */
function testUI(mode, opts) {
  uiState.modeKey = normalizeCategoryToModeKey(mode);
  uiState.isDistracted = mode === "distracted";
  if (opts?.severity) uiState.bannerSeverity = opts.severity;
  if (opts?.message) uiState.bannerMessage = opts.message;
  if (mode === "distracted" && !opts?.message) {
    uiState.bannerMessage = "Get back to work! (simulated)";
  }
  render();
  void persistState();
}

window.testUI = testUI;

async function persistState() {
  try {
    await chrome.storage.local.set({
      [STORAGE_KEY]: {
        monitoring: uiState.monitoring,
        modeKey: uiState.modeKey,
        isDistracted: uiState.isDistracted,
        bannerSeverity: uiState.bannerSeverity,
        bannerMessage: uiState.bannerMessage,
      },
    });
  } catch (_) {
    /* ignore */
  }
}

async function loadPersisted() {
  try {
    const data = await chrome.storage.local.get([
      STORAGE_KEY,
      "currentMode",
      "isDistraction",
      "focusMode",
      "audioEnabled",
    ]);
    const saved = data[STORAGE_KEY];
    if (saved && typeof saved === "object") {
      if (typeof saved.monitoring === "boolean") uiState.monitoring = saved.monitoring;
      if (saved.modeKey) uiState.modeKey = saved.modeKey;
      else if (saved.mode) uiState.modeKey = normalizeCategoryToModeKey(saved.mode);
      if (typeof saved.isDistracted === "boolean") uiState.isDistracted = saved.isDistracted;
      if (saved.bannerSeverity) uiState.bannerSeverity = saved.bannerSeverity;
      if (typeof saved.bannerMessage === "string") uiState.bannerMessage = saved.bannerMessage;
    }
    if (typeof data.focusMode === "boolean") {
      uiState.monitoring = data.focusMode;
    }
    if (data.currentMode) {
      uiState.modeKey = normalizeCategoryToModeKey(data.currentMode);
    }
    if (typeof data.isDistraction === "boolean") {
      uiState.isDistracted = data.isDistraction;
      setBannerCopyForDistraction(uiState.isDistracted);
    }
    const soundOn = data.audioEnabled !== false;
    els.audioToggle.setAttribute("aria-checked", soundOn ? "true" : "false");
  } catch (_) {
    /* ignore */
  }
  render();
}

function setBannerCopyForDistraction(isDistracted) {
  if (isDistracted) {
    uiState.bannerMessage =
      "This site is flagged as distracting — switch back when you're ready to focus.";
  } else {
    uiState.bannerMessage = "Stay on task.";
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "MODE_UPDATE") {
    uiState.modeKey = normalizeCategoryToModeKey(msg.category);
    uiState.isDistracted = !!msg.isDistraction;
    setBannerCopyForDistraction(uiState.isDistracted);
    render();
    void persistState();
    return;
  }
  if (msg?.type === "STATE_UPDATE" && msg.payload) {
    const p = msg.payload;
    if (typeof p.monitoring === "boolean") uiState.monitoring = p.monitoring;
    if (p.modeKey) uiState.modeKey = p.modeKey;
    if (typeof p.isDistracted === "boolean") uiState.isDistracted = p.isDistracted;
    if (p.bannerSeverity) uiState.bannerSeverity = p.bannerSeverity;
    if (typeof p.bannerMessage === "string") uiState.bannerMessage = p.bannerMessage;
    render();
    void persistState();
  }
});

void loadPersisted().then(() => {
  try {
    chrome.runtime.sendMessage({ type: "POPUP_READY" }, (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.hello) console.log("[Hoginators]", res.hello);
    });
  } catch (_) {
    /* ignore */
  }
});
