// Tests for Number Hunt: Number Line Hop, then Number Detective, as one puzzle.
import { test } from 'node:test';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';
import { generate, verify } from '../src/games/number-hunt.js';

test('every day for two years, at every level, makes a valid puzzle in two parts', () => {
  for (const level of [1, 2, 3]) {
    everyDay((key) => assertValid(verify(generate(seedFor(key, 'number-hunt'), level)), `${key} level ${level}`));
  }
});
