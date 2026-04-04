import { PORT_NAME, ENGINE } from '../lib/constants.js';
import { CATEGORY_TRACKS, categoryForContext } from '../lib/catalog.js';

const FADE_MS = 220;

/** @type {HTMLAudioElement | null} */
let audio = null;
let currentCategory = null;
let trackIndex = 0;
let fadeToken = 0;

function ensureAudio() {
  if (!audio) {
    audio = new Audio();
    audio.loop = true;
  }
  return audio;
}

function resolveTrackUrl(category, file) {
  return chrome.runtime.getURL(`assets/audio/${category}/${file}`);
}

function fadeOut(el, ms) {
  const my = ++fadeToken;
  const steps = Math.max(8, Math.floor(ms / 16));
  const startVol = el.volume;
  return new Promise((resolve) => {
    let i = 0;
    const tick = () => {
      if (my !== fadeToken) return resolve();
      i += 1;
      el.volume = Math.max(0, startVol * (1 - i / steps));
      if (i >= steps || el.volume <= 0.001) {
        el.pause();
        el.volume = startVol;
        resolve();
      } else {
        requestAnimationFrame(tick);
      }
    };
    tick();
  });
}

function fadeIn(el, targetVol, ms) {
  const my = ++fadeToken;
  const steps = Math.max(8, Math.floor(ms / 16));
  el.volume = 0;
  return new Promise((resolve) => {
    let i = 0;
    const tick = () => {
      if (my !== fadeToken) return resolve();
      i += 1;
      el.volume = Math.min(targetVol, targetVol * (i / steps));
      if (i >= steps || el.volume >= targetVol - 0.01) {
        el.volume = targetVol;
        resolve();
      } else {
        requestAnimationFrame(tick);
      }
    };
    tick();
  });
}

async function applyPlayback({ mode, isDistraction, focusModeEnabled, volume }) {
  const category = categoryForContext(mode, isDistraction, focusModeEnabled);
  const vol = Math.max(0, Math.min(1, Number(volume) || 0));
  const tracks = CATEGORY_TRACKS[category];
  if (!tracks?.length) return;

  const el = ensureAudio();

  if (category === currentCategory && el.src) {
    el.volume = vol;
    if (el.paused) {
      try {
        await el.play();
      } catch {
        /* autoplay */
      }
    }
    return;
  }

  trackIndex = 0;
  const file = tracks[trackIndex % tracks.length];
  const nextUrl = resolveTrackUrl(category, file);

  await fadeOut(el, FADE_MS);
  fadeToken += 1;

  el.setAttribute('data-src', nextUrl);
  el.src = nextUrl;
  el.loop = tracks.length === 1;
  currentCategory = category;

  try {
    await el.play();
  } catch {
    /* autoplay until user opens popup / interacts */
  }
  await fadeIn(el, vol, FADE_MS);
}

const port = chrome.runtime.connect({ name: PORT_NAME });
port.onMessage.addListener((message) => {
  if (message?.type !== ENGINE.APPLY) return;
  applyPlayback(message);
});
