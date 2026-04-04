/**
 * Content Script — page text classification (Person 2 MVP).
 * Returns: "coding" | "reading" | "horror" | "studying" | "unknown"
 */

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "ANALYZE_PAGE") {
    try {
      sendResponse({ category: analyzePageText() });
    } catch (e) {
      console.warn("[content] analyzePageText:", e);
      sendResponse({ category: "unknown" });
    }
  }
});

const CODING_TERMS = [
  "typescript",
  "javascript",
  "python",
  "java",
  "function",
  "import ",
  "export ",
  "const ",
  "async",
  "await",
  "promise",
  "callback",
  "repository",
  "npm",
  "yarn",
  "api",
  "endpoint",
  "middleware",
  "debug",
  "compiler",
  "leetcode",
  "hackerrank",
  "algorithm",
  "stackoverflow",
  "stack overflow",
  "react",
  "vue",
  "angular",
  "node.js",
  "docker",
  "kubernetes",
  "sql",
  "database",
  "git",
  "commit",
  "pull request",
  "refactor",
  "unittest",
  "syntax",
  "variable",
  "array",
  "object",
  "recursion",
  "hashmap",
  "binary tree",
];

const READING_TERMS = [
  "chapter",
  "fiction",
  "novel",
  "literature",
  "essay",
  "minutes read",
  "read more",
  "wikipedia",
  "article",
  "summary",
  "author",
  "published",
  "poetry",
  "prologue",
  "epilogue",
  "subscribe",
  "bibliography",
  "footnotes",
];

const STUDYING_TERMS = [
  "quiz",
  "homework",
  "assignment",
  "syllabus",
  "lecture",
  "exam",
  "midterm",
  "final",
  "coursera",
  "course",
  "grade",
  "flashcard",
  "study guide",
  "professor",
  "deadline",
  "rubric",
  "module",
  "lms",
  "transcript",
  "gpa",
];

const HORROR_TERMS = [
  "horror",
  "scary",
  "creepypasta",
  "nosleep",
  "paranormal",
  "ghost",
  "haunted",
  "thriller",
  "nightmare",
  "blood",
  "monster",
  "supernatural",
  "terrifying",
];

/**
 * @param {string} text
 * @param {string} term
 */
function countTerm(text, term) {
  const t = text.toLowerCase();
  const needle = term.toLowerCase();
  if (needle.includes(" ")) {
    if (!needle) return 0;
    let c = 0;
    let i = 0;
    while ((i = t.indexOf(needle, i)) !== -1) {
      c++;
      i += needle.length;
    }
    return c;
  }
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`\\b${escaped}\\b`, "gi");
  return (t.match(re) || []).length;
}

/**
 * @param {string} text
 * @param {string[]} terms
 */
function scoreGroup(text, terms) {
  let s = 0;
  for (const term of terms) {
    s += countTerm(text, term);
  }
  return s;
}

function gatherPageText() {
  const title = document.title || "";
  const main =
    document.querySelector("main, article, [role='main'], .content, #content") || document.body;
  const bodyText = main && main.innerText ? main.innerText.slice(0, 25000) : "";
  const headings = Array.from(document.querySelectorAll("h1, h2, h3"))
    .slice(0, 8)
    .map((el) => el.innerText)
    .join("\n");
  return `${title}\n${headings}\n${bodyText}`;
}

/** Minimum weighted score to prefer a category over unknown */
const MIN_SCORE = 4;

function analyzePageText() {
  const blob = gatherPageText();
  if (blob.trim().length < 40) {
    return "unknown";
  }

  const title = (document.title || "").toLowerCase();
  const titleBoost = 2.5;

  const scores = {
    coding: scoreGroup(blob, CODING_TERMS) + scoreGroup(title, CODING_TERMS) * titleBoost,
    reading: scoreGroup(blob, READING_TERMS) + scoreGroup(title, READING_TERMS) * titleBoost,
    studying: scoreGroup(blob, STUDYING_TERMS) + scoreGroup(title, STUDYING_TERMS) * titleBoost,
    horror: scoreGroup(blob, HORROR_TERMS) + scoreGroup(title, HORROR_TERMS) * titleBoost,
  };

  const order = ["coding", "reading", "studying", "horror"];
  let best = "unknown";
  let bestVal = -1;

  for (const key of order) {
    const v = scores[key];
    if (v > bestVal) {
      bestVal = v;
      best = key;
    }
  }

  if (bestVal < MIN_SCORE) {
    return "unknown";
  }
  return best;
}
