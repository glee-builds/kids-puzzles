// Tests for Coin Shop: Coin Count, then Shop Change, as one puzzle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay } from './helpers.js';
import { generate, verify, COIN_ROUNDS, SHOP_ROUNDS } from '../src/games/coin-shop.js';
import { only } from '../src/parts.js';

const seed = (key) => seedFor(key, 'coin-shop');

test('every day for two years, at every level, makes a valid puzzle in two parts', () => {
  for (const level of [1, 2, 3]) {
    everyDay((key) => {
      const result = verify(generate(seed(key), level));
      assert.ok(result.ok, `${key} level ${level}: ${result.problems.join('; ')}`);
    }, 365);
  }
});

test('4 rounds in all: 2 handfuls of coins, then one shop customer (two at level 2)', () => {
  const kinds = (level) => only(generate(seed('2026-12-20'), level).shop, SHOP_ROUNDS).rounds.map((round) => round.kind);
  assert.equal(COIN_ROUNDS.length + SHOP_ROUNDS.length, 4);
  assert.deepEqual(kinds(1), ['change', 'make']);
  assert.deepEqual(kinds(2), ['make', 'make']);
  assert.deepEqual(kinds(3), ['total', 'make']);
});

test('no day repeats within 60 days', () => {
  const seen = new Set();
  everyDay((key) => {
    const puzzle = generate(seed(key), 2);
    const text = JSON.stringify([only(puzzle.coins, COIN_ROUNDS).rounds, only(puzzle.shop, SHOP_ROUNDS).rounds]);
    assert.ok(!seen.has(text), key);
    seen.add(text);
  }, 60);
});
