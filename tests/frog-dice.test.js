// Tests for src/games/frog-dice.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';
import {
  generate, verify, start, roll, toggleHold, choose, unchoose, check, turtleStep, turtleTurn,
  playGame, winner, scoreFor, plan, dieAt, hintFor, questionFor, total, BOXES, TYPED, ROLLS, MAX_TRIES,
} from '../src/games/frog-dice.js';

const seed = (key) => seedFor(key, 'frog-dice');
const sample = generate(seed('2026-11-29'));
/** A state on the player's turn with these dice already rolled. */
const withDice = (dice, extra = {}) => ({ ...start(), dice, rollsLeft: 2, ...extra });

test('every day for two years makes a game that can be played to the end', () => {
  everyDay((key) => {
    const puzzle = generate(seed(key));
    assertValid(verify(puzzle), key);
    const end = playGame(puzzle);
    assert.equal(end.status, 'done', key);
    assert.equal(Object.keys(end.cards.you).length + Object.keys(end.cards.turtle).length, 12, key);
  });
});

test('over many days, each side wins sometimes', () => {
  const wins = { you: 0, turtle: 0, tie: 0 };
  everyDay((key) => { wins[winner(playGame(generate(seed(key)))) || 'tie']++; }, 300);
  assert.ok(wins.you > 60 && wins.turtle > 60, JSON.stringify(wins));
});

test('the same day always rolls the same dice', () => {
  assert.deepEqual(generate(seed('2026-11-29')), sample);
  assert.deepEqual(roll(start(), sample).dice, roll(start(), generate(seed('2026-11-29'))).dice);
  assert.notDeepEqual(roll(start(), sample).dice, roll(start(), generate(seed('2026-11-30'))).dice);
});

test('dice are 1 to 6, and each number comes up about as often as the others', () => {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (let n = 0; n < 6000; n++) counts[dieAt(sample.seed, n)]++;
  assert.equal(counts[0], 0);
  for (let face = 1; face <= 6; face++) assert.ok(counts[face] > 850 && counts[face] < 1150, `${face}: ${counts[face]}`);
});

test('the boxes score the way the card says', () => {
  const cases = [
    [[3, 5, 2, 4, 1], { splash: 15, three: 0, four: 0, family: 0, path: 20, pond: 0 }],
    [[4, 4, 4, 2, 6], { splash: 20, three: 12, four: 0, family: 0, path: 0, pond: 0 }],
    [[5, 5, 1, 5, 5], { splash: 21, three: 15, four: 20, family: 0, path: 0, pond: 0 }],
    [[2, 2, 6, 6, 6], { splash: 22, three: 18, four: 0, family: 22, path: 0, pond: 0 }],
    [[3, 3, 3, 3, 3], { splash: 15, three: 9, four: 12, family: 15, path: 0, pond: 50 }],
    [[6, 4, 3, 5, 3], { splash: 21, three: 0, four: 0, family: 0, path: 20, pond: 0 }],
    [[1, 2, 3, 5, 6], { splash: 17, three: 0, four: 0, family: 0, path: 0, pond: 0 }],
  ];
  for (const [dice, want] of cases) {
    for (const box of BOXES) assert.equal(scoreFor(box.id, dice), want[box.id], `${box.id} for ${dice}`);
  }
});

test('roll: the first roll rolls all 5, then kept dice stay and the rest change; 3 rolls a turn', () => {
  let state = roll(start(), sample);
  assert.equal(state.dice.length, 5);
  assert.equal(state.rollsLeft, ROLLS - 1);
  const first = state.dice;
  state = toggleHold(toggleHold(state, 0), 3);
  assert.deepEqual(state.held, [true, false, false, true, false]);
  state = roll(state, sample);
  assert.equal(state.dice[0], first[0]);
  assert.equal(state.dice[3], first[3]);
  assert.equal(state.n, 8); // 5, then the 3 that weren't kept
  state = roll(state, sample);
  assert.equal(state.rollsLeft, 0);
  assert.throws(() => roll(state, sample));
  assert.equal(toggleHold(state, 1), state); // nothing to keep dice for after the last roll
});

test('the player types the points for the adding and times boxes; a right total fills the box', () => {
  let state = choose(withDice([4, 4, 4, 2, 6]), 'three');
  assert.equal(state.pending, 'three');
  assert.equal(questionFor('three', state.dice), 'Three 4s: 3 × 4 = ?');
  state = check(state, 12);
  assert.equal(state.last.correct, true);
  assert.equal(state.cards.you.three, 12);
  assert.equal(state.turn, 'turtle');
  assert.equal(state.dice, null);
  assert.equal(state.misses, 0);
});

test('a wrong total is a miss with a hint; the third shows the points and fills the box', () => {
  const dice = [5, 3, 6, 2, 2];
  let state = choose(withDice(dice), 'splash');
  assert.equal(questionFor('splash', dice), '5 + 3 + 6 + 2 + 2 = ?');
  state = check(state, 17);
  assert.deepEqual([state.last.correct, state.last.shown, state.pending, state.misses], [false, false, 'splash', 1]);
  assert.match(hintFor('splash', dice, 1), /one die at a time/);
  state = check(state, 19);
  assert.match(hintFor('splash', dice, 2), /5, 8, 14, …/);
  state = check(state, 20);
  assert.equal(state.last.shown, true);
  assert.equal(state.cards.you.splash, 18);
  assert.deepEqual([state.misses, state.helped], [MAX_TRIES, 1]);
  assert.equal(hintFor('four', [5, 5, 5, 5, 1], 2), 'Not quite. Count by 5s: 5, 10, 15, …');
});

test('Hop Path, Whole Pond, and a box worth 0 fill at once, with nothing to type', () => {
  let state = choose(withDice([1, 2, 3, 4, 6]), 'path');
  assert.deepEqual([state.pending, state.cards.you.path], [null, 20]);
  state = choose(withDice([1, 2, 3, 4, 6]), 'four');
  assert.deepEqual([state.pending, state.cards.you.four], [null, 0]);
  for (const id of TYPED) assert.ok(BOXES.some((box) => box.id === id));
});

test('a box can be picked again instead, and a filled box cannot be picked', () => {
  let state = choose(withDice([4, 4, 4, 2, 6]), 'three');
  state = unchoose(state);
  assert.equal(state.pending, null);
  state = check(choose(state, 'splash'), 20);
  assert.equal(state.cards.you.splash, 20);
  state = { ...state, turn: 'you', dice: [1, 1, 1, 1, 1] };
  assert.throws(() => choose(state, 'splash'));
});

test('it is not Old Turtle\'s turn while the player plays, and the player cannot play Old Turtle\'s turn', () => {
  assert.throws(() => turtleStep(start(), sample));
  const theirs = { ...start(), turn: 'turtle' };
  assert.throws(() => roll(theirs, sample, 'you'));
  assert.throws(() => choose({ ...theirs, dice: [1, 2, 3, 4, 5] }, 'path'));
});

test('Old Turtle takes a whole turn and fills exactly one box', () => {
  const state = turtleTurn({ ...start(), turn: 'turtle' }, sample);
  assert.equal(Object.keys(state.cards.turtle).length, 1);
  assert.equal(state.turn, 'you');
  assert.ok(state.n >= 5 && state.n <= 15);
});

test('Old Turtle plays sensibly: takes big boxes, keeps pairs, and goes for a path', () => {
  assert.deepEqual(plan([6, 6, 6, 6, 6], 2, {}), { box: 'pond' });
  assert.deepEqual(plan([2, 3, 4, 5, 1], 2, {}), { box: 'path' });
  assert.deepEqual(plan([3, 3, 1, 6, 2], 2, { path: 20 }), { hold: [true, true, false, false, false] });
  assert.deepEqual(plan([2, 3, 4, 4, 6], 2, {}), { hold: [true, true, true, false, false] });
  // No rolls left and nothing fits: a 0 goes in the hardest box left.
  assert.deepEqual(plan([1, 2, 4, 5, 1], 0, { splash: 20, three: 9 }), { box: 'pond' });
});

test('the game ends when both cards are full, and the bigger total wins', () => {
  const full = (points) => Object.fromEntries(BOXES.map((box) => [box.id, points]));
  // The player is one box short; Old Turtle's card is full.
  const you = { ...full(10) };
  delete you.splash;
  let state = withDice([6, 6, 6, 6, 5], { cards: { you, turtle: full(9) } });
  state = check(choose(state, 'splash'), 29);
  assert.equal(state.status, 'done');
  assert.deepEqual(state.result, { you: 79, turtle: 54 });
  assert.equal(winner(state), 'you');
  assert.throws(() => roll({ ...state, turn: 'you' }, sample));
  assert.equal(total({ a: 3, b: 4 }), 7);
});

test('a tie is a tie', () => {
  const full = Object.fromEntries(BOXES.map((box) => [box.id, 5]));
  const turtle = { ...full };
  delete turtle.pond;
  const state = turtleStep({ ...start(), turn: 'turtle', dice: [1, 2, 4, 5, 1], rollsLeft: 0, cards: { you: { ...full, pond: 0 }, turtle } }, sample);
  assert.equal(state.status, 'done');
  assert.equal(winner(state), null);
});

test('the whole game is plain data, so it can be saved and picked up', () => {
  let state = roll(start(), sample);
  state = toggleHold(state, 2);
  const copy = JSON.parse(JSON.stringify(state));
  assert.deepEqual(roll(copy, sample), roll(state, sample));
});

test('verify turns away a game with the wrong boxes or no seed', () => {
  assert.equal(verify({ ...sample, boxes: ['splash'] }).ok, false);
  assert.equal(verify({ ...sample, seed: 'x' }).ok, false);
});
