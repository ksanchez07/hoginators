/**
 * Offscreen document — ambient placeholder (not real music).
 *
 * Uses low, soft chord pads + heavy low-pass so Bluetooth (AirPods) doesn’t
 * turn steady tones into harsh “feedback” highs. Replace with real MP3/OGG
 * loops when you want proper tracks.
 */

let audioCtx = null;
let nodes = [];

function stopAll() {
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
 * Layered sines: fundamentals ~118–170 Hz (sub / low-mid only — avoids “whine”).
 * @param {string} category
 */
function playAmbient(category) {
  stopAll();
  const c = getCtx();

  const master = c.createGain();
  const t0 = c.currentTime;
  master.gain.setValueAtTime(0, t0);
  master.gain.linearRampToValueAtTime(0.022, t0 + 0.55);

  const lowpass = c.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 280;
  lowpass.Q.value = 0.85;

  const shelf = c.createBiquadFilter();
  shelf.type = "lowshelf";
  shelf.frequency.value = 220;
  shelf.gain.value = 2;

  master.connect(shelf);
  shelf.connect(lowpass);
  lowpass.connect(c.destination);

  /** @type {{ f: number, g: number }[]} */
  const layers = {
    coding: [
      { f: 128, g: 0.28 },
      { f: 161, g: 0.24 },
    ],
    reading: [{ f: 118, g: 0.32 }],
    studying: [
      { f: 132, g: 0.24 },
      { f: 166, g: 0.2 },
    ],
    horror: [
      { f: 62, g: 0.3 },
      { f: 74, g: 0.26 },
    ],
  }[category] || [{ f: 125, g: 0.3 }];

  for (const layer of layers) {
    const osc = c.createOscillator();
    osc.type = "sine";
    osc.frequency.value = layer.f;
    const g = c.createGain();
    g.gain.value = layer.g;
    osc.connect(g);
    g.connect(master);
    osc.start();
    nodes.push(osc, g);
  }

  nodes.push(master, shelf, lowpass);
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
