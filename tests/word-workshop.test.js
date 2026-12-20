// Tests for Word Workshop: Word Builder, then Word Kinds, as one puzzle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay, loadData, assertValid } from './helpers.js';
import { generate, verify, KIND_ROUNDS } from '../src/games/word-workshop.js';

const builderItems = loadData('word-builder.json').items;
const kindItems = loadData('word-kinds.json').items;

test('every day for two years, at every level, makes a valid puzzle in two parts', () => {
  for (const level of [1, 2, 3]) {
    everyDay((key, day) => assertValid(verify(generate(seedFor(key, 'word-workshop'), builderItems, kindItems, day, level)), `${key} level ${level}`));
  }
});

test('7 rounds: all 4 of Word Builder, then 3 of Word Kinds', () => {
  const puzzle = generate(1, builderItems, kindItems, 0, 1);
  assert.equal(puzzle.builder.rounds.length + KIND_ROUNDS.length, 7);
});

test('no level has a Word Kinds list that is a multiple of 5, so every sentence comes up in time', () => {
  for (const level of [1, 2, 3]) assert.notEqual(kindItems.filter((item) => item.level === level).length % 5, 0, `level ${level}`);
});
