// word-workshop.js: Word Workshop, Word Builder then Word Kinds as one
// puzzle (merged 2026-12-20 so there are fewer, slightly longer puzzles).
//
// First word parts: what does un + kind mean? (all 4 of Word Builder's
// rounds). Then kinds of words: noun, verb, or describing word? (the first
// 3 of Word Kinds' 5 rounds; the sentences are dealt 5 a day from a list
// whose length isn't a multiple of 5, so the ones skipped come up later). Both parts use the puzzle's one level, 1 to 3. See
// src/parts.js.

import * as builder from './word-builder.js';
import * as kinds from './word-kinds.js';
import { playParts, only } from '../parts.js';

export const KIND_ROUNDS = [0, 1, 2];

/** Make today's puzzle: both parts whole, from one seed. */
export function generate(seed, builderItems, kindItems, dayNumber, level = 1) {
  return {
    level,
    builder: builder.generate(seed, builderItems, dayNumber, level),
    kinds: kinds.generate(seed + 1, kindItems, dayNumber, level),
  };
}

/** Confirm both parts are valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [
    ...builder.verify(puzzle.builder).problems.map((p) => `word parts: ${p}`),
    ...kinds.verify(puzzle.kinds).problems.map((p) => `word kinds: ${p}`),
  ];
  return { ok: problems.length === 0, problems };
}

/** Draw both parts in turn. Calls onDone once at the end. */
export function render(container, puzzle, onDone, session = {}) {
  playParts(container, [
    { render: builder.render, puzzle: puzzle.builder, next: 'Next: kinds of words →' },
    { render: kinds.render, puzzle: only(puzzle.kinds, KIND_ROUNDS) },
  ], onDone, session);
}
