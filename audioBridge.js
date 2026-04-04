/**
 * Offscreen audio helpers (Person 4 MVP) — loaded via importScripts in the service worker.
 */

async function ensureOffscreenAudio() {
  if (!chrome.offscreen) {
    return false;
  }
  try {
    if (chrome.offscreen.hasDocument) {
      const has = await chrome.offscreen.hasDocument();
      if (has) {
        return true;
      }
    }
    await chrome.offscreen.createDocument({
      url: chrome.runtime.getURL("offscreen.html"),
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Ambient audio for Hoginators focus mode (MVP).",
    });
    return true;
  } catch (e) {
    const msg = String(e && e.message ? e.message : e);
    if (/already exists|single Offscreen|Only one|Only a single/i.test(msg)) {
      return true;
    }
    console.warn("[background] offscreen:", e);
    return false;
  }
}

async function sendAudioCommand(payload) {
  if (payload.action === "play") {
    await new Promise((r) => setTimeout(r, 100));
  }
  try {
    await chrome.runtime.sendMessage({ type: "AUDIO_COMMAND", ...payload });
  } catch (_) {
    /* No offscreen listener yet — safe to ignore for stop */
  }
}

async function syncAudioWithMode(category, isDistraction) {
  const { focusMode, audioEnabled } = await chrome.storage.local.get([
    "focusMode",
    "audioEnabled",
  ]);
  const focusOn = focusMode === true;
  const soundOn = audioEnabled !== false;

  if (!soundOn) {
    await sendAudioCommand({ action: "stop" });
    return;
  }

  if (focusOn && isDistraction) {
    const ok = await ensureOffscreenAudio();
    if (!ok) {
      return;
    }
    await sendAudioCommand({ action: "play", category: "distraction" });
    return;
  }

  if (!focusOn || !category || category === "unknown") {
    await sendAudioCommand({ action: "stop" });
    return;
  }

  const ok = await ensureOffscreenAudio();
  if (!ok) {
    return;
  }
  await sendAudioCommand({ action: "play", category });
}
