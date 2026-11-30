// Tests for src/games/math-mix-ups.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';
import { generate, verify, start, check, switchHeat, roundsAt, hint, kindsForDay, turnFor, deckSizes, KINDS, HEATS } from '../src/games/math-mix-ups.js';

const seedForDay = (key) => seedFor(key, 'math-mix-ups');
const sample = generate(seedForDay('2026-11-14'), 0);

/** Every round of one kind over `days` days at a level (1 mild, 2 spicy). */
function roundsOf(kind, level, days = 400) {
  const found = [];
  let day = 0;
  everyDay((key) => {
    found.push(...roundsAt(generate(seedForDay(key), day), level).filter((round) => round.kind === kind));
    day += 1;
  }, days);
  return found;
}

test('every day for two years, mild and spicy, makes 3 valid rounds', () => {
  let day = 0;
  everyDay((key) => {
    const puzzle = generate(seedForDay(key), day);
    assertValid(verify(puzzle), key);
    for (const level of [1, 2]) assert.deepEqual(roundsAt(puzzle, level).map((r) => r.kind), kindsForDay(day));
    day += 1;
  });
});

test('the same day and level always make the same rounds', () => {
  assert.deepEqual(generate(seedForDay('2026-11-14'), 0), sample);
});

test('each day has 3 different kinds, and all 11 kinds come around within 4 days', () => {
  assert.equal(KINDS.length, 11);
  for (let day = 0; day < 40; day++) {
    assert.equal(new Set(kindsForDay(day)).size, 3);
    const seen = new Set([0, 1, 2, 3].flatMap((d) => kindsForDay(day + d)));
    assert.equal(seen.size, KINDS.length, `days ${day} to ${day + 3}`);
  }
});

test('a kind comes around once in every 11 rounds, so its turn goes up by one each time', () => {
  const turns = Object.fromEntries(KINDS.map((kind) => [kind, []]));
  for (let day = 0; day < 200; day++) kindsForDay(day).forEach((kind, place) => turns[kind].push(turnFor(day, place)));
  for (const kind of KINDS) assert.deepEqual(turns[kind], turns[kind].map((_, i) => turns[kind][0] + i), kind);
});

test('no round comes back within 60 days, at either heat', () => {
  // A round is the same if everything but the order of its choices is the same.
  const sameAs = (round) => JSON.stringify({ ...round, choices: [...round.choices].sort((a, b) => a - b) });
  for (const level of [1, 2]) {
    const days = [];
    everyDay((key, day) => days.push(roundsAt(generate(seedForDay(key), day), level).map(sameAs)));
    days.forEach((rounds, day) => {
      const recent = new Set(days.slice(Math.max(0, day - 59), day).flat());
      for (const round of rounds) assert.ok(!recent.has(round), `level ${level}, day ${day}: ${round.slice(0, 120)}`);
    });
  }
});

test('no two rounds of a kind in 60 days ask the same thing with new animals or examples', () => {
  // The numbers that make a round different: its answer and everything it shows, but not the story's animals.
  const core = (round) => JSON.stringify([round.kind, round.answer, round.sentence, round.lines, round.scales, round.count, round.numbers, round.rule, round.input, round.form, round.wide, round.tall, round.cut, round.group, round.steps, round.clues, round.from, round.down, round.right]);
  for (const level of [1, 2]) {
    const days = [];
    everyDay((key, day) => days.push(roundsAt(generate(seedForDay(key), day), level).map(core)));
    days.forEach((rounds, day) => {
      const recent = new Set(days.slice(Math.max(0, day - 59), day).flat());
      for (const round of rounds) assert.ok(!recent.has(round), `level ${level}, day ${day}: ${round.slice(0, 120)}`);
    });
  }
});

test('every deck is longer than the times its kind comes in 60 days', () => {
  const most = Math.ceil((60 * 3) / KINDS.length) + 1;
  for (const [kind, sizes] of Object.entries(deckSizes())) for (const size of sizes) assert.ok(size >= most, `${kind}: ${size} cards`);
});

test('there are two heats, and a level above 2 is still spicy', () => {
  assert.deepEqual(HEATS, ['Mild', 'Spicy']);
  assert.equal(sample.heats.length, 2);
  assert.equal(roundsAt(sample, 5), sample.heats[1]);
  assert.equal(start(sample, 9).level, 2);
});

test('switching heat keeps the round, and the answer is then judged at the new heat', () => {
  let state = start(sample, 1);
  state = check(state, sample.heats[0][0].answer);
  assert.equal(state.round, 1);
  state = switchHeat(state, 2);
  assert.equal(state.round, 1);
  assert.equal(state.level, 2);
  state = check(state, sample.heats[1][1].answer);
  assert.equal(state.round, 2);
  state = switchHeat(state, 1);
  state = check(state, sample.heats[0][2].answer);
  assert.equal(state.status, 'won');
});

test('the sums stay small: times facts to 9 × 9, everything else below 100', () => {
  for (const level of [1, 2]) {
    for (const kind of KINDS) {
      for (const round of roundsOf(kind, level, 200)) {
        assert.ok(round.answer <= 99 && Math.max(...round.choices) <= 99, `${kind}: ${round.answer}`);
      }
    }
  }
  for (const round of roundsOf('missing', 2).filter((r) => r.sentence.includes('×'))) {
    const [a, product] = round.sentence.match(/\d+/g).map(Number);
    assert.ok(a <= 9 && round.answer <= 9 && product <= 81, round.sentence);
  }
});

test('mild rounds take one step', () => {
  for (const round of roundsOf('shapes', 1)) assert.equal(round.lines.length, 2);
  for (const round of roundsOf('scale', 1)) {
    assert.equal(round.scales.length, 1);
    assert.ok(round.scales[0].left.every((shape) => shape === 'triangle'));
  }
  for (const round of roundsOf('machine', 1)) { assert.equal(round.backwards, false); assert.match(round.rule, /^(add \d|take away \d|double it)$/); }
  for (const round of roundsOf('missing', 1)) assert.match(round.sentence, /^(\d \+ □|□ \+ \d) = \d+$/);
  for (const round of roundsOf('equal', 1)) assert.match(round.sentence, /^\d \+ \d = (\d+ \+ □|□ \+ \d+)$/);
  for (const round of roundsOf('area', 1)) assert.ok(['count', 'fill'].includes(round.form));
  for (const round of roundsOf('sides', 1)) { assert.equal(round.backwards, false); assert.ok(round.group.every((g) => ['triangle', 'square'].includes(g.shape))); }
  for (const round of roundsOf('riddle', 1)) assert.ok(round.clues.every((clue) => ['between', 'even', 'odd', 'countBy', 'tens', 'ones'].includes(clue.type)));
  for (const round of roundsOf('chart', 1)) assert.equal(round.right, 0);
});

test('spicy rounds bring harder thinking, in more than one form each', () => {
  const forms = (kind, name) => new Set(roundsOf(kind, 2).map(name));
  assert.deepEqual([...forms('shapes', (r) => r.ask)].sort(), ['square', 'triangle']);
  assert.deepEqual([...forms('scale', (r) => r.form)].sort(), ['both', 'chain', 'extra']);
  assert.deepEqual([...forms('machine', (r) => (r.backwards ? 'backwards' : r.rule.replace(/\d+$/, 'N')))].sort(), ['backwards', 'double it, then add N', 'double it, then take away N', 'times N']);
  assert.equal(forms('pattern', (r) => r.why.replace(/\d+/g, 'N')).size, 4);
  assert.deepEqual([...forms('missing', (r) => r.sentence.replace(/\d+/g, 'N'))].sort(), ['N × □ = N', 'N − □ = N', '□ − N = N']);
  assert.deepEqual([...forms('equal', (r) => r.sentence.replace(/\d+/g, 'N'))].sort(), ['N + N = N + □', 'N × N = N × □']);
  assert.deepEqual([...forms('area', (r) => r.form)].sort(), ['around', 'cut', 'rows']);
  assert.deepEqual([...forms('sides', (r) => r.backwards)].sort(), [false, true]);
  assert.equal(forms('story', (r) => r.steps.filter((step) => typeof step === 'string').join()).size, 3);
  for (const round of roundsOf('riddle', 2)) assert.ok(round.clues.some((clue) => ['digitsAdd', 'tensMore', 'onesMore', 'same'].includes(clue.type)));
  for (const round of roundsOf('chart', 2)) assert.ok(round.down !== 0 && round.right !== 0);
});

test('the forms of a kind take turns', () => {
  for (const level of [1, 2]) {
    const scales = roundsOf('scale', level, 120).map((r) => r.form);
    for (let i = 1; i < scales.length; i++) assert.notEqual(scales[i], scales[i - 1], `level ${level}: two ${scales[i]} scales in a row`);
  }
});

test('every scale balances, and the answer is what one triangle weighs', () => {
  for (const level of [1, 2]) {
    for (const round of roundsOf('scale', level)) {
      for (const { left, right } of round.scales) {
        const weigh = (pan) => pan.reduce((sum, shape) => sum + round.weights[shape], 0);
        assert.equal(weigh(left), weigh(right));
      }
      assert.equal(round.answer, round.weights.triangle * (round.count || 1));
    }
  }
});

test('a riddle never gives both digits away, and its clues fit only the answer', () => {
  for (const level of [1, 2]) {
    for (const round of roundsOf('riddle', level)) {
      const types = round.clues.map((clue) => clue.type);
      assert.ok(!(types.includes('tens') && types.includes('ones')), JSON.stringify(round.clues));
      assert.ok(round.clues.length <= 3);
    }
  }
});

test('stories use emoji from 2019 or earlier', () => {
  const old = ['🐸', '🦆', '🐢', '🌻', '🐞', '🐚', '🥚', '🐟', '🐛', '🍓', '🦟'];
  for (const level of [1, 2]) for (const round of roundsOf('story', level)) assert.ok(old.includes(round.emoji), round.emoji);
});

test('the right answers win; a miss stays put and hints get stronger', () => {
  let state = start(sample);
  const first = sample.heats[0][0];
  const wrong = first.choices.find((n) => n !== first.answer);
  state = check(state, wrong);
  assert.equal(state.round, 0);
  assert.equal(state.tries, 1);
  assert.equal(hint(first, 1), first.hints[0]);
  assert.equal(hint(first, 2), first.hints[1]);
  for (const round of sample.heats[0]) state = check(state, round.answer);
  assert.equal(state.status, 'won');
  assert.throws(() => check(state, 1));
});

test('verify catches a wrong answer and a number that is too big', () => {
  const broken = structuredClone(sample);
  broken.heats[1][0].choices = [1, 2, 300];
  assert.equal(verify(broken).ok, false);
  assert.equal(verify({ heats: [sample.heats[0].slice(0, 2), sample.heats[1]] }).ok, false);
  assert.equal(verify({ heats: [sample.heats[0]] }).ok, false);
});
