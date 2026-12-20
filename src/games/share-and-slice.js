// share-and-slice.js: Share and Slice, Share It Out then Fraction Pizza as
// one puzzle (merged 2026-12-20 so there are fewer, slightly longer
// puzzles). Both are equal shares.
//
// First share berries equally among frogs (all 3 of Share It Out's rounds,
// the start of dividing). Then 3 of Fraction Pizza's 5 rounds: the first,
// the number line, and the match at the end. Both parts use the puzzle's
// one level, 1 to 3. See src/parts.js.

import * as share from './share-it-out.js';
import * as pizza from './fraction-pizza.js';
import { playParts, only } from '../parts.js';

/** Which of Fraction Pizza's rounds are played: the first, the number line, and the last (the match). */
export function pizzaRounds(puzzle) {
  const line = puzzle.rounds.findIndex((round) => round.kind === 'line');
  return [0, line, puzzle.rounds.length - 1];
}

/** Make today's puzzle: both parts whole (each is checked by its own verify), from one seed. */
export function generate(seed, level = 1) {
  return { level, share: share.generate(seed, level), pizza: pizza.generate(seed + 1, level) };
}

/** Confirm both parts are valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [
    ...share.verify(puzzle.share).problems.map((p) => `share: ${p}`),
    ...pizza.verify(puzzle.pizza).problems.map((p) => `pizza: ${p}`),
  ];
  const kept = pizzaRounds(puzzle.pizza);
  if (new Set(kept).size !== 3 || kept.includes(-1)) problems.push('pizza: needs a first round, a number line, and a match');
  return { ok: problems.length === 0, problems };
}

/** Draw both parts in turn. Calls onDone once at the end. */
export function render(container, puzzle, onDone, session = {}) {
  playParts(container, [
    { render: share.render, puzzle: puzzle.share, next: 'Next: the pizzas →' },
    { render: pizza.render, puzzle: only(puzzle.pizza, pizzaRounds(puzzle.pizza)) },
  ], onDone, session);
}
