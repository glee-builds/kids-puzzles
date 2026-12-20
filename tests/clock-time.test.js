// Tests for src/games/clock-time.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';
import { generate, verify, start, check, hint, timeText, later, answerFor, CLOCKS, MINUTES, LATER_ROUNDS } from '../src/games/clock-time.js';

const seedForDay = (key) => seedFor(key, 'clock-time');
const sample = generate(seedForDay('2026-11-13'));

test('timeText writes minutes with two digits', () => {
  assert.equal(timeText(3, 0), '3:00');
  assert.equal(timeText(12, 5), '12:05');
});

test('every day for two years, at every level, makes 5 valid clocks', () => {
  for (const level of [1, 2, 3]) {
    everyDay((key) => {
      const puzzle = generate(seedForDay(key), level);
      assertValid(verify(puzzle), `level ${level}, ${key}`);
      for (const { minute } of puzzle.rounds) assert.ok(MINUTES[level - 1].includes(minute));
    });
  }
});

test('the same day and level always make the same clocks', () => {
  assert.deepEqual(generate(seedForDay('2026-11-13'), 1), sample);
});

test('one wrong choice is the time with the hands mixed up, when that is a different time', () => {
  let mixed = 0;
  everyDay((key) => {
    for (const { hour, minute, choices } of generate(seedForDay(key), 3).rounds) {
      const swapped = timeText(minute === 0 ? 12 : minute / 5, (hour % 12) * 5);
      if (swapped !== timeText(hour, minute)) { assert.ok(choices.includes(swapped)); mixed++; }
    }
  }, 60);
  assert.ok(mixed > 200);
});

test('the right times win; a miss stays put and the hint names the hand', () => {
  let state = start(sample);
  const first = sample.rounds[0];
  const wrongHour = timeText((first.hour % 12) + 1, first.minute);
  state = check(state, wrongHour);
  assert.equal(state.round, 0);
  assert.match(hint(first, wrongHour), /short hand shows the hour/);
  assert.match(hint({ hour: 3, minute: 30 }, '3:00'), /long hand shows the minutes/);
  for (const { hour, minute } of sample.rounds) state = check(state, timeText(hour, minute));
  assert.equal(state.status, 'won');
  assert.equal(state.round, CLOCKS);
});

test('verify catches a missing right answer', () => {
  const broken = structuredClone(sample);
  broken.rounds[0].choices = ['1:00', '2:00', '13:00'];
  assert.equal(verify(broken).ok, broken.rounds[0].choices.includes(timeText(broken.rounds[0].hour, broken.rounds[0].minute)));
});

test('later moves the time on, past the hour and past 12', () => {
  assert.deepEqual(later(3, 40, 35), { hour: 4, minute: 15 });
  assert.deepEqual(later(6, 15, 35), { hour: 6, minute: 50 });
  assert.deepEqual(later(12, 45, 20), { hour: 1, minute: 5 });
});

test('level 4: the last 2 clocks ask "minutes later", and the last always goes past the hour', () => {
  everyDay((key) => {
    const puzzle = generate(seedForDay(key), 4);
    assertValid(verify(puzzle), key);
    const laters = puzzle.rounds.filter((round) => round.plus);
    assert.equal(laters.length, LATER_ROUNDS);
    assert.ok(puzzle.rounds.slice(0, CLOCKS - LATER_ROUNDS).every((round) => !round.plus));
    const last = puzzle.rounds.at(-1);
    assert.ok(last.minute + last.plus >= 60);
    assert.ok(puzzle.rounds.at(-2).minute + puzzle.rounds.at(-2).plus < 60);
    // The hour left behind is always one of the wrong choices on the last clock.
    assert.ok(last.choices.includes(timeText(last.hour, (last.minute + last.plus) % 60)));
    for (const round of laters) assert.ok(round.choices.includes(answerFor(round)));
  });
});

test('levels 1 to 3 have no "minutes later" clocks', () => {
  for (const level of [1, 2, 3]) everyDay((key) => assert.ok(generate(seedForDay(key), level).rounds.every((round) => !round.plus)), 120);
});

test('"minutes later" answers move on; hints count to the next hour', () => {
  const round = { hour: 3, minute: 40, plus: 35, activity: 'a nap', choices: ['4:15', '3:15', '4:25'] };
  const puzzle = { level: 4, rounds: [...sample.rounds.slice(0, 4), round] };
  let state = { ...start(puzzle), round: 4 };
  state = check(state, '3:15');
  assert.equal(state.last.correct, false);
  state = check(state, '4:15');
  assert.equal(state.status, 'won');
  assert.match(hint(round, '3:15'), /new hour/);
  assert.match(hint(round, '4:25'), /3:40 to 4:00 is 20 minutes. Then 15 more/);
});
