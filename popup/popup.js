//controls what is on pop up

const STORAGE_KEY = "dopeguard_ui_v1";


let uiState = {
  monitoring: false,
  modeKey: "idle",
  isDistracted: false,
};

const els = {
  modeLabel: document.getElementById("mode-label"),
  modeText: document.getElementById("mode-text"),
  toggle: document.getElementById("main-toggle"),
  audioToggle: document.getElementById("audio-toggle"),
  spotifyConnect: document.getElementById("spotify-connect"),
  spotifyDisconnect: document.getElementById("spotify-disconnect"),
  spotifyStatus: document.getElementById("spotify-status"),
};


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

function displayModeKey() {
  if (uiState.monitoring && uiState.isDistracted) {
    return "distracted";
  }

  if (uiState.modeKey && uiState.modeKey !== "unknown") {
    return uiState.modeKey;
  }


  return "idle";

}

function applyModeClasses(modeKey) {
  if (!els.modeLabel) return;

  els.modeLabel.classList.remove(
    "mode-label--idle",
    "mode-label--coding",
    "mode-label--reading",
    "mode-label--distracted",
    "mode-label--studying",
    "mode-label--horror"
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

function render() {
  const shown = displayModeKey();

  if (els.modeText) {
    els.modeText.textContent = modeKeyToLabel(shown);
  }

  applyModeClasses(shown);

  if (els.toggle) {
    els.toggle.setAttribute("aria-checked", uiState.monitoring ? "true" : "false");
  }
}

function setToggleMonitoring(on) {
  uiState.monitoring = on;
  render();
  void persistState();
  void chrome.storage.local.set({ focusMode: on });
}

els.toggle?.addEventListener("click", () => {
  els.toggle.classList.add("animate");
  setToggleMonitoring(!uiState.monitoring);
});

els.audioToggle?.addEventListener("click", () => {
  els.audioToggle.classList.add("animate");
  const on = els.audioToggle.getAttribute("aria-checked") !== "true";
  els.audioToggle.setAttribute("aria-checked", on ? "true" : "false");
  void chrome.storage.local.set({ audioEnabled: on });
});

function testUI(mode) {
  uiState.modeKey = normalizeCategoryToModeKey(mode);
  uiState.isDistracted = mode === "distracted";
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
      },
    });
  } catch (_) {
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
    }

    if (typeof data.focusMode === "boolean") {
      uiState.monitoring = data.focusMode;
    }

    if (data.currentMode) {
      uiState.modeKey = normalizeCategoryToModeKey(data.currentMode);
    }

    if (typeof data.isDistraction === "boolean") {
      uiState.isDistracted = data.isDistraction;
    }

    const soundOn = data.audioEnabled !== false;
    els.audioToggle?.setAttribute("aria-checked", soundOn ? "true" : "false");
  } catch (_) {
    /* ignore */
  }

  render();
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "MODE_UPDATE") {
    uiState.modeKey = normalizeCategoryToModeKey(msg.category);
    uiState.isDistracted = !!msg.isDistraction;
    render();
    void persistState();
    return;
  }

  if (msg?.type === "STATE_UPDATE" && msg.payload) {
    const p = msg.payload;
    if (typeof p.monitoring === "boolean") uiState.monitoring = p.monitoring;
    if (p.modeKey) uiState.modeKey = p.modeKey;
    if (typeof p.isDistracted === "boolean") uiState.isDistracted = p.isDistracted;
    render();
    void persistState();
  }
});

let spotifyErrorTimer = null;

function setSpotifyError(msg) {
  if (!els.spotifyStatus) return;

  if (spotifyErrorTimer) {
    clearTimeout(spotifyErrorTimer);
    spotifyErrorTimer = null;
  }

  if (!msg) return;

  els.spotifyStatus.textContent = msg;
  els.spotifyStatus.style.color = "var(--color-danger, #e05c5c)";

  // after 3 seconds restore the real status
  spotifyErrorTimer = setTimeout(async () => {
    spotifyErrorTimer = null;
    els.spotifyStatus.style.color = "";
    await refreshSpotifyUi();
  }, 3000);
}

async function refreshSpotifyUi() {
  if (!els.spotifyStatus) return;

  try {
    const res = await new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "SPOTIFY_GET_STATUS" }, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response);
      });
    });

    if (!res) {
      els.spotifyStatus.textContent = "Could not read Spotify status.";
      return;
    }

    els.spotifyStatus.textContent = res.connected
      ? "Connected to Spotify."
      : "Disconnected from Spotify.";
  } catch (_) {
    els.spotifyStatus.textContent = "Could not read Spotify status.";
  }
}

void loadPersisted().then(() => {
  try {
    chrome.runtime.sendMessage({ type: "POPUP_READY" }, (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.hello) console.log("[DopeGuard]", res.hello);
    });
  } catch (_) {
    /* ignore */
  }

  void initSpotifyPanel();
});

function initSpotifyPanel() {
  void refreshSpotifyUi();

  els.spotifyConnect?.addEventListener("click", () => {
    void (async () => {
      setSpotifyError("");

      const clientId = typeof SPOTIFY_CLIENT_ID === "string" ? SPOTIFY_CLIENT_ID.trim() : "";
      if (!clientId) {
        setSpotifyError("Missing SPOTIFY_CLIENT_ID in spotifyConfig.js.");
        return;
      }

      const redirectUri = chrome.identity.getRedirectURL();
      const state = generateRandomState();
      sessionStorage.setItem("dopeguard_spotify_state", state);

      try {
        const pair = await generatePkcePair();
        const codeVerifier = pair.codeVerifier;

        const authUrl = buildSpotifyAuthorizeUrl(
          clientId,
          redirectUri,
          pair.codeChallenge,
          state
        );

        const responseUrl = await new Promise((resolve, reject) => {
          chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (u) => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
              return;
            }
            resolve(u);
          });
        });

        if (!responseUrl) {
          setSpotifyError("Sign-in was cancelled.");
          return;
        }

        const u = new URL(responseUrl);
        const err = u.searchParams.get("error");
        if (err) {
          setSpotifyError(u.searchParams.get("error_description") || err);
          return;
        }

        const code = u.searchParams.get("code");
        const returnedState = u.searchParams.get("state");

        if (!code) {
          setSpotifyError("No authorization code returned.");
          return;
        }

        if (returnedState !== sessionStorage.getItem("dopeguard_spotify_state")) {
          setSpotifyError("OAuth state mismatch — try again.");
          return;
        }

        const ex = await new Promise((resolve) => {
          chrome.runtime.sendMessage(
            { type: "SPOTIFY_TOKEN_EXCHANGE", code, codeVerifier, redirectUri },
            (response) => {
              if (chrome.runtime.lastError) {
                resolve({ ok: false, error: chrome.runtime.lastError.message });
                return;
              }
              resolve(response);
            }
          );
        });

        if (!ex?.ok) {
          setSpotifyError(ex?.error || "Could not complete sign-in.");
          return;
        }

        await refreshSpotifyUi();
      } catch (e) {
        const msg = e && e.message ? e.message : String(e);

        if (/canceled|cancelled|aborted/i.test(msg)) {
          setSpotifyError("");
        } else {
          setSpotifyError(msg);
        }
      }
    })();
  });

  els.spotifyDisconnect?.addEventListener("click", () => {
    void (async () => {
      setSpotifyError("");

      await new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: "SPOTIFY_DISCONNECT" }, () => resolve());
      });

      await refreshSpotifyUi();
    })();
  });

  function spotifyUrlToUri(input) {
  input = input.trim();
  // Already a URI
  if (input.startsWith("spotify:")) return input;
  
    try {
      const url = new URL(input);
      const parts = url.pathname.split("/").filter(Boolean);
      // parts = ["playlist", "6fOGYw6Im5nr8xyn4YO8Sg"]
      if (parts.length >= 2) {
        return `spotify:${parts[0]}:${parts[1]}`;
      }
    } catch (_) {}
    
    return null;
  }

  document.getElementById("applyPlaylistBtn")?.addEventListener("click", async () => {
    const category = document.getElementById("categorySelect").value;
    const rawInput = document.getElementById("playlistInput").value;
    const status = document.getElementById("customizeStatus");

    const uri = spotifyUrlToUri(rawInput);

    if (!uri) {
      status.textContent = "Invalid Spotify URL.";
      status.style.color = "var(--color-danger)";
      return;
    }

    // Load existing map, merge in the new entry, save
    const data = await chrome.storage.local.get("spotifyPlaylistMap");
    const existing = (data.spotifyPlaylistMap && typeof data.spotifyPlaylistMap === "object")
      ? data.spotifyPlaylistMap
      : {};

    existing[category] = uri;
    await chrome.storage.local.set({ spotifyPlaylistMap: existing });

    status.textContent = `Saved!`;
    status.style.color = "var(--color-primary)";  
    setTimeout(() => { status.textContent = ""; }, 3000);
    document.getElementById("playlistInput").value = "";
  });
}