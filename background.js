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
  const siteResult = classifySite(tab.url);
  console.log("[siteDetection]", tab.url, "→", siteResult);

  if (siteResult.category !== "unknown") {
    broadcastMode(tab.id, siteResult);
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: "ANALYZE_PAGE" }, (response) => {
    if (chrome.runtime.lastError) {
      broadcastMode(tab.id, siteResult);
      return;
    }
    const textCategory = response?.category || "unknown";
    const finalResult = {
      category: textCategory !== "unknown" ? textCategory : siteResult.category,
      isDistraction: siteResult.isDistraction,
    };
    broadcastMode(tab.id, finalResult);
  });
}

function broadcastMode(tabId, result) {
  chrome.storage.local.set({
    currentMode: result.category,
    isDistraction: result.isDistraction,
  });

  chrome.runtime
    .sendMessage({
      type: "MODE_UPDATE",
      category: result.category,
      isDistraction: result.isDistraction,
    })
    .catch(() => {});
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "POPUP_READY") {
    sendResponse({ ok: true, from: "background", hello: "Hoginators background is alive" });
    return true;
  }
});
