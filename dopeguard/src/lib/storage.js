const DEFAULTS = {
  schemaVersion: 1,
  focusModeEnabled: false,
  soundPackId: 'default',
  lastMode: 'coding',
  volume: 0.6,
  /** Last known distraction flag (detector updates this via SET_CONTEXT) */
  lastIsDistraction: false,
};

export async function getSettings() {
  const raw = await chrome.storage.local.get(Object.keys(DEFAULTS));
  return { ...DEFAULTS, ...raw };
}

/** @param {Partial<typeof DEFAULTS>} patch */
export async function setSettings(patch) {
  await chrome.storage.local.set(patch);
  return getSettings();
}

export async function resetSettings() {
  await chrome.storage.local.set(DEFAULTS);
  return getSettings();
}
