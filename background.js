/**
 * Placeholder service worker (Person 1 domain).
 * Sends a hello when the popup opens — remove or extend when real logic lands.
 */
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "POPUP_READY") {
    sendResponse({ ok: true, from: "background", hello: "Hoginators background is alive" });
    return true;
  }
});
