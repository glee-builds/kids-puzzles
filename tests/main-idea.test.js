// Tests for src/games/main-idea.js and data/main-idea.json.
// Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay, loadData, assertValid } from './helpers.js';
import {
  generate, verify, start, check, hint, passageProblems, mainChoices, turnFor, PASSAGES_PER_DAY,
} from '../src/games/main-idea.js';

const PASSAGES = loadData('main-idea.json').passages;
const WINDOW = 6; // the number of Reading puzzles, which take turns in Today's 5
const seed = (key) => seedFor(key, 'main-idea');
const sample = generate(seed('2026-12-20'), PASSAGES, 414, WINDOW, 1);

// --- the paragraphs ---

test('every paragraph has 4 sentences, 4 different main ideas, 3 titles, and a detail that is not the first sentence', () => {
  for (const passage of PASSAGES) assert.deepEqual(passageProblems(passage), [], passage.id);
});

test('there are at least 32 paragraphs, with different ids and no sentence used twice', () => {
  assert.ok(PASSAGES.length >= 32, `only ${PASSAGES.length}`);
  assert.equal(new Set(PASSAGES.map((p) => p.id)).size, PASSAGES.length);
  const sentences = PASSAGES.flatMap((p) => p.sentences);
  assert.equal(new Set(sentences).size, sentences.length);
});

test('a paragraph fits a phone: at most 55 words', () => {
  for (const passage of PASSAGES) {
    const words = passage.sentences.join(' ').split(/\s+/).length;
    assert.ok(words <= 55, `${passage.id} has ${words} words`);
  }
});

test('the right main idea never appears word for word in the paragraph', () => {
  for (const passage of PASSAGES) {
    assert.ok(!passage.sentences.join(' ').toLowerCase().includes(passage.main.toLowerCase()), passage.id);
  }
});

test('passageProblems catches a missing field, a wrong number of sentences, and a detail that is the first sentence', () => {
  const good = PASSAGES[0];
  assert.match(passageProblems({ ...good, main: '' }).join(), /missing/);
  assert.match(passageProblems({ ...good, sentences: good.sentences.slice(1) }).join(), /4 sentences/);
  assert.match(passageProblems({ ...good, answer: 0 }).join(), /not the first/);
  assert.match(passageProblems({ ...good, tooBig: good.main }).join(), /different/);
});

// --- making the puzzle ---

test('every day for two years, at every level, makes a valid puzzle', () => {
  everyDay((key, day) => {
    for (const level of [1, 2, 3]) assertValid(verify(generate(seed(key), PASSAGES, day, WINDOW, level)), `${key} level ${level}`);
  });
});

test('the same day and level always make the same puzzle', () => {
  assert.deepEqual(generate(seed('2026-12-20'), PASSAGES, 414, WINDOW, 2), generate(seed('2026-12-20'), PASSAGES, 414, WINDOW, 2));
});

test('each level uses its own wrong choices: something else, something too big, then titles', () => {
  const p = PASSAGES[0];
  assert.deepEqual(mainChoices(p, 1), [p.main, p.tooSmall, p.notIt]);
  assert.deepEqual(mainChoices(p, 2), [p.main, p.tooSmall, p.tooBig]);
  assert.deepEqual(mainChoices(p, 3), p.titles);
});

test('fresh for 60 days: a paragraph never comes back within 60 days, except inside its own window', () => {
  const ids = (day) => generate(seed(`d${day}`), PASSAGES, day, WINDOW, 1).rounds.filter((r) => r.kind === 'main').map((r) => r.passage.id);
  everyDay((key, day) => {
    const today = ids(day);
    for (let later = day + 1; later < day + 60; later++) {
      if (turnFor(later, WINDOW) === turnFor(day, WINDOW)) continue;
      assert.ok(!ids(later).some((id) => today.includes(id)), `day ${day} and day ${later} share a paragraph`);
    }
  }, 120);
});

test('the days of one window share their paragraphs, so the day it is in Today\'s 5 has them', () => {
  assert.equal(turnFor(12, 6), turnFor(17, 6));
  assert.notEqual(turnFor(17, 6), turnFor(18, 6));
  const a = generate(seed('x'), PASSAGES, 12, 6).rounds.map((r) => r.passage.id);
  const b = generate(seed('y'), PASSAGES, 17, 6).rounds.map((r) => r.passage.id);
  assert.deepEqual(a, b);
});

// --- playing ---

test('a right answer moves on; a wrong main idea stays, and the third try is always right', () => {
  let state = start(sample);
  const round = sample.rounds[0];
  const wrong = round.choices.filter((c) => c !== round.answer);
  state = check(state, wrong[0]);
  assert.equal(state.round, 0);
  state = check(state, wrong[1]);
  assert.equal(state.round, 0);
  state = check(state, round.answer);
  assert.equal(state.round, 1);
  assert.deepEqual(state.shown, []);
});

test('the third wrong sentence shows the detail and moves on', () => {
  let state = { ...start(sample), round: 1 };
  const wrong = [0, 1, 2, 3].filter((n) => n !== sample.rounds[1].answer);
  for (const n of wrong) state = check(state, n);
  assert.equal(state.round, 2);
  assert.deepEqual(state.shown, [1]);
});

test('playing every round right finishes the puzzle', () => {
  let state = start(sample);
  for (const round of sample.rounds) state = check(state, round.answer);
  assert.equal(state.status, 'won');
  assert.equal(sample.rounds.length, PASSAGES_PER_DAY * 2);
});

test('the hint says why a wrong main idea is wrong', () => {
  const round = sample.rounds[0];
  const { passage } = round;
  assert.match(hint(round, passage.tooSmall), /only one part/);
  assert.match(hint(round, passage.tooBig), /too big/);
  assert.match(hint(round, passage.notIt), /doesn't talk about/);
});
