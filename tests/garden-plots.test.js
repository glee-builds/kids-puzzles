// Tests for Garden Plots: area and perimeter with garden plots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay } from './helpers.js';
import { generate, verify, start, check, hint, areaOf, fenceOf, LEVELS, ROUNDS } from '../src/games/garden-plots.js';

const seed = (key) => seedFor(key, 'garden-plots');

test('every day for two years, at every level, makes 5 valid rounds of the kinds that level uses', () => {
  for (const level of [1, 2, 3]) {
    everyDay((key) => {
      const puzzle = generate(seed(key), level);
      const result = verify(puzzle);
      assert.ok(result.ok, `${key} level ${level}: ${result.problems.join('; ')}`);
      assert.deepEqual(puzzle.rounds.map((round) => round.kind), LEVELS[level - 1].kinds);
    });
  }
});

test('the same day and level always make the same plots', () => {
  assert.deepEqual(generate(seed('2026-12-20'), 2), generate(seed('2026-12-20'), 2));
});

test('no day repeats within 60 days, at any level', () => {
  for (const level of [1, 2, 3]) {
    const seen = new Map();
    const start = new Date('2027-01-01T12:00:00');
    for (let d = 0; d < 60; d++) {
      const day = new Date(start);
      day.setDate(start.getDate() + d);
      const key = day.toISOString().slice(0, 10);
      const text = JSON.stringify(generate(seed(key), level).rounds.map(({ kind, wide, tall, cut }) => [kind, wide, tall, cut]));
      assert.ok(!seen.has(text), `level ${level}: ${key} repeats ${seen.get(text)}`);
      seen.set(text, key);
    }
  }
});

test('level 1 plots fit a phone with every square drawn; levels 2 and 3 go up to 9', () => {
  everyDay((key) => {
    for (const round of generate(seed(key), 1).rounds) assert.ok(round.wide <= 5 && round.tall <= 4 && round.wide >= 2 && round.tall >= 2);
    for (const level of [2, 3]) {
      for (const round of generate(seed(key), level).rounds) assert.ok(round.wide <= 9 && round.tall <= 9 && round.wide >= 3);
    }
  });
});

test('area is the squares inside; an L-shaped plot takes away its cut corner, and its fence is the whole rectangle\'s', () => {
  assert.equal(areaOf({ wide: 4, tall: 3 }), 12);
  assert.equal(fenceOf({ wide: 4, tall: 3 }), 14);
  assert.equal(areaOf({ wide: 6, tall: 5, cut: { wide: 2, tall: 3 } }), 24);
});

test('the wrong choices include the classic mix-up: the fence for an area question, and the area for a fence question', () => {
  let areaMixUps = 0;
  let fenceMixUps = 0;
  everyDay((key) => {
    for (const round of generate(seed(key), 1).rounds) {
      if (round.kind === 'area' && round.choices.includes(fenceOf(round))) areaMixUps++;
      if (round.kind === 'fence' && round.choices.includes(areaOf(round))) fenceMixUps++;
    }
  });
  assert.ok(areaMixUps > 500 && fenceMixUps > 500, `${areaMixUps} ${fenceMixUps}`);
});

test('a right answer moves on; a miss stays on the round and is never shown for the player', () => {
  const puzzle = generate(seed('2026-12-20'), 2);
  let state = start(puzzle);
  const [first] = puzzle.rounds;
  const wrong = first.choices.find((choice) => choice !== first.answer);
  for (let i = 0; i < 4; i++) state = check(state, wrong);
  assert.equal(state.round, 0);
  for (const round of puzzle.rounds) state = check(state, round.answer);
  assert.equal(state.status, 'won');
});

test('hints name the mistake', () => {
  const plot = { wide: 4, tall: 3 };
  assert.match(hint({ kind: 'area', ...plot }, 14), /fence around the edge/);
  assert.match(hint({ kind: 'area', ...plot }, 8), /3 rows, with 4 squares/);
  assert.match(hint({ kind: 'fence', ...plot }, 12), /squares inside/);
  assert.match(hint({ kind: 'fence', ...plot }, 7), /only two sides/);
  assert.match(hint({ kind: 'side', ...plot, given: 12 }, 8), /rows of 4 make 12/);
  assert.match(hint({ kind: 'sideFence', ...plot, given: 14 }, 10), /use 8 pieces/);
  assert.match(hint({ kind: 'lArea', wide: 6, tall: 5, cut: { wide: 2, tall: 3 } }, 30), /corner that was cut out/);
});

test('verify turns away a wrong answer, a missing choice, and a repeated plot', () => {
  const puzzle = generate(seed('2026-12-20'), 3);
  const change = (i, edit) => ({ ...puzzle, rounds: puzzle.rounds.map((round, n) => (n === i ? { ...round, ...edit } : round)) });
  assert.equal(verify(change(0, { answer: puzzle.rounds[0].answer + 1 })).ok, false);
  assert.equal(verify(change(1, { choices: puzzle.rounds[1].choices.slice(0, 2) })).ok, false);
  assert.equal(verify(change(3, { wide: puzzle.rounds[0].wide, tall: puzzle.rounds[0].tall, cut: puzzle.rounds[0].cut, answer: puzzle.rounds[0].answer, choices: puzzle.rounds[0].choices })).ok, false);
  assert.equal(verify({ ...puzzle, rounds: puzzle.rounds.slice(1) }).ok, false);
  assert.equal(ROUNDS, 5);
});
