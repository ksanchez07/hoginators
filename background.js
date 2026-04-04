//backend, handles tab changes, site classification, and relays mode changes to content script and audio bridge

importScripts("content/siteDetection.js");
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
    await broadcastMode(tab.id, siteResult, tab.url);
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: "ANALYZE_PAGE" }, (response) => {
    void (async () => {
      if (chrome.runtime.lastError) {
        await broadcastMode(tab.id, siteResult, tab.url);
        return;
      }
      const textCategory = response?.category || "unknown";
      const finalResult = {
        category: textCategory !== "unknown" ? textCategory : siteResult.category,
        isDistraction: siteResult.isDistraction,
      };
      await broadcastMode(tab.id, finalResult, tab.url);
    })();
  });
}

async function broadcastMode(tabId, result, pageUrl) {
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
  }

  await syncAudioWithMode(result.category, result.isDistraction, pageUrl);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") {
    return;
  }
  if (!changes.focusMode && !changes.audioEnabled) {
    return;
  }
  void chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const pageUrl = tabs[0]?.url || "";
    void chrome.storage.local.get(["currentMode", "isDistraction"]).then((data) => {
      const cat = data.currentMode || "unknown";
      const dist = !!data.isDistraction;
      return syncAudioWithMode(cat, dist, pageUrl);
    });
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "POPUP_READY") {
    sendResponse({ ok: true, from: "background", hello: "DopeGuard background is alive" });
    return true;
  }
  if (message?.type === "SPOTIFY_TOKEN_EXCHANGE") {
    const { code, codeVerifier, redirectUri } = message;
    void exchangeCodeForTokens(code, codeVerifier, redirectUri)
      .then(() => sendResponse({ ok: true }))
      .catch((e) => sendResponse({ ok: false, error: e && e.message ? e.message : String(e) }));
    return true;
  }
  if (message?.type === "SPOTIFY_DISCONNECT") {
    void clearSpotifyTokens().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type === "SPOTIFY_GET_STATUS") {
    void (async () => {
      const data = await chrome.storage.local.get(["spotifyAccessToken", "spotifyRefreshToken"]);
      const connected =
        (typeof data.spotifyAccessToken === "string" && data.spotifyAccessToken) ||
        (typeof data.spotifyRefreshToken === "string" && data.spotifyRefreshToken);
      sendResponse({ connected: !!connected });
    })();
    return true;
  }

  
});
