// Tests for Count By, the skip-counting part of Times Garden.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay } from './helpers.js';
import { generate, verify, hint, STEPS, PER_DAY } from '../src/games/count-by.js';

const seed = (key) => seedFor(key, 'times-garden') + 2;

test('every day for two years, at every level, makes 2 valid rows', () => {
  for (const level of [1, 2, 3, 4]) {
    let day = 0;
    everyDay((key) => {
      const puzzle = generate(seed(key), level, day++);
      const result = verify(puzzle);
      assert.ok(result.ok, `${key} level ${level}: ${result.problems.join('; ')}`);
    }, 365);
  }
});

test('counts by 2s to 10s, 12s, and 15s, each one within 6 days', () => {
  assert.deepEqual(STEPS, [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15]);
  const seen = new Set();
  for (let day = 0; day < Math.ceil(STEPS.length / PER_DAY); day++) {
    for (const round of generate(1, 1, day).rounds) seen.add(round.step);
  }
  assert.equal(seen.size, STEPS.length);
});

test('the level changes the row: from the start, partway, back, then only two given', () => {
  const [one] = generate(5, 1, 0).rounds;
  assert.equal(one.times[0], 1);
  assert.equal(one.gaps.length, 2);
  const [two] = generate(5, 2, 0).rounds;
  assert.ok(two.times[0] >= 3 && two.times[1] > two.times[0]);
  assert.equal(two.gaps.length, 3);
  const [three] = generate(5, 3, 0).rounds;
  assert.ok(three.times[1] < three.times[0], 'level 3 counts back');
  const [four] = generate(5, 4, 0).rounds;
  assert.deepEqual(four.gaps, [2, 3, 4, 5]);
});

test('every number in a row is the step times its place, and the first two are never gaps at level 4', () => {
  for (const level of [1, 2, 3, 4]) {
    for (const round of generate(9, level, 3).rounds) {
      round.numbers.forEach((n, i) => assert.equal(n, round.times[i] * round.step));
      assert.ok(!round.gaps.includes(0));
    }
  }
});

test('the hint shows the hop from the number before', () => {
  assert.equal(hint({ step: 7, times: [1, 2, 3], numbers: [7, 14, 21] }, 2), '14 + 7 = ?');
  assert.equal(hint({ step: 7, times: [3, 2, 1], numbers: [21, 14, 7] }, 1), 'Counting back by 7s: 21 − 7 = ?');
});
