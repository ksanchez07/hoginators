/**
 * Offscreen document — Web Audio MVP (no bundled MP3s; replace with real tracks later).
 */

let audioCtx = null;
let nodes = [];
let pulseTimer = null;

function stopAll() {
  if (pulseTimer) {
    clearInterval(pulseTimer);
    pulseTimer = null;
  }
  for (const n of nodes) {
    try {
      if (n.stop) {
        n.stop();
      }
      n.disconnect();
    } catch (_) {
      /* ignore */
    }
  }
  nodes = [];
}

function getCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

async function resumeIfNeeded() {
  const c = getCtx();
  if (c.state === "suspended") {
    await c.resume();
  }
}

/**
 * @param {string} category
 */
function playAmbient(category) {
  stopAll();
  const c = getCtx();
  const master = c.createGain();
  master.gain.value = 0.055;
  master.connect(c.destination);

  const freqs = {
    coding: 261.63,
    reading: 196.0,
    studying: 329.63,
    horror: 103.5,
  };
  const base = freqs[category] || 220;

  const osc = c.createOscillator();
  osc.type = category === "horror" ? "sawtooth" : "sine";
  osc.frequency.value = base;
  osc.connect(master);
  osc.start();
  nodes.push(osc, master);

  if (category === "horror") {
    const osc2 = c.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.value = 110;
    const g2 = c.createGain();
    g2.gain.value = 0.04;
    osc2.connect(g2);
    g2.connect(c.destination);
    osc2.start();
    nodes.push(osc2, g2);
  }

  if (category === "studying") {
    pulseTimer = setInterval(() => {
      try {
        osc.frequency.setTargetAtTime(329.63 + (Math.random() - 0.5) * 8, c.currentTime, 0.05);
      } catch (_) {
        /* ignore */
      }
    }, 350);
  }

  if (category === "coding") {
    pulseTimer = setInterval(() => {
      try {
        osc.frequency.setTargetAtTime(261.63 + (Math.random() - 0.5) * 6, c.currentTime, 0.05);
      } catch (_) {
        /* ignore */
      }
    }, 500);
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type !== "AUDIO_COMMAND") {
    return;
  }
  void (async () => {
    await resumeIfNeeded();
    if (msg.action === "stop") {
      stopAll();
      return;
    }
    if (msg.action === "play" && msg.category) {
      playAmbient(msg.category);
    }
  })();
});
