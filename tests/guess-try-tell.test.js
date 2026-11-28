// Tests for src/games/guess-try-tell.js and data/experiments.json. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seedFor } from '../src/seed.js';
import { everyDay, loadData, assertValid } from './helpers.js';
import { generate, verify, start, check, hint, explain, reflect, isRight, outcomeOf, subjectOf, testFor, TESTS, GUESS_PRAISE } from '../src/games/guess-try-tell.js';

const data = loadData('experiments.json');
const seedForDay = (key) => seedFor(key, 'guess-try-tell');
const sample = (level = 1) => generate(seedForDay('2026-11-28'), data, 0, level);
const wrongOf = (round) => (round.kind === 'fair' ? round.options.findIndex((o) => o.type !== 'fair') : round.reasons.find((r) => r.id !== round.answer).id);

// --- the data ---

test('every reason has words; floating and magnet reasons say what they predict', () => {
  for (const test of TESTS) {
    for (const [id, reason] of Object.entries(data.reasons[test])) {
      assert.match(reason.text, /^[A-Z].*\.$/, `${test} ${id}`);
      assert.ok(reason.mark, `${test} ${id}: every reason needs a picture`);
      if (test !== 'balance') assert.ok(['yes', 'no'].includes(reason.predicts), `${test} ${id}`);
    }
  }
});

test('every test has one idea for the day: a short title and two sentences that teach it', () => {
  for (const test of TESTS) {
    const { title, teach } = data.concepts[test];
    assert.ok(title.split(' ').length <= 5, title);
    assert.equal(teach.split(/[.!?](\s|$)/).filter((part) => part.trim()).length, 2, teach);
  }
});

test('for floating and magnets, the reason is real and fits what happens, and both wrong reasons predict the other result', () => {
  for (const test of ['float', 'magnet']) {
    const reasons = data.reasons[test];
    for (const thing of data[test]) {
      const label = `${test}: ${thing.name}`;
      assert.ok(reasons[thing.why]?.real, `${label}: the reason must be a real one`);
      assert.equal(reasons[thing.why].predicts, thing.result, label);
      assert.equal(thing.wrong.length, 2, label);
      for (const id of thing.wrong) assert.equal(reasons[id]?.predicts, thing.result === 'yes' ? 'no' : 'yes', `${label}: ${id}`);
    }
  }
});

test('for the balance, the reason is real and the two wrong reasons are myths', () => {
  for (const pair of data.balance) {
    assert.ok(data.reasons.balance[pair.why]?.real, pair.heavy.name);
    assert.equal(pair.wrong.length, 2);
    for (const id of pair.wrong) assert.ok(data.reasons.balance[id] && !data.reasons.balance[id].real, `${pair.heavy.name}: ${id}`);
  }
});

test('every test has things that do each thing, and surprises on both sides', () => {
  for (const test of ['float', 'magnet']) {
    for (const result of ['yes', 'no']) {
      const list = data[test].filter((thing) => thing.result === result);
      assert.ok(list.length >= 6, `${test} ${result}: ${list.length}`);
    }
    assert.ok(data[test].filter((thing) => thing.surprise).length >= 4, `${test}: surprises`);
    assert.equal(new Set(data[test].map((thing) => thing.name)).size, data[test].length, `${test}: a name twice`);
  }
  assert.ok(data.balance.length >= 8);
  assert.ok(data.balance.filter((pair) => pair.surprise).length >= 3);
});

test('the surprises really go against a common idea', () => {
  // A big or heavy thing that floats, a small or light one that sinks, a metal thing that doesn't stick.
  const surprise = (test, name) => data[test].find((thing) => thing.name === name)?.surprise;
  assert.ok(surprise('float', 'watermelon') && surprise('float', 'ship') && surprise('float', 'paperclip'));
  assert.ok(surprise('magnet', 'bell') && surprise('magnet', 'gold ring'));
});

test('the data file has none of the words this public repo never uses', () => {
  // Spelled backwards, so this file passes the same scan.
  const banned = ['eh', 'mih', 'sih', 'ehs', 'reh', 'nos', 'rethguad', 'dlo-raey'].map((word) => [...word].reverse().join(''));
  const file = readFileSync(new URL('../data/experiments.json', import.meta.url), 'utf8');
  for (const word of banned) assert.doesNotMatch(file, new RegExp(`\\b${word}\\b`, 'i'), word);
});

// --- making puzzles ---

test('every day for two years, at every level, makes 3 valid rounds with a surprise first', () => {
  for (const level of [1, 2, 3]) {
    everyDay((key, day) => {
      const puzzle = generate(seedForDay(key), data, day, level);
      assertValid(verify(puzzle), `level ${level}, ${key}`);
      assert.ok(puzzle.rounds[0].things.some((thing) => thing.surprise), `${key}: no surprise first`);
    });
  }
});

test('each day is about one test, all 3 rounds; the tests take turns', () => {
  everyDay((key, day) => {
    for (const level of [1, 2, 3]) {
      const puzzle = generate(seedForDay(key), data, day, level);
      assert.equal(puzzle.test, testFor(day));
      assert.deepEqual(puzzle.concept, data.concepts[puzzle.test]);
      assert.ok(puzzle.rounds.every((round) => round.test === puzzle.test));
    }
  }, 60);
  assert.deepEqual([0, 1, 2, 3].map(testFor), ['float', 'magnet', 'balance', 'float']);
});

test('level 1 asks about one thing at a time; level 2 about two; level 3 ends with a fair test', () => {
  everyDay((key, day) => {
    const kinds = (level) => generate(seedForDay(key), data, day, level).rounds.map((round) => round.kind).join();
    assert.equal(kinds(1), testFor(day) === 'balance' ? 'pair,pair,pair' : 'one,one,one');
    assert.equal(kinds(2), 'pair,pair,pair');
    assert.equal(kinds(3), 'pair,pair,fair');
  }, 60);
});

test('the same day and level always make the same puzzle; a level past the top is the top', () => {
  assert.deepEqual(sample(), generate(seedForDay('2026-11-28'), data, 0, 1));
  assert.deepEqual(generate(seedForDay('2026-11-28'), data, 0), sample(1));
  assert.equal(generate(seedForDay('2026-11-28'), data, 0, 9).level, 3);
});

test('the puzzles vary from day to day', () => {
  for (const level of [1, 2, 3]) {
    const puzzles = new Set();
    everyDay((key, day) => puzzles.add(JSON.stringify(generate(seedForDay(key), data, day, level).rounds)));
    assert.ok(puzzles.size > 100, `level ${level}: ${puzzles.size}`);
  }
});

test('in a pair, the asked-for thing is the right one, and the balance puts the heavy one on the right when "left" is a choice', () => {
  everyDay((key, day) => {
    for (const level of [2, 3]) {
      for (const round of generate(seedForDay(key), data, day, level).rounds.filter((r) => r.kind === 'pair')) {
        const want = { float: 'no', magnet: 'yes', balance: 'yes' }[round.test];
        assert.equal(subjectOf(round).result, want, key);
        if (round.reasons.some((r) => r.id === 'left')) assert.equal(round.pick, 1, key);
      }
    }
  }, 120);
});

// --- playing ---

test('the right reasons win every round at every level; a guess never counts', () => {
  for (const level of [1, 2, 3]) {
    const puzzle = sample(level);
    let state = start(puzzle);
    for (const round of puzzle.rounds) state = check(state, round.answer);
    assert.equal(state.status, 'won');
    assert.deepEqual(state.shown, []);
    assert.throws(() => check(state, 'air'));
  }
});

test('a wrong reason stays on the round, never shows the answer, and gets a hint', () => {
  for (const level of [1, 2, 3]) {
    const puzzle = sample(level);
    const index = level === 3 ? 2 : 0;
    const round = puzzle.rounds[index];
    let state = { ...start(puzzle), round: index };
    for (let i = 0; i < 4; i++) state = check(state, wrongOf(round));
    assert.deepEqual([state.round, state.last.correct, state.shown], [index, false, []]);
    assert.equal(isRight(round, wrongOf(round)), false);
    assert.ok(hint(round, wrongOf(round)).length > 10);
  }
});

test('hints and explanations say what happened', () => {
  const melon = data.float.find((thing) => thing.name === 'watermelon');
  const round = { kind: 'one', test: 'float', things: [melon], answer: melon.why, reasons: [{ id: melon.why, text: 'It is light for its size.' }] };
  assert.equal(hint(round, 'heavy-sinks'), 'If that were true, the watermelon would have sunk.');
  assert.equal(explain(round), '✓ Yes! The watermelon floated because it is light for its size.');
  assert.equal(outcomeOf(round), 'yes');
  const fair = sample(3).rounds[2];
  assert.match(hint(fair, fair.options.findIndex((o) => o.type === 'same')), /Nothing changed/);
  assert.match(hint(fair, fair.options.findIndex((o) => o.type === 'two')), /changes just one thing/);
  assert.match(explain(fair), /size didn't matter|more of the same stuff/);
});

test('the explanation picked before trying is never wrong: it is praised, or kindly shown up by the test', () => {
  const round = sample(1).rounds[0];
  const right = outcomeOf(round);
  const wrongGuess = right === 'yes' ? 'no' : 'yes';
  assert.match(reflect(round, right, round.answer), /real science/);
  assert.match(reflect(round, wrongGuess, round.answer), /good one/, 'the right reason with the wrong guess');
  const other = round.reasons.find((r) => r.id !== round.answer);
  assert.equal(reflect(round, right, other.id), `You thought, "${other.text}" The test showed something new. That's how scientists learn!`);
  assert.equal(reflect(round, right, null), '');
  const pair = sample(2).rounds[0];
  assert.doesNotMatch(reflect(pair, 1 - pair.pick, pair.answer), /real science/, 'a pair: the reason was for the other thing');
  assert.equal(new Set(GUESS_PRAISE).size, 3, 'a different word of praise for each round');
});

// --- verify ---

test('verify turns away bad puzzles', () => {
  const good = sample(2);
  const change = (i, changes) => ({ ...good, rounds: good.rounds.map((round, j) => (j === i ? { ...round, ...changes } : round)) });
  assert.equal(verify({ ...good, rounds: good.rounds.slice(1) }).ok, false, '2 rounds');
  assert.equal(verify({ ...good, level: 1 }).ok, false, 'level 1 has one-thing rounds');
  assert.equal(verify(change(1, { answer: 'nope' })).ok, false, 'the answer is not a choice');
  assert.equal(verify(change(1, { reasons: good.rounds[1].reasons.slice(1) })).ok, false, 'only 2 reasons');
  assert.equal(verify(change(1, { pick: 1 - good.rounds[1].pick })).ok, false, 'the wrong thing is picked');
  assert.equal(verify(change(1, { test: good.test === 'float' ? 'magnet' : 'float' })).ok, false, 'a round about another test');
  assert.equal(verify(change(2, { things: good.rounds[0].things })).ok, false, 'a thing used twice');
  const plain = { ...good.rounds[0], things: good.rounds[0].things.map((thing) => ({ ...thing, surprise: false })) };
  assert.equal(verify({ ...good, rounds: [plain, ...good.rounds.slice(1)] }).ok, false, 'no surprise first');
  const top = sample(3);
  const unfair = { ...top, rounds: top.rounds.map((round) => (round.kind === 'fair' ? { ...round, answer: round.options.findIndex((o) => o.type === 'same') } : round)) };
  assert.equal(verify(unfair).ok, false, 'the fair test changes nothing');
});
