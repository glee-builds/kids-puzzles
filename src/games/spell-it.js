// spell-it.js: spell 2nd and 3rd grade words, one step harder each round.
//
// Each day has 3 words from data/spelling.json (dealt from a shuffled deck,
// so none repeats until the whole list is used), one per round:
//   1. Pick it: which spelling is right? (whale, whail, or wale)
//   2. Sound it: which letters make the sound? (tr _ _ n: ai, ay, or a_e)
//   3. Spell it: type the whole word on the letter keyboard. Letters in the
//      right place turn green; after 3 tries the word is shown.
// From level 2, one of the day's words has an ending (hopping, smiled,
// cried): at level 2 it is the middle round ("hop + ?": ping, ing, or eing),
// and at level 3 it is the word to spell in full.
// Level 4 adds a 3rd grade word each day (entries with grade3: true: silent
// letters, soft c and g, -tch and -dge, prefixes and suffixes, two-part
// words, -le endings, compound words). It is the word to spell in full,
// and the word with an ending goes back to the middle round.
// Every round has a sentence with a blank, and "Hear it" says the word
// with the phone's own built-in voice (no internet needed; see src/voice.js).

import { nextRound } from '../rounds.js';
import { createRandom, dealForDay } from '../seed.js';
import { make, button, liveMessage, wiggle, letterKeyboard, roundFrame, markRight } from '../ui.js';
import { say, canSpeak } from '../voice.js';

export const WORDS_PER_DAY = 3;
export const MAX_TRIES = 3; // tries to spell the whole word before it's shown

/** The words for a day number (days since a fixed start date). */
export const wordsForDay = (words, dayNumber) =>
  dealForDay(words.filter((entry) => !entry.ending && !entry.grade3), WORDS_PER_DAY, dayNumber, 'spell-it');

/** The 3rd grade word for a day number (used at level 4). */
export const grade3ForDay = (words, dayNumber) =>
  dealForDay(words.filter((entry) => entry.grade3), 1, dayNumber, 'spell-it-grade3')[0];

/** The word with an ending for a day number (used from level 2). */
const endingForDay = (words, dayNumber) =>
  dealForDay(words.filter((entry) => entry.ending), 1, dayNumber, 'spell-it-endings')[0];

/** True if an entry has a sound step (some patterns have no good choices). */
export const hasSound = (entry) => Array.isArray(entry.options);

/** Fill a blanked word ("tr__n") with letters ("ai"), in order. */
export function fill(blanked, letters) {
  let i = 0;
  return blanked.replace(/_/g, () => letters[i++] ?? '_');
}

/** Problems with one entry of the list. An empty list means it's fine. */
export function entryProblems(entry) {
  const problems = [];
  const { word, sentence, misspellings, blanked, answer, options, correct } = entry;
  if (!/^[a-z]+$/.test(word || '')) problems.push('word must be lowercase letters');
  if ((sentence.match(/___/g) || []).length !== 1) problems.push('sentence needs exactly one ___');
  if (!/^[A-Z].*[.!?]$/.test(sentence.replace('___', 'x'))) problems.push('sentence needs a capital and an end mark');
  if (!Array.isArray(misspellings) || misspellings.length !== 2 || new Set([word, ...misspellings]).size !== 3) {
    problems.push('needs 2 different misspellings');
  }
  if (hasSound(entry)) {
    if ((blanked.match(/_/g) || []).length !== answer.length) problems.push('blanks and answer letters differ');
    if (fill(blanked, answer) !== word) problems.push(`${blanked} + ${answer} doesn't spell ${word}`);
    if (options.length < 2 || options.length > 3 || new Set(options).size !== options.length) problems.push('needs 2 or 3 different sound choices');
    if (!options.includes(correct) || correct.replace(/_/g, '') !== answer) problems.push('the correct sound choice is wrong');
  }
  return problems.map((p) => `${word}: ${p}`);
}

/**
 * Make today's 3 rounds. A word with a sound step goes in the middle round;
 * if none of today's words has one, that round is a second "spell it".
 * `review` is a list of words to bring back (see recordReview in
 * src/progress.js).
 */
export function generate(seed, words, dayNumber, review = [], level = 1) {
  const random = createRandom(seed);
  let today = wordsForDay(words, dayNumber);
  // From level 2, a word with an ending takes the middle word's place.
  const ending = level >= 2 ? endingForDay(words, dayNumber) : null;
  if (ending) today = [today[0], ending, today[2]];
  // Level 4: the 3rd grade word is the one to spell, after the ending's round.
  const grade3 = level >= 4 ? grade3ForDay(words, dayNumber) : null;
  if (grade3) today = [today[0], ending, grade3];
  // Words missed a few days ago (`review`) come back in place of today's
  // last words, up to 2 of them (at level 4, only the first word's place).
  const back = review.map((word) => words.find((entry) => entry.word === word))
    .filter((entry) => entry && !today.includes(entry)).slice(0, grade3 ? 1 : 2);
  today = grade3 ? [back[0] || today[0], ending, grade3] : [...today.slice(0, today.length - back.length), ...back];
  if (grade3) {
    return {
      rounds: [
        { kind: 'pick', word: today[0].word, sentence: today[0].sentence, why: today[0].why, choices: random.shuffle([today[0].word, ...today[0].misspellings]) },
        { kind: 'sound', word: ending.word, sentence: ending.sentence, why: ending.why, blanked: ending.blanked, shape: ending.shape, options: random.shuffle(ending.options), correct: ending.correct },
        { kind: 'spell', word: grade3.word, sentence: grade3.sentence, why: grade3.why },
      ],
    };
  }
  // The middle round is about a sound (or an ending). At level 2 that's
  // the word with an ending; at level 3 that word is spelled in full.
  const spellEnding = level >= 3 && ending && today.includes(ending);
  const soundWord = (level === 2 && today.includes(ending) ? ending : null)
    || today.find((w) => hasSound(w) && !(spellEnding && w === ending));
  const others = today.filter((w) => w !== soundWord);
  if (spellEnding) others.sort((a, b) => (a === ending) - (b === ending)); // the ending word last: it's the one to spell
  const plan = soundWord
    ? [['pick', others[0]], ['sound', soundWord], ['spell', others[1]]]
    : [['pick', today[0]], ['spell', today[1]], ['spell', today[2]]];
  return {
    rounds: plan.map(([kind, entry]) => ({
      kind,
      word: entry.word,
      sentence: entry.sentence,
      why: entry.why,
      ...(kind === 'pick' && { choices: random.shuffle([entry.word, ...entry.misspellings]) }),
      ...(kind === 'sound' && { blanked: entry.blanked, shape: entry.shape, options: random.shuffle(entry.options), correct: entry.correct }),
    })),
  };
}

/** The starting state: round 0, no tries yet. */
export function start(puzzle) {
  return { puzzle, round: 0, tries: 0, shown: [], status: 'playing', last: null };
}

/**
 * Answer the current round: a spelling (pick), a sound choice (sound), or
 * the typed word (spell). A miss stays on the round, except that the third
 * miss in a spell round shows the word and moves on.
 * state.last: { round, correct, shown, marks } (marks: per letter, true if
 * that letter is in the right place; spell rounds only).
 */
export function check(state, answer) {
  if (state.status !== 'playing') throw new Error('All the rounds are done.');
  const round = state.puzzle.rounds[state.round];
  const right = round.kind === 'sound' ? round.correct : round.word;
  const correct = answer === right;
  const marks = round.kind === 'spell' ? [...round.word].map((ch, i) => answer[i] === ch) : null;
  return nextRound(state, correct, { canShow: round.kind === 'spell', maxTries: MAX_TRIES, extra: { marks } });
}

/** Confirm a puzzle is valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [];
  const { rounds } = puzzle;
  if (!Array.isArray(rounds) || rounds.length !== WORDS_PER_DAY) return { ok: false, problems: ['needs 3 rounds'] };
  if (rounds[0].kind !== 'pick') problems.push('the first round should be pick');
  if (new Set(rounds.map((r) => r.word)).size !== rounds.length) problems.push('a word repeats');
  for (const round of rounds) {
    if (round.kind === 'pick' && (round.choices.length !== 3 || !round.choices.includes(round.word))) problems.push(`${round.word}: pick needs the word and 2 others`);
    if (round.kind === 'sound' && fill(round.blanked, round.correct.replace(/_/g, '')) !== round.word) problems.push(`${round.word}: sound step doesn't spell the word`);
  }
  return { ok: problems.length === 0, problems };
}

// ---------- The screen ----------

// How fast "Hear it" reads: 1 is normal speed. The word is said slowly on
// its own, then the sentence a little faster, then the word again.
const WORD_RATE = 0.6;
const SENTENCE_RATE = 0.75;

/** A sentence with its blank shown as a line (or filled with `word`). */
function sentenceLine(sentence, word) {
  const [before, after] = sentence.split('___');
  const node = make('p', 'sp-sentence');
  const blank = make('span', word ? 'sp-filled' : 'sp-blank', word || ' ');
  node.append(before, blank, after);
  return node;
}

/**
 * Draw the game inside `container`. Calls onDone({ status, misses, helped })
 * once when finished: misses is how many wrong answers were given, and
 * helped is how many words were shown after 3 tries.
 */
export function render(container, puzzle, onDone, session = {}) {
  let state = start(puzzle);
  let misses = 0; // wrong answers in the whole puzzle (state.tries starts over each round)
  const missed = new Set(); // the words that had a wrong answer, so they come back another day
  // Pick up where a half-done puzzle left off (see "Half-done puzzles" in src/app.js).
  if (session.saved) {
    state = { ...state, round: session.saved.round, shown: session.saved.shown || [] };
    misses = session.saved.misses;
    for (const item of session.saved.missed || []) missed.add(item);
  }
  const keep = () => session.save?.({ round: state.round, misses, missed: [...missed], shown: state.shown });
  container.replaceChildren();
  container.classList.add('sp');

  const frame = roundFrame(container, {
    count: puzzle.rounds.length,
    prefix: 'sp',
    draw(i) {
      const round = puzzle.rounds[i];
      ({ pick: drawPick, sound: drawSound, spell: drawSpell })[round.kind](round);
    },
  });
  const { question, stage, message } = frame;

  function hearButton(round) {
    if (!canSpeak()) return make('span');
    // The word, the sentence with the word in it, then the word again, like
    // a spelling test.
    const full = round.sentence.replace('___', round.word);
    return button('lw-button sp-hear', '🔊 Hear it', () => say([
      { text: round.word, rate: WORD_RATE },
      { text: full, rate: SENTENCE_RATE },
      { text: round.word, rate: WORD_RATE },
    ]));
  }

  const finishRound = (text) => {
    keep();
    frame.finish(text, state.round, () => onDone({
      status: state.status, misses, helped: state.shown.length,
      practiced: puzzle.rounds.map((round) => round.word), missed: [...missed],
    }));
  };

  /** Choice buttons; `label` turns a choice into its text. */
  function choiceRow(round, values, label, onRight, wrongHint) {
    const row = make('div', 'sp-choices');
    for (const value of values) {
      const choice = button('lw-button sp-choice', label(value), () => {
        if (state.round !== puzzle.rounds.indexOf(round)) return;
        state = check(state, value);
        if (!state.last.correct) {
          misses += 1;
          missed.add(round.word);
          message.textContent = `Not quite. ${wrongHint(value)}`;
          wiggle(choice);
          return;
        }
        markRight(choice);
        onRight();
      });
      row.append(choice);
    }
    return row;
  }

  // 1. Which spelling is right?
  function drawPick(round) {
    question.textContent = 'Which spelling is right?';
    const sentence = sentenceLine(round.sentence);
    stage.append(sentence, hearButton(round), choiceRow(round, round.choices, (w) => w, () => {
      sentence.replaceWith(sentenceLine(round.sentence, round.word));
      finishRound(`✓ ${round.word}! ${round.why}`);
    }, () => 'Say it slowly. Which one looks right?'));
  }

  // 2. Which letters make the sound?
  function drawSound(round) {
    question.textContent = round.shape ? 'Which ending is right?' : 'Which letters make the missing sound?';
    const shape = make('p', 'sp-shape', round.shape || round.blanked.replace(/_/g, ' _ ').replace(/ {2}/g, ' ').trim());
    const sentence = sentenceLine(round.sentence);
    const label = (option) => option.replace('_', '…'); // a_e shows as a…e
    stage.append(sentence, shape, hearButton(round), choiceRow(round, round.options, label, () => {
      shape.textContent = round.word;
      shape.classList.add('sp-shape-done');
      sentence.replaceWith(sentenceLine(round.sentence, round.word));
      finishRound(`✓ ${round.why}`);
    }, (option) => (round.shape
      ? `Try it: ${round.blanked.replace(/_+/, option)}. Does that look right?`
      : `${label(option)} makes that sound in other words, but not in this one.`)));
  }

  // 3. Spell the whole word.
  function drawSpell(round) {
    question.textContent = 'Spell the word.';
    let typed = '';
    const sentence = sentenceLine(round.sentence);
    const boxes = make('div', 'sp-boxes');
    boxes.style.setProperty('--letters', round.word.length); // longer words get narrower boxes
    const cells = [...round.word].map(() => boxes.appendChild(make('span', 'sp-box')));
    const drawBoxes = (marks) => cells.forEach((cell, i) => {
      cell.textContent = typed[i] || '';
      cell.classList.toggle('sp-box-right', Boolean(marks?.[i]));
    });

    const type = (letter) => {
      if (typed.length >= round.word.length) return;
      typed += letter;
      message.textContent = '';
      drawBoxes();
    };
    const erase = () => { typed = typed.slice(0, -1); drawBoxes(); };
    const submit = () => {
      if (state.round !== puzzle.rounds.indexOf(round)) return;
      if (typed.length < round.word.length) {
        message.textContent = `Type ${round.word.length} letters, then press Go.`;
        return;
      }
      state = check(state, typed);
      const { correct, shown, marks } = state.last;
      if (!correct) {
        misses += 1;
        missed.add(round.word);
      }
      if (correct || shown) {
        typed = round.word;
        drawBoxes(round.word.split('').map(() => correct));
        keyboard.remove();
        stopKeys();
        sentence.replaceWith(sentenceLine(round.sentence, round.word));
        finishRound(correct ? `✓ You spelled ${round.word}!` : `The word is ${round.word}. ${round.why}`);
        return;
      }
      // Keep the right letters at the start, clear the rest to try again.
      let keep = 0;
      while (keep < marks.length && marks[keep]) keep++;
      typed = typed.slice(0, keep);
      drawBoxes(marks.map((_, i) => i < keep));
      wiggle(boxes);
      message.textContent = keep > 0
        ? 'The green letters are right. Type the rest again!'
        : `Not quite. Listen again, and say it slowly. ${state.tries === MAX_TRIES - 1 ? round.why : ''}`.trim();
    };
    const { node: keyboard, stop: stopKeys } = letterKeyboard(container, { onLetter: type, onErase: erase, onGo: submit }, 'sp-keyboard');
    stage.append(sentence, hearButton(round), boxes, keyboard);
  }

  frame.begin(state.round);
}
