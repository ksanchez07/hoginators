/**
 * Popup Script — Person 5 (Saul) owns this file.
 *
 * Genaro (Person 3) added: reads currentMode and isDistraction
 * from chrome.storage so the popup reflects site detection results.
 *
 * Saul — expand this with better visuals, animations, etc.
 */

const modeDisplay = document.getElementById("modeDisplay");
const focusToggle = document.getElementById("focusToggle");
const warning = document.getElementById("distractionWarning");

// Load saved state on popup open
chrome.storage.local.get(["currentMode", "isDistraction", "focusMode"], (data) => {
  modeDisplay.textContent = data.currentMode || "unknown";
  focusToggle.checked = !!data.focusMode;
  updateWarning(data.isDistraction, data.focusMode);
});

// Listen for live mode updates while popup is open
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "MODE_UPDATE") {
    modeDisplay.textContent = msg.category;
    chrome.storage.local.get(["focusMode"], (data) => {
      updateWarning(msg.isDistraction, data.focusMode);
    });
  }
});

// Save focus mode toggle
focusToggle.addEventListener("change", () => {
  const on = focusToggle.checked;
  chrome.storage.local.set({ focusMode: on });
  chrome.storage.local.get(["isDistraction"], (data) => {
    updateWarning(data.isDistraction, on);
  });
});

function updateWarning(isDistraction, focusMode) {
  warning.style.display = isDistraction && focusMode ? "block" : "none";
}
