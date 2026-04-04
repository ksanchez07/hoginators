/**
 * Site Detection Module — Person 3 (Genaro Zavala)
 *
 * Classifies websites by URL/domain into activity categories
 * and flags distracting sites for focus mode.
 *
 * Categories map to audio modes used by Person 4 (Jared):
 *   coding   → lofi
 *   reading  → classical
 *   horror   → eerie
 *   studying → study ambient
 *   unknown  → default / no change
 *
 * Distraction flag is used by Person 5 (Saul) for warning banners
 * and by Person 4 for focus-mode audio nudges.
 */

// ─── Domain → Category Map ──────────────────────────────────────────
// Each key is a domain fragment matched against the URL hostname.
// Order doesn't matter — the first match wins during lookup.

const DOMAIN_CATEGORIES = {
  // ── Coding ──
  "leetcode.com":        "coding",
  "hackerrank.com":      "coding",
  "codewars.com":        "coding",
  "codeforces.com":      "coding",
  "codepen.io":          "coding",
  "codesandbox.io":      "coding",
  "replit.com":          "coding",
  "github.com":          "coding",
  "gitlab.com":          "coding",
  "bitbucket.org":       "coding",
  "stackoverflow.com":   "coding",
  "stackexchange.com":   "coding",
  "developer.mozilla.org": "coding",
  "w3schools.com":       "coding",
  "freecodecamp.org":    "coding",
  "geeksforgeeks.org":   "coding",
  "jsfiddle.net":        "coding",
  "npmjs.com":           "coding",
  "pypi.org":            "coding",
  "docs.rs":             "coding",
  "devdocs.io":          "coding",

  // ── Studying / Productivity ──
  "docs.google.com":     "studying",
  "drive.google.com":    "studying",
  "classroom.google.com":"studying",
  "notion.so":           "studying",
  "notion.site":         "studying",
  "evernote.com":        "studying",
  "quizlet.com":         "studying",
  "coursera.org":        "studying",
  "edx.org":             "studying",
  "khanacademy.org":     "studying",
  "udemy.com":           "studying",
  "canvas.instructure.com": "studying",
  "blackboard.com":      "studying",
  "d2l.com":             "studying",
  "brightspace.com":     "studying",
  "moodle.org":          "studying",
  "chegg.com":           "studying",
  "wolframalpha.com":    "studying",
  "symbolab.com":        "studying",
  "mathway.com":         "studying",
  "overleaf.com":        "studying",
  "scholar.google.com":  "studying",
  "trello.com":          "studying",
  "asana.com":           "studying",
  "todoist.com":         "studying",
  "slides.google.com":   "studying",

  // ── Reading ──
  "medium.com":          "reading",
  "wikipedia.org":       "reading",
  "wikihow.com":         "reading",
  "britannica.com":      "reading",
  "gutenberg.org":       "reading",
  "jstor.org":           "reading",
  "arxiv.org":           "reading",
  "nature.com":          "reading",
  "sciencedirect.com":   "reading",
  "pubmed.ncbi.nlm.nih.gov": "reading",
  "nytimes.com":         "reading",
  "theguardian.com":     "reading",
  "bbc.com":             "reading",
  "reuters.com":         "reading",
  "apnews.com":          "reading",
  "substack.com":        "reading",
  "dev.to":              "reading",
  "hackernoon.com":      "reading",
  "theatlantic.com":     "reading",
  "newyorker.com":       "reading",

  // ── Horror / Eerie ──
  "creepypasta.com":     "horror",
  "creepypasta.org":     "horror",
  "scaryforkids.com":    "horror",
  "thoughtcatalog.com":  "horror",
  "darkness.com":        "horror",
  "horrorstories.com":   "horror",
};

// ─── Distraction Domains ─────────────────────────────────────────────
// Sites that trigger focus-mode warnings.

const DISTRACTION_DOMAINS = [
  "instagram.com",
  "tiktok.com",
  "twitter.com",
  "x.com",
  "facebook.com",
  "snapchat.com",
  "pinterest.com",
  "tumblr.com",
  "threads.net",
  "discord.com",
  "twitch.tv",
  "youtube.com",
  "netflix.com",
  "hulu.com",
  "disneyplus.com",
  "max.com",
  "crunchyroll.com",
  "primevideo.com",
  "reddit.com",
  "9gag.com",
  "imgur.com",
  "buzzfeed.com",
  "ifunny.co",
  "fandom.com",
  "roblox.com",
  "store.steampowered.com",
  "twitch.tv",
];

// ─── Reddit Special Cases ────────────────────────────────────────────
// Reddit is tricky — some subreddits are horror, some are coding, most are distraction.

const REDDIT_SUBREDDIT_CATEGORIES = {
  "nosleep":           "horror",
  "creepypasta":       "horror",
  "shortscarystories": "horror",
  "letsnotmeet":       "horror",
  "thetruthishere":    "horror",
  "paranormal":        "horror",
  "skinwalkers":       "horror",
  "backrooms":         "horror",
  "learnprogramming":  "coding",
  "webdev":            "coding",
  "javascript":        "coding",
  "python":            "coding",
  "java":              "coding",
  "cpp":               "coding",
  "programming":       "coding",
  "cscareerquestions":  "coding",
  "computerscience":   "coding",
  "compsci":           "coding",
  "homework_help":     "studying",
  "homeworkhelp":      "studying",
  "college":           "studying",
  "apstudents":        "studying",
  "getmotivated":      "studying",
  "study":             "studying",
};

// ─── URL Path Hints ──────────────────────────────────────────────────
// For sites where the path matters (e.g. youtube.com/watch vs youtube.com).

const PATH_HINTS = [
  { pattern: /youtube\.com.*[?&]list=.*lecture/i,  category: "studying" },
  { pattern: /youtube\.com.*[?&]list=.*study/i,    category: "studying" },
  { pattern: /youtube\.com.*[?&]list=.*horror/i,   category: "horror"   },
  { pattern: /youtube\.com.*[?&]list=.*lofi/i,     category: "coding"   },
  { pattern: /youtube\.com.*[?&]list=.*tutorial/i, category: "coding"   },
];


// ═══════════════════════════════════════════════════════════════════════
// Public API
// ═══════════════════════════════════════════════════════════════════════

/**
 * Extracts the hostname from a URL string safely.
 * Returns empty string for chrome://, about:, etc.
 */
function getHostname(url) {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname || parsed.protocol === "chrome:" || parsed.protocol === "chrome-extension:") {
      return "";
    }
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * Extracts a subreddit name from a Reddit URL, if present.
 * e.g. "https://www.reddit.com/r/nosleep/..." → "nosleep"
 */
function getSubreddit(url) {
  const match = url.match(/reddit\.com\/r\/([A-Za-z0-9_]+)/i);
  return match ? match[1].toLowerCase() : null;
}

/**
 * Main classification function.
 *
 * @param {string} url - The full URL of the current tab.
 * @returns {{ category: string, isDistraction: boolean }}
 *
 * Categories: "coding" | "reading" | "horror" | "studying" | "unknown"
 */
function classifySite(url) {
  if (!url) return { category: "unknown", isDistraction: false };

  const hostname = getHostname(url);
  if (!hostname) return { category: "unknown", isDistraction: false };

  // 1. Check Reddit subreddits first (special case)
  if (hostname.includes("reddit.com")) {
    const sub = getSubreddit(url);
    if (sub && REDDIT_SUBREDDIT_CATEGORIES[sub]) {
      return {
        category: REDDIT_SUBREDDIT_CATEGORIES[sub],
        isDistraction: false,
      };
    }
    // Generic reddit browsing = distraction
    return { category: "unknown", isDistraction: true };
  }

  // 2. Check URL path hints (e.g. YouTube playlists)
  for (const hint of PATH_HINTS) {
    if (hint.pattern.test(url)) {
      return { category: hint.category, isDistraction: false };
    }
  }

  // 3. Check distraction list
  const isDistraction = DISTRACTION_DOMAINS.some(
    (domain) => hostname === domain || hostname.endsWith("." + domain)
  );
  if (isDistraction) {
    return { category: "unknown", isDistraction: true };
  }

  // 4. Check domain category map
  for (const [domain, category] of Object.entries(DOMAIN_CATEGORIES)) {
    if (hostname === domain || hostname.endsWith("." + domain)) {
      return { category, isDistraction: false };
    }
  }

  // 5. Nothing matched — let Person 2's text detection take over
  return { category: "unknown", isDistraction: false };
}

/**
 * Quick boolean check: is this a distracting site?
 * Used by focus mode logic.
 */
function isDistractingSite(url) {
  return classifySite(url).isDistraction;
}

/**
 * Quick category-only getter.
 * Returns one of: "coding" | "reading" | "horror" | "studying" | "unknown"
 */
function getCategory(url) {
  return classifySite(url).category;
}

/**
 * Returns all registered distraction domains (for the popup UI list).
 */
function getDistractionDomains() {
  return [...DISTRACTION_DOMAINS];
}

/**
 * Returns all registered domain categories (for debugging / popup).
 */
function getAllDomainCategories() {
  return { ...DOMAIN_CATEGORIES };
}
