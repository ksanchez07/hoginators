/**
 * Background Service Worker — Person 1 (Ronald) owns this file.
 *
 * Genaro (Person 3) added: site detection import + tab change listener
 * that classifies URLs and broadcasts the result.
 *
 * Ronald — feel free to restructure; just keep the importScripts and
 * the classifySite call so site detection stays wired in.
 */

importScripts("siteDetection.js");

// Fires when the user switches to a different tab
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab.url) {
      handleTabChange(tab);
    }
  } catch (err) {
    console.warn("[background] could not get tab info:", err);
  }
});

// Fires when a tab finishes loading a new page
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url) {
    handleTabChange(tab);
  }
});

function handleTabChange(tab) {
  // Step 1: instant classification from URL (Person 3 — Genaro)
  const siteResult = classifySite(tab.url);
  console.log("[siteDetection]", tab.url, "→", siteResult);

  // Step 2: ask content script for text-based classification (Person 2 — Kareem)
  // If the site detection already found a strong match, skip text detection.
  if (siteResult.category !== "unknown") {
    broadcastMode(tab.id, siteResult);
    return;
  }

  // For unknown sites, ask the content script to analyze page text.
  chrome.tabs.sendMessage(tab.id, { type: "ANALYZE_PAGE" }, (response) => {
    if (chrome.runtime.lastError) {
      // Content script may not be injected on this page (e.g. chrome:// pages)
      broadcastMode(tab.id, siteResult);
      return;
    }
    // Merge: prefer text detection if it found something
    const textCategory = response?.category || "unknown";
    const finalResult = {
      category: textCategory !== "unknown" ? textCategory : siteResult.category,
      isDistraction: siteResult.isDistraction,
    };
    broadcastMode(tab.id, finalResult);
  });
}

/**
 * Sends the final mode to whoever needs it:
 * - Person 4 (Jared) picks up the category to switch audio
 * - Person 5 (Saul) picks up isDistraction for the warning banner
 * - The popup listens for mode updates too
 */
function broadcastMode(tabId, result) {
  chrome.storage.local.set({
    currentMode: result.category,
    isDistraction: result.isDistraction,
  });

  // Also send directly to the popup (if open)
  chrome.runtime.sendMessage({
    type: "MODE_UPDATE",
    category: result.category,
    isDistraction: result.isDistraction,
  }).catch(() => {
    // Popup may not be open — that's fine
  });
}
