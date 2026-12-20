// Tests for Times Garden: Count By, Bug Groups, then Garden Rows, as one puzzle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay } from './helpers.js';
import { generate, verify, BUG_ROUNDS, GARDEN_ROUNDS } from '../src/games/times-garden.js';
import { only } from '../src/parts.js';

const seed = (key) => seedFor(key, 'times-garden');

test('every day for two years, at every level, makes a valid puzzle in three parts', () => {
  for (const level of [1, 2, 3, 4]) {
    let day = 0;
    everyDay((key) => {
      const puzzle = generate(seed(key), level, [], day++);
      const result = verify(puzzle);
      assert.ok(result.ok, `${key} level ${level}: ${result.problems.join('; ')}`);
    }, 365);
  }
});

test('6 rounds in all: 2 count-by rows, the bugs match and add (recall at level 4), the garden turns (shares at level 4) and splits', () => {
  const kinds = (level) => {
    const puzzle = generate(seed('2026-12-20'), level);
    return [...puzzle.count.rounds, ...only(puzzle.bugs, BUG_ROUNDS).rounds, ...only(puzzle.garden, GARDEN_ROUNDS).rounds].map((round) => round.kind);
  };
  assert.deepEqual(kinds(1), ['count', 'count', 'match', 'add', 'turn', 'split']);
  assert.deepEqual(kinds(4), ['count', 'count', 'recall', 'recall', 'share', 'split']);
});

test('a missed fact comes back: a small one in the bugs part, a big one in the split', () => {
  const puzzle = generate(seed('2026-12-20'), 2, ['4x3', '7x6']);
  const bugs = only(puzzle.bugs, BUG_ROUNDS).rounds;
  const garden = only(puzzle.garden, GARDEN_ROUNDS).rounds;
  assert.ok(bugs.some((round) => round.groups === 4 && round.size === 3), JSON.stringify(bugs));
  assert.ok(garden.some((round) => round.rows === 7 && round.size === 6), JSON.stringify(garden));
});

test('no day repeats within 60 days', () => {
  const seen = new Set();
  let day = 0;
  everyDay((key) => {
    const puzzle = generate(seed(key), 2, [], day++);
    const text = JSON.stringify([puzzle.count.rounds, only(puzzle.bugs, BUG_ROUNDS).rounds, only(puzzle.garden, GARDEN_ROUNDS).rounds]);
    assert.ok(!seen.has(text), key);
    seen.add(text);
  }, 60);
});
