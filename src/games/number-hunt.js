// number-hunt.js: Number Hunt, Number Line Hop then Number Detective as one
// puzzle (merged 2026-12-20 so there are fewer, slightly longer puzzles).
// Both are about where a number sits and what its digits are.
//
// First the frog hops along the number line, or rounds at level 3 (all of
// Number Line Hop). Then 3 mystery numbers to find from clues (all of
// Number Detective). Both parts use the puzzle's one level, 1 to 3. See
// src/parts.js.

import * as line from './number-line.js';
import * as detective from './number-detective.js';
import { playParts } from '../parts.js';

/** Make today's puzzle: both parts whole, from one seed. */
export function generate(seed, level = 1) {
  return { level, line: line.generate(seed, level), detective: detective.generate(seed + 1, level) };
}

/** Confirm both parts are valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [
    ...line.verify(puzzle.line).problems.map((p) => `number line: ${p}`),
    ...detective.verify(puzzle.detective).problems.map((p) => `detective: ${p}`),
  ];
  return { ok: problems.length === 0, problems };
}

/** Draw both parts in turn. Calls onDone once at the end. */
export function render(container, puzzle, onDone, session = {}) {
  playParts(container, [
    { render: line.render, puzzle: puzzle.line, next: 'Next: the mystery numbers →' },
    { render: detective.render, puzzle: puzzle.detective },
  ], onDone, session);
}
