// Tests for src/games/number-line.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';
import {
  generate, verify, positions, start, check, hint, windowFor, HOPS, MAX_TRIES, answers, roundTo, roundingWindow, unitFor,
} from '../src/games/number-line.js';

const seedForDay = (key) => seedFor(key, 'number-line');

// A fixed set of hops: 34 → 44 → 41 → 61 → 66 → 56
const fixed = {
  start: 34,
  hops: [
    { op: '+', amount: 10 },
    { op: '-', amount: 3 },
    { op: '+', amount: 20 },
    { op: '+', amount: 5 },
    { op: '-', amount: 10 },
  ],
};

// --- generate ---

test('positions follows each hop', () => {
  assert.deepEqual(positions(fixed), [34, 44, 41, 61, 66, 56]);
});

test('generate gives the same hops for the same day', () => {
  assert.deepEqual(generate(seedForDay('2026-11-08')), generate(seedForDay('2026-11-08')));
});

test('every day for two years makes valid hops between 0 and 100', () => {
  everyDay((key) => {
    const puzzle = generate(seedForDay(key));
    assertValid(verify(puzzle), key);
    assert.equal(puzzle.hops.length, HOPS);
  });
});

test('verify catches hops that leave 0 to 100 or are all the same kind', () => {
  assert.equal(verify(fixed).ok, true);
  assert.equal(verify({ start: 95, hops: fixed.hops }).ok, false); // 95 + 10 = 105
  const allTens = fixed.hops.map((h) => ({ ...h, amount: 10 }));
  assert.equal(verify({ start: 50, hops: allTens }).ok, false);
  const allForward = fixed.hops.map((h) => ({ ...h, op: '+' }));
  assert.equal(verify({ start: 10, hops: allForward }).ok, false);
});

// --- check ---

test('check: the right landing spot moves to the next hop', () => {
  const state = check(start(fixed), 44);
  assert.equal(state.hop, 1);
  assert.equal(state.last.correct, true);
});

test('check: a wrong answer stays on the same hop', () => {
  const state = check(start(fixed), 45);
  assert.equal(state.hop, 0);
  assert.equal(state.tries[0], 1);
});

test(`check: after ${MAX_TRIES} misses the frog hops there itself`, () => {
  let state = start(fixed);
  for (let i = 0; i < MAX_TRIES; i++) state = check(state, 1);
  assert.equal(state.hop, 1);
  assert.deepEqual(state.revealed, [0]);
  assert.equal(state.last.revealed, true);
});

test('check: answering every hop wins', () => {
  let state = start(fixed);
  for (const spot of positions(fixed).slice(1)) state = check(state, spot);
  assert.equal(state.status, 'won');
  assert.throws(() => check(state, 1));
});

// --- hints ---

test('hint: tens hops talk about the tens digit, then show the sentence', () => {
  let state = start(fixed);
  assert.equal(hint(state), '+10 means one ten more. Change the tens digit.');
  state = check(check(state, 1), 1);
  assert.equal(hint(state), '34 + 10 = ?');
});

test('hint: ones hops say count on or count back', () => {
  const state = check(start(fixed), 44); // now on hop 1: 44 − 3
  assert.equal(hint(state), 'Count back 3 from 44.');
});

test('hint: bigger tens hops name the number of tens', () => {
  let state = start(fixed);
  for (const spot of [44, 41]) state = check(state, spot); // now on hop 2: 41 + 20
  assert.equal(hint(state), '+20 means 2 tens more. Change the tens digit.');
});

// --- windowFor ---

test('windowFor always shows the frog and where it lands, at least 20 wide', () => {
  for (const [from, to] of [[34, 44], [41, 61], [5, 2], [95, 100], [100, 90], [0, 9], [58, 78]]) {
    const { lo, hi } = windowFor(from, to);
    assert.ok(lo <= Math.min(from, to) && hi >= Math.max(from, to), `${from}→${to}: ${lo}-${hi}`);
    assert.ok(hi - lo >= 20, `${from}→${to}: only ${hi - lo} wide`);
    assert.ok(lo >= 0 && hi <= 100, `${from}→${to}: ${lo}-${hi} leaves 0-100`);
    assert.equal(lo % 10, 0);
  }
});

// --- level 2: hundreds and tens, up to 1,000 ---

test('level 2: every day for two years makes valid hops of hundreds and tens between 0 and 1,000', () => {
  everyDay((key) => {
    const puzzle = generate(seedForDay(key), 2);
    assertValid(verify(puzzle), key);
    assert.equal(puzzle.unit, 10);
    assert.ok(positions(puzzle).every((n) => n % 10 === 0 && n >= 0 && n <= 1000), key);
    assert.ok(puzzle.hops.some((h) => h.amount % 100 === 0) && puzzle.hops.some((h) => h.amount % 100 !== 0), key);
  });
});

test('level 2 hints talk about hundreds, and counting by tens', () => {
  const puzzle = { level: 2, unit: 10, start: 340, hops: [{ op: '+', amount: 100 }, { op: '-', amount: 30 }, { op: '+', amount: 200 }, { op: '+', amount: 50 }, { op: '-', amount: 100 }] };
  assertValid(verify(puzzle), 'fixed level 2');
  assert.match(hint(start(puzzle)), /one hundred more\. Change the hundreds digit/);
  assert.match(hint({ ...start(puzzle), hop: 1 }), /3 tens\. Count back by tens from 440/);
  assert.deepEqual(windowFor(440, 410, 10), { lo: 400, hi: 600 });
});

test('level 1 puzzles keep their old shape, so a saved half-done puzzle still matches', () => {
  assert.deepEqual(Object.keys(generate(seedForDay('2026-11-08'))), ['start', 'hops']);
  assert.equal(unitFor(1), 1);
});

// --- level 3: rounding ---

test('roundTo rounds to the nearest 10 or 100, and the middle rounds up', () => {
  assert.equal(roundTo(347, 10), 350);
  assert.equal(roundTo(343, 10), 340);
  assert.equal(roundTo(345, 10), 350);
  assert.equal(roundTo(347, 100), 300);
  assert.equal(roundTo(350, 100), 400);
  assert.equal(roundTo(951, 100), 1000);
});

test('level 3: every day for two years makes 5 numbers to round, taking turns, with exactly one in the middle', () => {
  everyDay((key) => {
    const puzzle = generate(seedForDay(key), 3);
    assertValid(verify(puzzle), key);
    assert.deepEqual(puzzle.rounds.map((r) => r.to), [10, 100, 10, 100, 10]);
  });
});

test('level 3: right answers move on, and the hints say which two numbers it sits between', () => {
  const puzzle = { level: 3, unit: 10, rounds: [{ n: 347, to: 10 }, { n: 350, to: 100 }, { n: 812, to: 10 }, { n: 461, to: 100 }, { n: 128, to: 10 }] };
  assertValid(verify(puzzle), 'fixed level 3');
  assert.deepEqual(answers(puzzle), [350, 400, 810, 500, 130]);
  let state = check(start(puzzle), 340);
  assert.match(hint(state), /between 340 and 350/);
  state = check(state, 340);
  assert.match(hint(state), /345 or more, so it rounds up to 350/);
  state = check(state, 350);
  assert.equal(state.hop, 1);
  assert.deepEqual(roundingWindow(puzzle.rounds[1]), { lo: 300, hi: 400, step: 10 });
});

test('verify catches a rounding day with no middle number, or one already rounded', () => {
  const rounds = [{ n: 347, to: 10 }, { n: 361, to: 100 }, { n: 812, to: 10 }, { n: 461, to: 100 }, { n: 128, to: 10 }];
  assert.match(verify({ rounds }).problems.join(), /exactly one/);
  assert.match(verify({ rounds: [{ n: 340, to: 10 }, ...rounds.slice(1)] }).problems.join(), /already rounded/);
});
