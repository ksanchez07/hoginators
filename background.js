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
importScripts("audioBridge.js");

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab.url) {
      await handleTabChange(tab);
    }
  } catch (err) {
    console.warn("[background] could not get tab info:", err);
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url) {
    void handleTabChange(tab);
  }
});

async function handleTabChange(tab) {
  const siteResult = classifySite(tab.url);
  console.log("[siteDetection]", tab.url, "→", siteResult);

  if (siteResult.category !== "unknown") {
    await broadcastMode(tab.id, siteResult);
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: "ANALYZE_PAGE" }, (response) => {
    void (async () => {
      if (chrome.runtime.lastError) {
        await broadcastMode(tab.id, siteResult);
        return;
      }
      const textCategory = response?.category || "unknown";
      const finalResult = {
        category: textCategory !== "unknown" ? textCategory : siteResult.category,
        isDistraction: siteResult.isDistraction,
      };
      await broadcastMode(tab.id, finalResult);
    })();
  });
}

async function broadcastMode(tabId, result) {
  await chrome.storage.local.set({
    currentMode: result.category,
    isDistraction: result.isDistraction,
  });

  try {
    chrome.runtime
      .sendMessage({
        type: "MODE_UPDATE",
        category: result.category,
        isDistraction: result.isDistraction,
      })
      .catch(() => {});
  } catch (_) {
    /* ignore */
  }

  await syncAudioWithMode(result.category, result.isDistraction);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") {
    return;
  }
  if (!changes.focusMode && !changes.audioEnabled) {
    return;
  }
  void chrome.storage.local.get(["currentMode", "isDistraction"]).then((data) => {
    const cat = data.currentMode || "unknown";
    const dist = !!data.isDistraction;
    return syncAudioWithMode(cat, dist);
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "POPUP_READY") {
    sendResponse({ ok: true, from: "background", hello: "Hoginators background is alive" });
    return true;
  }
});
