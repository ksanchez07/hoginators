import { MSG } from '../src/lib/constants.js';

const modeEl = document.getElementById('mode');
const distractionEl = document.getElementById('distraction');
const focusEl = document.getElementById('focus');
const volEl = document.getElementById('vol');

function send(type, payload = {}) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type, ...payload }, resolve);
  });
}

async function refresh() {
  const s = await send(MSG.GET_STATE);
  if (!s?.ok) return;
  modeEl.value = s.lastMode || 'coding';
  distractionEl.checked = Boolean(s.lastIsDistraction);
  focusEl.checked = Boolean(s.focusModeEnabled);
  volEl.value = String(Math.round((s.volume ?? 0.6) * 100));
}

modeEl.addEventListener('change', async () => {
  await send(MSG.SET_CONTEXT, {
    mode: modeEl.value,
    isDistraction: distractionEl.checked,
  });
});

distractionEl.addEventListener('change', async () => {
  await send(MSG.SET_CONTEXT, {
    mode: modeEl.value,
    isDistraction: distractionEl.checked,
  });
});

focusEl.addEventListener('change', async () => {
  await send(MSG.SET_FOCUS_MODE, { enabled: focusEl.checked });
});

let volTimer;
volEl.addEventListener('input', () => {
  clearTimeout(volTimer);
  volTimer = setTimeout(async () => {
    await send(MSG.SET_VOLUME, { volume: Number(volEl.value) / 100 });
  }, 120);
});

refresh();
