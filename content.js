/**
 * Content Script — Person 2 (Kareem) owns this file.
 *
 * Genaro (Person 3) added: message listener skeleton so the
 * background script can ask for text-based page analysis.
 *
 * Kareem — fill in the analyzePageText() function with your
 * keyword/category logic. Return one of:
 *   "coding" | "reading" | "horror" | "studying" | "unknown"
 */

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "ANALYZE_PAGE") {
    const category = analyzePageText();
    sendResponse({ category });
  }
});

/**
 * Person 2 (Kareem) — implement this!
 * Read the page title, headings, visible text, etc.
 * and return a category string.
 */
function analyzePageText() {
  // Placeholder: return unknown until Kareem adds keyword logic
  return "unknown";
}
