// times-garden.js: Times Garden, times facts in two parts (Bug Groups and
// Garden Rows were merged into it on 2026-12-20).
//
// First bugs on lily pads: match the picture and add the groups (Bug
// Groups' first 2 rounds; quick recall at level 4). Then the garden: turn
// it (or share it, at level 4) and split a big fact (Garden Rows' last 2
// rounds). Orange is always how many groups or rows, teal how many in each.
// Both parts use the puzzle's one level, 1 to 4. A fact missed a few days
// ago comes back: a small one in the bugs' add round, a big one in the
// split round. See src/parts.js.

import * as bugs from './bug-groups.js';
import * as garden from './garden-rows.js';
import { playParts, only } from '../parts.js';

export const BUG_ROUNDS = [0, 1];
export const GARDEN_ROUNDS = [1, 2];

/** Make today's puzzle: both parts whole (each is checked by its own verify), from one seed. */
export function generate(seed, level = 1, review = []) {
  return { level, bugs: bugs.generate(seed, level, review.slice(0, 1)), garden: garden.generate(seed + 1, level, review) };
}

/** Confirm both parts are valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [
    ...bugs.verify(puzzle.bugs).problems.map((p) => `bugs: ${p}`),
    ...garden.verify(puzzle.garden).problems.map((p) => `garden: ${p}`),
  ];
  return { ok: problems.length === 0, problems };
}

/** Draw both parts in turn. Calls onDone({ status, misses, helped, practiced, missed }) once at the end. */
export function render(container, puzzle, onDone, session = {}) {
  playParts(container, [
    { render: bugs.render, puzzle: only(puzzle.bugs, BUG_ROUNDS), next: 'Next: the garden →' },
    { render: garden.render, puzzle: only(puzzle.garden, GARDEN_ROUNDS) },
  ], onDone, session);
}
