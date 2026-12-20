// Tests for Reading Clues: Main Idea Hunt, then Word Clues, as one puzzle.
import { test } from 'node:test';
import { seedFor } from '../src/seed.js';
import { everyDay, loadData, assertValid } from './helpers.js';
import { generate, verify } from '../src/games/reading-clues.js';

const { passages } = loadData('main-idea.json');
const { words } = loadData('rich-words.json');

test('every day for two years, at every level, makes a valid puzzle in two parts', () => {
  for (const level of [1, 2, 3]) {
    everyDay((key, day) => assertValid(verify(generate(seedFor(key, 'reading-clues'), passages, words, day, 4, level)), `${key} level ${level}`));
  }
});
