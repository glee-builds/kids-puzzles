// Tests for src/games/word-guess.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFor } from '../src/seed.js';
import { generate, start, check, markGuess, verify, clue, isRealWord, realWords, MAX_GUESSES } from '../src/games/word-guess.js';
import { loadData, assertValid } from './helpers.js';

const level1 = loadData('words/level-1.json');
const words = Object.values(level1.words).flat();

// --- generate ---

test('generate picks a word from the list', () => {
  const puzzle = generate(seedFor('2026-11-08', 'word-guess'), words, 0);
  assert.ok(words.includes(puzzle.answer));
  assert.equal(puzzle.length, 3);
  assert.equal(puzzle.maxGuesses, MAX_GUESSES);
});

test('generate gives the same word for the same day', () => {
  const a = generate(seedFor('2026-11-08', 'word-guess'), words, 5);
  const b = generate(seedFor('2026-11-08', 'word-guess'), words, 5);
  assert.equal(a.answer, b.answer);
});

test('no word repeats until every word in the list has been used', () => {
  const answers = words.map((_, day) => generate(0, words, day).answer);
  assert.equal(new Set(answers).size, words.length);
});

// --- markGuess ---

test('markGuess: all letters right', () => {
  assert.deepEqual(markGuess('cat', 'cat'), ['here', 'here', 'here']);
});

test('markGuess: no letters in the word', () => {
  assert.deepEqual(markGuess('dog', 'cat'), ['none', 'none', 'none']);
});

test('markGuess: right letters in the wrong spots', () => {
  assert.deepEqual(markGuess('tac', 'cat'), ['elsewhere', 'here', 'elsewhere']);
});

test('markGuess: a repeated letter only counts as often as it appears in the answer', () => {
  // "mom" has one o; "pop" guesses o once and p twice. p is not in "mom".
  assert.deepEqual(markGuess('pop', 'mom'), ['none', 'here', 'none']);
  // "mud" has one m; the guess "mom" has two. The first m is right; the last gets nothing.
  assert.deepEqual(markGuess('mom', 'mud'), ['here', 'none', 'none']);
  // "dad" has two d's; the guess "add" finds one in the right spot and one elsewhere.
  assert.deepEqual(markGuess('add', 'dad'), ['elsewhere', 'elsewhere', 'here']);
});

// --- check ---

const catPuzzle = { answer: 'cat', length: 3, maxGuesses: MAX_GUESSES };

test('check: guessing the word wins', () => {
  const state = check(start(catPuzzle), 'cat');
  assert.equal(state.status, 'won');
  assert.equal(state.guesses.length, 1);
});

test('check: a wrong guess keeps playing and records the marks', () => {
  const state = check(start(catPuzzle), 'cap');
  assert.equal(state.status, 'playing');
  assert.deepEqual(state.guesses[0], { word: 'cap', marks: ['here', 'here', 'none'] });
});

test('check: capital letters are accepted', () => {
  assert.equal(check(start(catPuzzle), 'CAT').status, 'won');
});

test('check: a puzzle without a word list takes any letters', () => {
  assert.equal(check(start(catPuzzle), 'zzz').status, 'playing');
  assert.equal(isRealWord(catPuzzle, 'zzz'), true);
});

test('check: after the last try the word is revealed', () => {
  let state = start(catPuzzle);
  for (let i = 0; i < MAX_GUESSES; i++) {
    state = check(state, 'dog');
  }
  assert.equal(state.status, 'revealed');
  assert.equal(state.guesses.length, MAX_GUESSES);
});

test('check: winning on the last try counts as a win', () => {
  let state = start(catPuzzle);
  for (let i = 0; i < MAX_GUESSES - 1; i++) {
    state = check(state, 'dog');
  }
  assert.equal(check(state, 'cat').status, 'won');
});

test('check: does not change the old state', () => {
  const before = start(catPuzzle);
  check(before, 'dog');
  assert.equal(before.guesses.length, 0);
});

test('check: refuses a guess of the wrong length or with non-letters', () => {
  assert.throws(() => check(start(catPuzzle), 'ca'));
  assert.throws(() => check(start(catPuzzle), 'cats'));
  assert.throws(() => check(start(catPuzzle), 'c4t'));
});

test('check: refuses a guess after the puzzle is finished', () => {
  const won = check(start(catPuzzle), 'cat');
  assert.throws(() => check(won, 'dog'));
});

// --- clue ---

const meltPuzzle = { answer: 'melt', length: 4, maxGuesses: MAX_GUESSES };

function guessMany(puzzle, words) {
  return words.reduce((state, word) => check(state, word), start(puzzle));
}

test('clue: no clue before the 5th guess', () => {
  assert.equal(clue(guessMany(meltPuzzle, ['frog', 'dish', 'hunt', 'bask'])), null);
});

test('clue: after 5 wrong guesses, the word appears with exactly one letter missing', () => {
  const state = guessMany(meltPuzzle, ['frog', 'dish', 'hunt', 'bask', 'pond']);
  const hint = clue(state);
  assert.equal(hint.length, 4);
  assert.equal(hint.filter((letter) => letter === null).length, 1);
  hint.forEach((letter, i) => {
    if (letter !== null) assert.equal(letter, 'melt'[i]);
  });
});

test('clue: the missing letter is one not yet found in the right spot', () => {
  // "best" finds e (spot 2) and t (spot 4); m and l are still unknown.
  const state = guessMany(meltPuzzle, ['best', 'frog', 'dish', 'hunt', 'bask']);
  assert.deepEqual(clue(state), [null, 'e', 'l', 't']);
});

test('clue: if every spot was already found, the last letter is hidden', () => {
  // "mesh" finds m and e; "salt" finds l and t. All four spots are known.
  const state = guessMany(meltPuzzle, ['mesh', 'salt', 'frog', 'dish', 'hunt']);
  assert.deepEqual(clue(state), ['m', 'e', 'l', null]);
});

test('clue: no clue once the puzzle is finished', () => {
  const won = guessMany(meltPuzzle, ['frog', 'dish', 'hunt', 'bask', 'melt']);
  assert.equal(clue(won), null);
});

// --- verify ---

test('verify: every word in the level 1 list makes a valid puzzle', () => {
  for (const answer of words) {
    assertValid(verify({ answer, length: answer.length, maxGuesses: MAX_GUESSES }), answer);
  }
});

test('verify: every word in the level 2 list makes a valid puzzle', () => {
  const level2 = loadData('words/level-2.json');
  for (const answer of Object.values(level2.words).flat()) {
    assertValid(verify({ answer, length: answer.length, maxGuesses: MAX_GUESSES }), answer);
  }
});

test('verify: every word in the level 3 list makes a valid puzzle', () => {
  const level3 = loadData('words/level-3.json');
  for (const answer of Object.values(level3.words).flat()) {
    assertValid(verify({ answer, length: answer.length, maxGuesses: MAX_GUESSES }), answer);
  }
});

test('verify: catches broken puzzles', () => {
  assert.equal(verify({ answer: 'ca', length: 2, maxGuesses: 6 }).ok, false);
  assert.equal(verify({ answer: 'turtle', length: 6, maxGuesses: 6 }).ok, false);
  assert.equal(verify({ answer: 'Cat', length: 3, maxGuesses: 6 }).ok, false);
  assert.equal(verify({ answer: 'cat', length: 4, maxGuesses: 6 }).ok, false);
  assert.equal(verify({ answer: 'cat', length: 3, maxGuesses: 99 }).ok, false);
});

// --- the clue sentence ---

test('a puzzle carries the sentence for its word, if there is one', () => {
  const answer = generate(0, words, 3).answer;
  const sentences = [{ word: answer, sentence: 'The ___ sat on a log.' }, { word: 'zzz', sentence: 'No.' }];
  assert.equal(generate(0, words, 3, sentences).sentence, 'The ___ sat on a log.');
  assert.equal(generate(0, words, 3).sentence, null);
  assert.equal(generate(0, words, 3, [{ word: 'zzz', sentence: 'No.' }]).sentence, null);
});

// --- real words only ---

const guessList = loadData('words/guesses.json');
const level3 = Object.values(loadData('words/level-3.json').words).flat();
const today = generate(0, level3, 0, [], guessList);

test('a made-up word is not a guess; a real one is', () => {
  for (const word of ['zzzzz', 'qwert', 'aaaaa', 'xkcdq']) {
    assert.equal(isRealWord(today, word), false, word);
  }
  for (const word of ['frogs', 'happy', 'zebra', 'pizza', 'baked', 'cries', 'boxes', 'cards', 'TACOS']) {
    assert.equal(isRealWord(today, word), true, word);
  }
});

test('every answer counts as a real word on its own day', () => {
  for (let day = 0; day < level3.length; day++) {
    const puzzle = generate(0, level3, day, [], guessList);
    assert.ok(isRealWord(puzzle, puzzle.answer), puzzle.answer);
  }
});

test('the answer counts even if it were missing from the guess list', () => {
  assert.ok(realWords({ words: { a: ['apple'] } }, 'zesty').has('zesty'));
});

test('the misspellings Spell It teaches as mistakes are not real words here', () => {
  const misspellings = loadData('spelling.json').words.flatMap((entry) => entry.misspellings);
  // Two more from Fix the Sentence and Spell It's endings.
  for (const word of [...misspellings, 'dishs', 'babys']) {
    if (word.length === 5) assert.equal(isRealWord(today, word), false, `"${word}" is taught as a mistake`);
  }
});
