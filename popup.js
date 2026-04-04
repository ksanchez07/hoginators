/**
 * Person 5 — popup UI. Uses central uiState; mock + storage stubs until team wires real data.
 */

const STORAGE_KEY = "hoginators_ui_v1";

/** @typedef {'idle' | 'coding' | 'reading' | 'distracted'} AppMode */

/**
 * @type {{
 *   monitoring: boolean,
 *   mode: AppMode,
 *   isDistracted: boolean,
 *   bannerSeverity: 'danger' | 'warn',
 *   bannerMessage: string,
 * }}
 */
let uiState = {
  monitoring: false,
  mode: "idle",
  isDistracted: false,
  bannerSeverity: "danger",
  bannerMessage: "Distraction detected (mock).",
};

const els = {
  modeLabel: document.getElementById("mode-label"),
  modeText: document.getElementById("mode-text"),
  modeDetail: document.getElementById("mode-detail"),
  toggle: document.getElementById("main-toggle"),
  banner: document.getElementById("warning-banner"),
  warningMessage: document.getElementById("warning-message"),
};

function modeToLabel(mode) {
  const map = {
    idle: "Idle",
    coding: "Coding",
    reading: "Reading",
    distracted: "Distracted",
  };
  return map[mode] ?? "Idle";
}

function applyModeClasses(mode) {
  els.modeLabel.classList.remove(
    "mode-label--idle",
    "mode-label--coding",
    "mode-label--reading",
    "mode-label--distracted",
  );
  els.modeLabel.dataset.mode = mode;
  const cls =
    {
      idle: "mode-label--idle",
      coding: "mode-label--coding",
      reading: "mode-label--reading",
      distracted: "mode-label--distracted",
    }[mode] ?? "mode-label--idle";
  els.modeLabel.classList.add(cls);
}

function syncMonitoringDetail() {
  if (!uiState.monitoring) {
    els.modeDetail.textContent = "Monitoring off";
    return;
  }
  els.modeDetail.textContent =
    uiState.mode === "idle" ? "Monitoring active — waiting for page signal" : "Monitoring active";
}

function render() {
  els.modeText.textContent = modeToLabel(uiState.mode);
  applyModeClasses(uiState.mode);

  els.toggle.setAttribute("aria-checked", uiState.monitoring ? "true" : "false");
  syncMonitoringDetail();

  const showBanner = uiState.isDistracted;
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
}

els.toggle.addEventListener("click", () => {
  setToggleMonitoring(!uiState.monitoring);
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
      uiState.mode = "coding";
      uiState.isDistracted = false;
      break;
    case "reading":
      uiState.mode = "reading";
      uiState.isDistracted = false;
      break;
    case "distracted":
      uiState.mode = "distracted";
      uiState.isDistracted = true;
      uiState.bannerSeverity = "danger";
      uiState.bannerMessage = "Back to work — mock distraction.";
      break;
    case "idle":
    default:
      uiState.mode = "idle";
      uiState.isDistracted = false;
      break;
  }
  render();
  void persistState();
}

/**
 * Console API: testUI('coding' | 'reading' | 'distracted' | 'idle')
 * Optional second arg: { severity: 'warn' | 'danger', message: string }
 * @param {AppMode | string} mode
 * @param {{ severity?: 'warn' | 'danger', message?: string }} [opts]
 */
function testUI(mode, opts) {
  uiState.mode = /** @type {AppMode} */ (mode);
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
        mode: uiState.mode,
        isDistracted: uiState.isDistracted,
        bannerSeverity: uiState.bannerSeverity,
        bannerMessage: uiState.bannerMessage,
      },
    });
  } catch (_) {
    /* ignore in edge cases */
  }
}

async function loadPersisted() {
  try {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    const saved = data[STORAGE_KEY];
    if (saved && typeof saved === "object") {
      if (typeof saved.monitoring === "boolean") uiState.monitoring = saved.monitoring;
      if (saved.mode) uiState.mode = saved.mode;
      if (typeof saved.isDistracted === "boolean") uiState.isDistracted = saved.isDistracted;
      if (saved.bannerSeverity) uiState.bannerSeverity = saved.bannerSeverity;
      if (typeof saved.bannerMessage === "string") uiState.bannerMessage = saved.bannerMessage;
    }
  } catch (_) {
    /* ignore */
  }
  render();
}

// Future: background pushes mode / distraction updates
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "STATE_UPDATE" && msg.payload) {
    const p = msg.payload;
    if (typeof p.monitoring === "boolean") uiState.monitoring = p.monitoring;
    if (p.mode) uiState.mode = p.mode;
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
