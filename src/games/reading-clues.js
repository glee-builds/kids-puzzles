// reading-clues.js: Reading Clues, Main Idea Hunt then Word Clues as one
// puzzle (merged 2026-12-20 so there are fewer, slightly longer puzzles).
//
// Both parts read a short paragraph and use its clues. First the big idea:
// what is the paragraph mostly about, and which sentence answers the
// question (all of Main Idea Hunt). Then new words: work out what a rich
// word means from its story, and use it again (all of Word Clues). The
// level (1 to 3) is Main Idea Hunt's; Word Clues has one level. See
// src/parts.js.

import * as mainIdea from './main-idea.js';
import * as clues from './word-clues.js';
import { playParts } from '../parts.js';

/** Make today's puzzle: both parts whole. `window` is how often a Reading puzzle comes (see main-idea.js). */
export function generate(seed, passages, words, dayNumber, window = 1, level = 1) {
  return {
    level,
    main: mainIdea.generate(seed, passages, dayNumber, window, level),
    clues: clues.generate(seed + 1, words, dayNumber),
  };
}

/** Confirm both parts are valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [
    ...mainIdea.verify(puzzle.main).problems.map((p) => `main idea: ${p}`),
    ...clues.verify(puzzle.clues).problems.map((p) => `word clues: ${p}`),
  ];
  return { ok: problems.length === 0, problems };
}

/** Draw both parts in turn. Calls onDone once at the end. */
export function render(container, puzzle, onDone, session = {}) {
  playParts(container, [
    { render: mainIdea.render, puzzle: puzzle.main, next: 'Next: new words →' },
    { render: clues.render, puzzle: puzzle.clues },
  ], onDone, session);
}
