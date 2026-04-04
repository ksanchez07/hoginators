//determines what category the current page is

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "ANALYZE_PAGE") {
    try {
      sendResponse(analyzePageText());
    } catch (e) {
      console.warn("[content] analyzePageText:", e);
      sendResponse({
        category: "unknown",
        scores: {
          coding: 0,
          reading: 0,
          studying: 0,
          horror: 0,
        },
      });
    }
  }
});

const CODING_TERMS = [
  "javascript", "typescript", "python", "java", "c++", "react", "node",
  "function", "variable", "array", "object", "class", "algorithm",
  "leetcode", "github", "stack overflow", "api", "sql", "database",
  "debug", "compiler", "framework", "frontend", "backend", "docker"
];

const STUDYING_TERMS = [
  "study", "studying", "homework", "quiz", "exam", "midterm", "final",
  "lecture", "notes", "flashcards", "assignment", "school", "course",
  "chapter", "textbook", "practice problem", "review", "worksheet"
];

const HORROR_TERMS = [
  "blood", "scream", "screamed", "creeping", "shadow", "darkness", "knife",
  "monster", "ghost", "haunted", "fear", "terrified", "basement", "whisper",
  "whispered", "stared", "watching", "dead", "corpse", "murder", "killer",
  "eerie", "nightmare", "horror", "woods", "ritual", "demon", "possessed",
  "footsteps", "breathing", "silent", "grinning", "crawl", "skin"
];

const READING_TERMS = [
  "chapter", "story", "article", "read", "reading", "novel", "paragraph",
  "author", "characters", "plot", "essay", "fiction", "nonfiction"
];

function analyzePageText() {
  const url = window.location.href.toLowerCase();
  const title = (document.title || "").toLowerCase();

  // Pull visible body text
  const bodyText = (document.body?.innerText || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

  // First ~100 words
  const first100Words = bodyText.split(" ").slice(0, 100).join(" ");

  // Combine title + first 100 words
  const text = `${title} ${first100Words}`;

  const scores = {
    coding: scoreTerms(text, CODING_TERMS),
    reading: scoreTerms(text, READING_TERMS),
    studying: scoreTerms(text, STUDYING_TERMS),
    horror: scoreTerms(text, HORROR_TERMS),
  };

  // Small URL boosts
  if (url.includes("leetcode") || url.includes("github") || url.includes("stackoverflow")) {
    scores.coding += 3;
  }

  if (url.includes("docs.google.com") || url.includes("canvas") || url.includes("blackboard")) {
    scores.studying += 2;
  }

  if (url.includes("reddit.com/r/scarystories") || url.includes("nosleep")) {
    scores.horror += 3;
  }

  let category = "unknown";
  let bestScore = 0;

  for (const [key, value] of Object.entries(scores)) {
    if (value > bestScore) {
      bestScore = value;
      category = key;
    }
  }

  // Fallback behavior
  if (bestScore === 0) {
    if (url.includes("reddit.com/r/scarystories") || url.includes("nosleep")) {
      category = "horror";
    } else {
      category = "idle";
    }
  }

  return { category, scores };
}

function scoreTerms(text, terms) {
  let score = 0;
  for (const term of terms) {
    if (text.includes(term)) {
      score++;
    }
  }
  return score;
}