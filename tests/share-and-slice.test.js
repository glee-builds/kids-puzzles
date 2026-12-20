// Tests for Share and Slice: Share It Out, then 3 rounds of Fraction Pizza, as one puzzle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';
import { generate, verify, pizzaRounds } from '../src/games/share-and-slice.js';

test('every day for two years, at every level, makes a valid puzzle in two parts', () => {
  for (const level of [1, 2, 3]) {
    everyDay((key) => assertValid(verify(generate(seedFor(key, 'share-and-slice'), level)), `${key} level ${level}`));
  }
});

test('6 rounds: 3 of sharing, then a first pizza, the number line, and the match', () => {
  for (const level of [1, 2, 3]) {
    const puzzle = generate(7, level);
    const kinds = pizzaRounds(puzzle.pizza).map((i) => puzzle.pizza.rounds[i].kind);
    assert.equal(puzzle.share.rounds.length, 3);
    assert.equal(kinds[1], 'line');
    assert.equal(kinds[2], 'match');
  }
});
