// Tests for src/games/frog-dice.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';
import {
  generate, verify, start, roll, toggleHold, choose, check, turtleStep, turtleTurn, playGame, winner,
  scoreFor, totalsOf, sumParts, plan, dieAt, hintFor, BOXES, TOP, ROLLS, MAX_TRIES, BONUS,
} from '../src/games/frog-dice.js';

const seed = (key) => seedFor(key, 'frog-dice');
const sample = generate(seed('2026-11-29'));
/** A state on the player's turn with these dice already rolled. */
const withDice = (dice, extra = {}) => ({ ...start(), dice, rollsLeft: 2, ...extra });
/** A card with every box filled with `points`, leaving out the boxes in `except`. */
const fullCard = (points, except = []) => Object.fromEntries(BOXES.filter((box) => !except.includes(box.id)).map((box) => [box.id, points]));

test('every day for two years makes a game that can be played to the end', () => {
  everyDay((key) => {
    const puzzle = generate(seed(key));
    assertValid(verify(puzzle), key);
    const end = playGame(puzzle);
    assert.equal(end.status, 'done', key);
    assert.equal(Object.keys(end.cards.you).length + Object.keys(end.cards.turtle).length, 26, key);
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

test('the boxes score the classic way', () => {
  const none = { n1: 0, n2: 0, n3: 0, n4: 0, n5: 0, n6: 0, three: 0, four: 0, family: 0, little: 0, big: 0, pond: 0 };
  const cases = [
    [[4, 4, 4, 2, 6], { ...none, n4: 12, n2: 2, n6: 6, three: 20, lucky: 20 }],
    [[5, 5, 1, 5, 5], { ...none, n5: 20, n1: 1, three: 21, four: 21, lucky: 21 }],
    [[2, 2, 6, 6, 6], { ...none, n2: 4, n6: 18, three: 22, family: 25, lucky: 22 }],
    [[3, 3, 3, 3, 3], { ...none, n3: 15, three: 15, four: 15, pond: 50, lucky: 15 }],
    [[6, 4, 3, 5, 3], { ...none, n6: 6, n4: 4, n3: 6, n5: 5, little: 30, lucky: 21 }],
    [[2, 3, 4, 5, 6], { ...none, n2: 2, n3: 3, n4: 4, n5: 5, n6: 6, little: 30, big: 40, lucky: 20 }],
    [[1, 2, 3, 5, 6], { ...none, n1: 1, n2: 2, n3: 3, n5: 5, n6: 6, lucky: 17 }],
  ];
  for (const [dice, want] of cases) {
    for (const box of BOXES) assert.equal(scoreFor(box.id, dice), want[box.id], `${box.id} for ${dice}`);
  }
});

test('the top earns 35 more at 63; the total is the top and the bottom', () => {
  const top = { n1: 3, n2: 6, n3: 9, n4: 12, n5: 15, n6: 18 }; // three of each: exactly 63
  assert.deepEqual(totalsOf({ ...top, lucky: 20 }), { raw: 63, bonus: BONUS, top: 98, bottom: 20, total: 118 });
  assert.equal(totalsOf({ ...top, n6: 12 }).bonus, 0);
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

test('choosing a box fills it with the points and hands the dice to Old Turtle', () => {
  const state = choose(withDice([4, 4, 4, 2, 6]), 'three');
  assert.equal(state.cards.you.three, 20);
  assert.deepEqual([state.turn, state.dice, state.rollsLeft], ['turtle', null, ROLLS]);
  assert.throws(() => choose({ ...state, turn: 'you', dice: [1, 1, 1, 1, 1] }, 'three')); // already filled
  assert.equal(choose(withDice([1, 2, 3, 4, 6]), 'pond').cards.you.pond, 0); // a 0 is allowed
  assert.throws(() => choose(start(), 'lucky')); // roll first
});

test('the player cannot play Old Turtle\'s turn, nor Old Turtle the player\'s', () => {
  assert.throws(() => turtleStep(start(), sample));
  const theirs = { ...start(), turn: 'turtle' };
  assert.throws(() => roll(theirs, sample, 'you'));
  assert.throws(() => choose({ ...theirs, dice: [1, 2, 3, 4, 5] }, 'little'));
});

test('Old Turtle takes a whole turn at once and fills exactly one box', () => {
  const state = turtleTurn({ ...start(), turn: 'turtle' }, sample);
  assert.equal(Object.keys(state.cards.turtle).length, 1);
  assert.equal(state.turn, 'you');
  assert.equal(state.last.kind, 'fill');
  assert.equal(state.last.dice.length, 5);
  assert.ok(state.n >= 5 && state.n <= 15);
});

test('Old Turtle plays sensibly: takes big boxes, keeps pairs, and goes for a run', () => {
  assert.deepEqual(plan([6, 6, 6, 6, 6], 2, {}), { box: 'pond' });
  assert.deepEqual(plan([2, 3, 4, 5, 6], 2, {}), { box: 'big' });
  assert.deepEqual(plan([2, 2, 6, 6, 6], 2, {}), { box: 'family' });
  assert.deepEqual(plan([3, 3, 1, 6, 2], 2, { little: 30, big: 40 }), { hold: [true, true, false, false, false] });
  assert.deepEqual(plan([2, 3, 4, 4, 6], 2, {}), { hold: [true, true, true, false, false] });
  // No rolls left and nothing fits: a 0 goes in the box it will miss least.
  const card = fullCard(5, ['n1', 'pond', 'lucky']);
  assert.deepEqual(plan([2, 3, 4, 6, 6], 0, card), { box: 'lucky' });
  assert.deepEqual(plan([2, 3, 4, 6, 6], 0, fullCard(5, ['n1', 'pond'])), { box: 'n1' });
});

test('when both cards are full, the player adds the top and the bottom', () => {
  const top = { n1: 3, n2: 6, n3: 9, n4: 12, n5: 15, n6: 18 };
  const you = { ...top, three: 20, four: 0, family: 25, little: 30, big: 0, pond: 0 };
  let state = withDice([4, 4, 4, 2, 6], { cards: { you, turtle: fullCard(9) } });
  state = choose(state, 'lucky');
  assert.equal(state.status, 'adding');
  assert.deepEqual(sumParts(state), [98, 95]);
  assert.throws(() => roll({ ...state, turn: 'you' }, sample));
  state = check(state, 193);
  assert.deepEqual([state.status, state.last.correct, state.misses], ['done', true, 0]);
  assert.equal(winner(state), 'you');
});

test('a wrong total is a miss with a hint; the third shows it', () => {
  let state = { ...start(), status: 'adding', cards: { you: { ...fullCard(0), n6: 18, lucky: 27 }, turtle: fullCard(3) } };
  assert.deepEqual(sumParts(state), [18, 27]);
  state = check(state, 44);
  assert.deepEqual([state.status, state.misses], ['adding', 1]);
  assert.equal(hintFor([18, 27], 1), 'Not quite. Try 18 + 20 first, then add 7.');
  assert.equal(hintFor([18, 27], 2), 'Not quite. 18 + 20 = 38. Now add 7.');
  state = check(check(state, 46), 47);
  assert.deepEqual([state.status, state.last.shown, state.misses, state.helped], ['done', true, MAX_TRIES, 1]);
  assert.equal(winner(state), 'you'); // 45 to 39
});

test('a tie is a tie', () => {
  const state = { ...start(), status: 'done', cards: { you: fullCard(4), turtle: fullCard(4) } };
  assert.equal(winner(state), null);
});

test('the whole game is plain data, so it can be saved and picked up', () => {
  let state = roll(start(), sample);
  state = toggleHold(state, 2);
  const copy = JSON.parse(JSON.stringify(state));
  assert.deepEqual(roll(copy, sample), roll(state, sample));
});

test('verify turns away a game with the wrong boxes or no seed', () => {
  assert.equal(verify({ ...sample, boxes: ['lucky'] }).ok, false);
  assert.equal(verify({ ...sample, seed: 'x' }).ok, false);
  assert.equal(TOP.length + 7, BOXES.length);
});
