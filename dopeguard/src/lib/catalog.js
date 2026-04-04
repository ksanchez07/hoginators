/**
 * Maps logical modes (from the page detector) to audio categories.
 * Replace .wav paths with .mp3 when you ship real assets — same API.
 */
export const MODE_TO_CATEGORY = {
  reading: 'reading',
  coding: 'coding',
  idle: 'reading',
};

/** Category id -> filenames under assets/audio/<category>/ */
export const CATEGORY_TRACKS = {
  reading: ['rainread.mp3'],
  coding: ['Lazy.mp3'],
  distraction: ['nudge.wav', 'loop.wav'],
};

export function categoryForContext(mode, isDistraction, focusModeEnabled) {
  if (focusModeEnabled && isDistraction) return 'distraction';
  const m = MODE_TO_CATEGORY[mode] || MODE_TO_CATEGORY.idle;
  return m;
}
