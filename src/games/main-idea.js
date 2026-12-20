// main-idea.js: Main Idea Hunt. Read a short true paragraph, say what it is
// mostly about, then find the sentence that tells one detail.
//
// Each day has 2 paragraphs from data/main-idea.json, and 2 rounds for each:
//   main    pick what the paragraph is mostly about from 3 choices
//   detail  tap the sentence that tells one thing ("Which sentence tells
//           what a camel's hump stores?")
//
//   level 1: the wrong main ideas are one small detail, and something the
//            paragraph never talks about
//   level 2: the wrong main ideas are one small detail, and something too
//            big (the paragraph is only part of it)
//   level 3: pick the best title instead: the wrong titles name a detail,
//            or something else
//
// Fresh paragraphs: Main Idea Hunt comes up in Today's 5 once every few days
// (once for each Reading puzzle, `window`). The paragraphs change once per
// window, so the day it comes up always has new ones, and none repeats for
// passages.length / 2 windows (about 3 months with 32 paragraphs and 6
// Reading puzzles). Opened from All puzzles on another day of the same
// window, it shows the same paragraphs again.

import { createRandom, forLevel, dealForDay } from '../seed.js';
import { nextRound } from '../rounds.js';
import { make, button, wiggle, roundFrame, markRight } from '../ui.js';

export const PASSAGES_PER_DAY = 2;
export const SENTENCES = 4;

/** Which wrong choices each level uses: [level 1, level 2, level 3]. */
export const LEVELS = ['notIt', 'tooBig', 'title'];

/** Which set of paragraphs `dayNumber` gets: the same for every day of a window. */
export const turnFor = (dayNumber, window = 1) => Math.floor(dayNumber / Math.max(1, window));

/** Problems with one paragraph of the data. An empty list means it's fine. */
export function passageProblems(passage) {
  const { id, sentences, main, tooSmall, notIt, tooBig, titles, ask, answer } = passage;
  const problems = [];
  if (![id, main, tooSmall, notIt, tooBig, ask].every((text) => typeof text === 'string' && text)) return ['a field is missing'];
  if (!Array.isArray(sentences) || sentences.length !== SENTENCES || !sentences.every((s) => /^[A-Z].*[.!?]$/.test(s))) {
    problems.push(`needs ${SENTENCES} sentences, each starting with a capital and ending with a mark`);
  }
  if (new Set([main, tooSmall, notIt, tooBig]).size !== 4) problems.push('the main idea and the three wrong ones must all be different');
  if (!Array.isArray(titles) || titles.length !== 3 || new Set(titles).size !== 3) problems.push('needs 3 different titles, the right one first');
  if (!Number.isInteger(answer) || answer < 1 || answer >= SENTENCES) problems.push('the detail must be one of sentences 2 to 4, not the first');
  return problems;
}

/** The 3 choices of a main round at `level`, the right one first. */
export function mainChoices(passage, level = 1) {
  const kind = forLevel(LEVELS, level);
  if (kind === 'title') return passage.titles;
  return [passage.main, passage.tooSmall, passage[kind]];
}

/**
 * Make today's 4 rounds from a seed, the paragraphs, the day number, the
 * window (how many Reading puzzles take turns), and a level (1 to 3).
 */
export function generate(seed, passages, dayNumber, window = 1, level = 1) {
  const random = createRandom(seed);
  const picked = dealForDay(passages, PASSAGES_PER_DAY, turnFor(dayNumber, window), 'main-idea');
  const rounds = picked.flatMap((passage) => {
    const choices = mainChoices(passage, level);
    return [
      { kind: 'main', passage, answer: choices[0], choices: random.shuffle(choices) },
      { kind: 'detail', passage, answer: passage.answer },
    ];
  });
  return { level, rounds };
}

/** The starting state: round 0. */
export function start(puzzle) {
  return { puzzle, round: 0, tries: 0, shown: [], status: 'playing', last: null };
}

/**
 * Answer the current round: a choice (main), or a sentence number (detail).
 * A main round has 3 choices, so the third try is always right; a detail
 * round shows the sentence after the third miss.
 */
export function check(state, answer) {
  if (state.status !== 'playing') throw new Error('Every paragraph is done.');
  const round = state.puzzle.rounds[state.round];
  return nextRound(state, answer === round.answer, { canShow: round.kind === 'detail' });
}

/** A hint after a wrong main idea or title. */
export function hint(round, picked) {
  const { passage } = round;
  if (picked === passage.tooSmall || picked === passage.titles[1]) return "That's in the paragraph, but it's only one part. What are all the sentences about?";
  if (picked === passage.tooBig) return "That's too big. This paragraph tells about something smaller.";
  return "The paragraph doesn't talk about that. Read it again.";
}

/** Confirm a puzzle is valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [];
  const { rounds, level = 1 } = puzzle;
  if (!Array.isArray(rounds) || rounds.length !== PASSAGES_PER_DAY * 2) return { ok: false, problems: [`there must be ${PASSAGES_PER_DAY * 2} rounds`] };
  if (new Set(rounds.map((round) => round.passage?.id)).size !== PASSAGES_PER_DAY) problems.push('a paragraph comes up twice');
  rounds.forEach((round, i) => {
    const where = `round ${i + 1}`;
    const found = passageProblems(round.passage || {});
    problems.push(...found.map((problem) => `${where}: ${problem}`));
    if (found.length) return;
    if (round.kind !== (i % 2 ? 'detail' : 'main')) problems.push(`${where} is the wrong kind`);
    if (round.kind === 'main') {
      const choices = mainChoices(round.passage, level);
      if (round.answer !== choices[0] || round.choices?.length !== 3 || !choices.every((c) => round.choices.includes(c))) problems.push(`${where}: the choices must be the level ${level} choices`);
    } else if (round.answer !== round.passage.answer) problems.push(`${where}: the answer must be the paragraph's detail sentence`);
  });
  return { ok: problems.length === 0, problems };
}

// ---------- The screen ----------

/**
 * Draw the game inside `container`. Calls onDone({ status, misses, helped })
 * once when finished: misses is the wrong picks; helped is how many detail
 * sentences had to be shown.
 */
export function render(container, puzzle, onDone, session = {}) {
  let state = start(puzzle);
  let misses = 0;
  // Pick up where a half-done puzzle left off (see "Half-done puzzles" in src/app.js).
  if (session.saved) {
    state = { ...state, round: session.saved.round, shown: session.saved.shown || [] };
    misses = session.saved.misses;
  }
  const keep = () => session.save?.({ round: state.round, misses, shown: state.shown });
  const done = () => onDone({ status: state.status, misses, helped: state.shown.length });
  container.replaceChildren();
  container.classList.add('mi');

  const frame = roundFrame(container, {
    count: puzzle.rounds.length,
    prefix: 'mi',
    draw(i) {
      const round = puzzle.rounds[i];
      const { passage } = round;
      const paragraph = make('div', 'mi-passage');

      if (round.kind === 'main') {
        question.textContent = puzzle.level >= 3 ? 'Which is the best title?' : 'What is this mostly about?';
        paragraph.textContent = passage.sentences.join(' ');
        const row = make('div', 'mi-choices');
        for (const value of round.choices) {
          const choice = row.appendChild(button('lw-button mi-choice', value, () => {
            if (state.round !== i) return;
            state = check(state, value);
            if (!state.last.correct) {
              misses += 1;
              message.textContent = `Not quite. ${hint(round, value)}`;
              wiggle(choice);
              return;
            }
            markRight(choice);
            keep();
            frame.finish(`✓ Yes! Every sentence tells about that.`, state.round, done);
          }));
        }
        stage.append(paragraph, row);
        return;
      }

      // Detail: each sentence is a button to tap.
      question.textContent = `Which sentence tells ${passage.ask}?`;
      paragraph.classList.add('mi-sentences');
      const lines = passage.sentences.map((text, n) => paragraph.appendChild(button('mi-sentence', text, () => {
        if (state.round !== i) return;
        state = check(state, n);
        if (!state.last.correct && !state.last.shown) {
          misses += 1;
          message.textContent = `Not that one. Look for the sentence that tells ${passage.ask}.`;
          wiggle(lines[n]);
          return;
        }
        if (!state.last.correct) misses += 1;
        markRight(lines[passage.answer]);
        lines[passage.answer].classList.add(state.last.shown ? 'mi-shown' : 'mi-found');
        keep();
        frame.finish(state.last.shown ? `Here it is: this sentence tells ${passage.ask}.` : `✓ You found it!`, state.round, done);
      })));
      stage.append(paragraph);
    },
  });
  const { question, stage, message } = frame;
  frame.begin(state.round);
}
