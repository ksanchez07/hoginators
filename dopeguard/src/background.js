import { PORT_NAME, MSG, ENGINE } from './lib/constants.js';
import { getSettings, setSettings } from './lib/storage.js';

const OFFSCREEN_PATH = 'src/offscreen/offscreen.html';

/** @type {chrome.runtime.Port | null} */
let audioPort = null;
const pendingToOffscreen = [];

function flushPending() {
  if (!audioPort) return;
  while (pendingToOffscreen.length) {
    const msg = pendingToOffscreen.shift();
    try {
      audioPort.postMessage(msg);
    } catch {
      pendingToOffscreen.unshift(msg);
      break;
    }
  }
}

function sendToEngine(payload) {
  if (audioPort) {
    audioPort.postMessage(payload);
  } else {
    pendingToOffscreen.push(payload);
  }
}

async function ensureOffscreen() {
  if (chrome.runtime.getContexts) {
    const url = chrome.runtime.getURL(OFFSCREEN_PATH);
    const existing = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [url],
    });
    if (existing.length > 0) return;
  }
  try {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: ['AUDIO_PLAYBACK'],
      justification: 'Play local focus music while the service worker may suspend.',
    });
  } catch (e) {
    const msg = e?.message || String(e);
    if (!/single offscreen|already exists/i.test(msg)) throw e;
  }
}

async function pushEngineState() {
  await ensureOffscreen();
  const s = await getSettings();
  sendToEngine({
    type: ENGINE.APPLY,
    mode: s.lastMode,
    isDistraction: s.lastIsDistraction,
    focusModeEnabled: s.focusModeEnabled,
    volume: s.volume,
  });
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== PORT_NAME) return;
  audioPort = port;
  port.onDisconnect.addListener(() => {
    audioPort = null;
  });
  flushPending();
  pushEngineState();
});

chrome.runtime.onInstalled.addListener(() => {
  getSettings().then(() => pushEngineState());
});

chrome.runtime.onStartup.addListener(() => {
  pushEngineState();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    switch (message?.type) {
      case MSG.SET_CONTEXT: {
        const mode = message.mode ?? 'idle';
        const isDistraction = Boolean(message.isDistraction);
        await setSettings({ lastMode: mode, lastIsDistraction: isDistraction });
        await pushEngineState();
        sendResponse({ ok: true, ...(await getSettings()) });
        break;
      }
      case MSG.SET_FOCUS_MODE: {
        await setSettings({ focusModeEnabled: Boolean(message.enabled) });
        await pushEngineState();
        sendResponse({ ok: true, ...(await getSettings()) });
        break;
      }
      case MSG.SET_VOLUME: {
        const v = Math.max(0, Math.min(1, Number(message.volume)));
        await setSettings({ volume: v });
        await pushEngineState();
        sendResponse({ ok: true, ...(await getSettings()) });
        break;
      }
      case MSG.GET_STATE: {
        sendResponse({ ok: true, ...(await getSettings()) });
        break;
      }
      default:
        sendResponse({ ok: false, error: 'unknown_message' });
    }
  })();
  return true;
});

getSettings().then(() => pushEngineState());
