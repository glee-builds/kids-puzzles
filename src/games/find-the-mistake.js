// find-the-mistake.js: the frog solved some sums step by step and made one
// mistake in each. Find the wrong step, then fix it.
//
// Each problem is a short list of steps, like "30 + 20 = 50". A step's left
// or right number can be an earlier step's answer. The code picks the
// numbers, works out every step, then plants exactly one mistake: one step's
// answer is off by 1 (or by 10 when it adds or takes away whole tens).
// Steps after it use the wrong number, the way a real mistake carries
// forward, so only that one step is wrong.
//
//   level 1: sums up to 100 (make a ten, hop tens, tens and ones)
//   level 2: 3-digit sums up to 1,000: hop by hundreds, tens, and ones;
//            add by place (hundreds, then the rest); take away a round number and add back. A
//            mistake can be a lost regrouped ten (5 + 8 is 13, so the
//            next step gains a ten), off by 10 instead of 1.

import { createRandom } from '../seed.js';
import { make, button, liveMessage, numberPad } from '../ui.js';

export const PROBLEMS = 4;
export const MAX_TRIES = 3; // after this many misses the fix fills itself in
export const MAX_NUMBER = 100;
export const MAX_BIG = 999; // level 2

const tens = (n) => Math.floor(n / 10) * 10;
const ones = (n) => n % 10;
const ref = (step) => ({ step });

// The kinds of problem, easiest first. Each returns
// { question: [left, op, right], steps: [[left, op, right], ...] }.
export const KINDS = {
  // 8 + 7: 8 + 2 = 10, 7 − 2 = 5, 10 + 5 = 15
  makeTen(random) {
    const x = random.int(6, 9);
    const y = random.int(11 - x, 9);
    const k = 10 - x;
    return { question: [x, '+', y], steps: [[x, '+', k], [y, '−', k], [ref(0), '+', ref(1)]] };
  },

  // 46 + 30: 46 + 10 = 56, 56 + 10 = 66, 66 + 10 = 76
  hopTens(random) {
    const hops = random.int(2, 3);
    const a = random.int(11, 99 - hops * 10);
    const steps = [[a, '+', 10]];
    for (let i = 1; i < hops; i++) steps.push([ref(i - 1), '+', 10]);
    return { question: [a, '+', hops * 10], steps };
  },

  // 34 + 28: 30 + 20 = 50, 4 + 8 = 12, 50 + 12 = 62
  addTensOnes(random) {
    for (;;) {
      const a = random.int(12, 79);
      const b = random.int(12, 79);
      if (a + b > 99 || ones(a) === 0 || ones(b) === 0) continue;
      return {
        question: [a, '+', b],
        steps: [[tens(a), '+', tens(b)], [ones(a), '+', ones(b)], [ref(0), '+', ref(1)]],
      };
    }
  },

  // 75 − 32: 70 − 30 = 40, 5 − 2 = 3, 40 + 3 = 43
  subtractTensOnes(random) {
    for (;;) {
      const a = random.int(31, 99);
      const b = random.int(11, a - 10);
      if (ones(a) === 0 || ones(b) === 0 || ones(b) > ones(a)) continue;
      return {
        question: [a, '−', b],
        steps: [[tens(a), '−', tens(b)], [ones(a), '−', ones(b)], [ref(0), '+', ref(1)]],
      };
    }
  },
};

const hundreds = (n) => Math.floor(n / 100) * 100;
const tensPlace = (n) => tens(n % 100);

// Level 2: 3-digit problems.
export const BIG_KINDS = {
  // 456 + 237: 456 + 200 = 656, 656 + 30 = 686, 686 + 7 = 693
  hopAdd(random) {
    for (;;) {
      const a = random.int(101, 699);
      const b = random.int(111, 299);
      if (a + b > MAX_BIG || tensPlace(b) === 0 || ones(b) === 0) continue;
      return { question: [a, '+', b], steps: [[a, '+', hundreds(b)], [ref(0), '+', tensPlace(b)], [ref(1), '+', ones(b)]] };
    }
  },

  // 345 + 278: 300 + 200 = 500, 45 + 78 = 123, 500 + 123 = 623
  placeAdd(random) {
    for (;;) {
      const a = random.int(111, 599);
      const b = random.int(111, 399);
      // The ones make a new ten: that is where regrouping is learned.
      if (a + b > MAX_BIG || ones(a) + ones(b) < 10 || tensPlace(a) === 0 || tensPlace(b) === 0) continue;
      return {
        question: [a, '+', b],
        steps: [[hundreds(a), '+', hundreds(b)], [a % 100, '+', b % 100], [ref(0), '+', ref(1)]],
      };
    }
  },

  // 645 − 238: 645 − 200 = 445, 445 − 30 = 415, 415 − 8 = 407
  hopSubtract(random) {
    for (;;) {
      const a = random.int(400, 999);
      const b = random.int(111, a - 100);
      if (tensPlace(b) === 0 || ones(b) === 0 || ones(b) <= ones(a)) continue; // taking the ones crosses a ten
      return { question: [a, '−', b], steps: [[a, '−', hundreds(b)], [ref(0), '−', tensPlace(b)], [ref(1), '−', ones(b)]] };
    }
  },

  // 523 − 198: 523 − 200 = 323, 323 + 2 = 325 (take away too much, then give it back)
  roundSubtract(random) {
    for (;;) {
      const a = random.int(300, 999);
      const round = random.int(2, Math.floor(a / 100) - 1) * 100;
      const b = round - random.int(1, 4);
      return { question: [a, '−', b], steps: [[a, '−', round], [ref(0), '+', round - b]] };
    }
  },
};

export const ORDER = ['makeTen', 'hopTens', 'addTensOnes', 'subtractTensOnes'];
export const BIG_ORDER = ['hopAdd', 'placeAdd', 'hopSubtract', 'roundSubtract'];
const isBig = (kind) => kind in BIG_KINDS;
const maxFor = (problem) => (isBig(problem.kind) ? MAX_BIG : MAX_NUMBER);

/**
 * How far off a planted mistake is: 100 when a step adds or takes away whole
 * hundreds, 10 for whole tens, and 1 for anything else, either way. In a
 * 3-digit problem, a regrouping step is off by a ten the way kids really
 * slip: when the ones make a new ten (5 + 8, or 610 + 13), that ten is lost
 * (10 too few); when taking the ones crosses a ten (434 − 5), the smaller
 * ones are taken from the bigger (439, 10 too many).
 * Returns the sizes to try, first choice first.
 */
function mistakeSizes({ left, op, right }, big, random) {
  if (big && op === '+' && ones(left) + ones(right) >= 10) return [-10];
  if (big && op === '−' && ones(right) > ones(left)) return [10];
  const size = left % 100 === 0 && right % 100 === 0 ? 100 : left % 10 === 0 && right % 10 === 0 ? 10 : 1;
  const first = random.pick([size, -size]); // (one pick, as before levels, so level 1 days stay the same)
  return [first, -first];
}

const apply = (left, op, right) => (op === '+' ? left + right : left - right);

/**
 * Work out every line of a problem as it is shown on screen. Until the
 * mistake is fixed, its step is off by `delta`, and later steps use the
 * wrong number. Each line: { left, op, right, result (as shown), answer (what it should be) }.
 */
export function lines(problem, fixed = false) {
  const shown = [];
  return problem.steps.map(([l, op, r], i) => {
    const value = (x) => (typeof x === 'number' ? x : shown[x.step]);
    const left = value(l);
    const right = value(r);
    const answer = apply(left, op, right);
    const result = i === problem.mistake && !fixed ? answer + problem.delta : answer;
    shown.push(result);
    return { left, op, right, result, answer };
  });
}

/** The right answer to the question, worked out directly. */
export function questionAnswer(problem) {
  const [a, op, b] = problem.question;
  return apply(a, op, b);
}

/** Make today's problems from a seed and a level (1 or 2). */
export function generate(seed, level = 1) {
  const random = createRandom(seed);
  const big = level >= 2;
  const problems = (big ? BIG_ORDER : ORDER).map((kind) => {
    for (;;) {
      const { question, steps } = (big ? BIG_KINDS : KINDS)[kind](random);
      const problem = { kind, question, steps, mistake: random.int(0, steps.length - 1), delta: 0 };
      for (const delta of mistakeSizes(lines(problem, true)[problem.mistake], big, random)) {
        problem.delta = delta;
        if (verifyProblem(problem).length === 0) return problem;
      }
    }
  });
  return { level: big ? 2 : 1, problems };
}

function verifyProblem(problem) {
  const problems = [];
  const shown = lines(problem);
  const fixed = lines(problem, true);
  const wrong = shown.filter((line) => line.result !== line.answer);
  if (wrong.length !== 1) problems.push(`${wrong.length} wrong steps, not 1`);
  if (shown[problem.mistake].result === shown[problem.mistake].answer) {
    problems.push('the planted mistake is not wrong');
  }
  if (fixed[fixed.length - 1].result !== questionAnswer(problem)) {
    problems.push('the fixed steps do not reach the right answer');
  }
  for (const line of [...shown, ...fixed]) {
    for (const n of [line.left, line.right, line.result]) {
      if (!Number.isInteger(n) || n < 0 || n > maxFor(problem)) problems.push(`number ${n} is out of range`);
    }
  }
  return problems;
}

/** Confirm a day's problems are valid. Returns { ok, problems }. */
export function verify(puzzle) {
  if (!Array.isArray(puzzle.problems) || puzzle.problems.length !== PROBLEMS) {
    return { ok: false, problems: [`there must be ${PROBLEMS} problems`] };
  }
  const problems = puzzle.problems.flatMap((p, i) => verifyProblem(p).map((text) => `problem ${i + 1}: ${text}`));
  return { ok: problems.length === 0, problems };
}

// ---------- Playing: find the wrong step, fix it, then move to the next problem. ----------

/** The starting state. */
export function start(puzzle) {
  return { puzzle, index: 0, phase: 'find', checked: [], findMisses: 0, fixMisses: 0, revealed: false, status: 'playing', last: null };
}

export const current = (state) => state.puzzle.problems[state.index];

/**
 * A move is { pick: stepIndex } while finding, or { fix: number } while
 * fixing. Returns the new state; state.last says what happened.
 */
export function check(state, move) {
  if (state.status !== 'playing') throw new Error('These problems are already finished.');
  const problem = current(state);

  if ('pick' in move) {
    if (state.phase !== 'find') throw new Error('The mistake is already found.');
    const step = move.pick;
    if (step === problem.mistake) {
      return { ...state, phase: 'fix', last: { pick: step, correct: true } };
    }
    return {
      ...state,
      checked: state.checked.includes(step) ? state.checked : [...state.checked, step],
      findMisses: state.findMisses + 1,
      last: { pick: step, correct: false },
    };
  }

  if (state.phase !== 'fix') throw new Error('Find the mistake first.');
  const answer = lines(problem, true)[problem.mistake].answer;
  if (Number(move.fix) === answer) {
    return { ...state, phase: 'fixed', last: { fix: answer, correct: true } };
  }
  const fixMisses = state.fixMisses + 1;
  const revealed = fixMisses >= MAX_TRIES;
  return {
    ...state,
    phase: revealed ? 'fixed' : 'fix',
    fixMisses,
    revealed,
    last: { fix: Number(move.fix), correct: false, revealed },
  };
}

/** Move on after a fix. The last problem finishes the game. */
export function next(state) {
  if (state.phase !== 'fixed') throw new Error('Fix this problem first.');
  const index = state.index + 1;
  if (index >= state.puzzle.problems.length) return { ...state, status: 'won' };
  return { ...start(state.puzzle), index };
}

/** A hint, stronger after each miss. */
export function hint(state) {
  const problem = current(state);
  if (state.phase === 'find') {
    return state.findMisses === 0
      ? 'Work out each step yourself. Which one doesn\'t match?'
      : 'That step is right ✓. Check the others.';
  }
  const { left, op, right } = lines(problem, true)[problem.mistake];
  if (state.fixMisses === 0) return `What is ${left} ${op} ${right}?`;
  if (left % 100 === 0 && right % 100 === 0) {
    return `Think in hundreds: ${left / 100} hundreds ${op} ${right / 100} hundreds.`;
  }
  if (left % 10 === 0 && right % 10 === 0) {
    return `Think in tens: ${left / 10} tens ${op} ${right / 10} tens.`;
  }
  if (op === '+' && left >= 100 && ones(left) + ones(right) >= 10) {
    return `The ones make a new ten: ${ones(left)} + ${ones(right)} = ${ones(left) + ones(right)}. Don't lose that ten!`;
  }
  if (op === '−' && left >= 100 && ones(right) > ones(left)) {
    return `Taking ${right} crosses a ten: ${left} − ${ones(left)} = ${left - ones(left)}, then take ${right - ones(left)} more.`;
  }
  return op === '+' ? `Count on ${right} from ${left}.` : `Count back ${right} from ${left}.`;
}

// ---------- The screen: the frog's work, a message line, and a number pad. ----------

const CHEERS = ['You fixed it!', 'Great checking!', 'Nice work!', 'You got it!'];

/**
 * Draw the game inside `container`. Calls onDone({ status, misses, helped })
 * once when finished: how many wrong answers, and how many answers were shown.
 */
export function render(container, puzzle, onDone, session = {}) {
  let state = start(puzzle);
  let cheerCount = 0;
  let misses = 0; // wrong answers in the whole puzzle
  let helped = 0; // answers the game showed after too many tries
  // Pick up where a half-done puzzle left off (see "Half-done puzzles" in src/app.js).
  const saved = session.saved;
  if (saved) {
    state = { ...state, ...saved.state };
    misses = saved.misses;
    helped = saved.helped;
  }
  // Save where we are: which problem, how far into it, and the running counts.
  const keep = () => {
    const { index, phase, checked, findMisses, fixMisses, revealed } = state;
    session.save?.({ state: { index, phase, checked, findMisses, fixMisses, revealed }, misses, helped });
  };

  container.replaceChildren();
  container.classList.add('fm');
  container.classList.toggle('fm-big', puzzle.level >= 2); // 3-digit numbers

  const talk = make('div', 'fm-talk');
  const frog = make('img', 'fm-frog');
  frog.src = 'assets/frog.svg';
  frog.alt = '';
  const bubble = make('p', 'fm-bubble');
  talk.append(frog, bubble);

  const count = make('p', 'count-line');
  const question = make('p', 'fm-question');
  const list = make('ol', 'fm-steps');
  const message = liveMessage('fm-message');

  const pad = numberPad(container, { onType: draw, onCheck: submit, canType: () => state.phase === 'fix' }, 'fm-pad');

  const nextButton = button('button next-button', '', goNext);

  container.append(talk, count, question, list, message, pad.node, nextButton);

  function pick(step) {
    if (state.status !== 'playing' || state.phase !== 'find' || state.checked.includes(step)) return;
    state = check(state, { pick: step });
    if (state.last.correct) {
      message.textContent = 'You found it! ✗ That step is wrong. Type the right number.';
    } else {
      misses++;
      message.textContent = hint(state);
    }
    keep();
    draw();
  }

  function submit() {
    if (state.phase !== 'fix') return;
    if (pad.typed === '') {
      message.textContent = 'Type a number, then press Check.';
      return;
    }
    state = check(state, { fix: Number(pad.typed) });
    pad.set('');
    if (!state.last.correct) misses++;
    if (state.last.revealed) helped++;
    if (state.last.correct) {
      message.textContent = `${CHEERS[cheerCount++ % CHEERS.length]} Now the answer is right too.`;
    } else if (state.last.revealed) {
      const answer = lines(current(state), true)[current(state).mistake].answer;
      message.textContent = `It's ${answer}. Now the answer is right too.`;
    } else {
      message.textContent = `Not quite. ${hint(state)}`;
    }
    keep();
    draw();
  }

  function goNext() {
    state = next(state);
    if (state.status === 'won') {
      message.textContent = 'You checked all the frog\'s work!';
      bubble.textContent = 'Thank you for fixing my mistakes!';
      nextButton.hidden = true;
      pad.node.hidden = true;
      pad.stop();
      onDone({ status: state.status, misses, helped });
      return;
    }
    message.textContent = hint(state);
    keep();
    draw();
  }

  function draw() {
    const problem = current(state);
    const fixed = state.phase === 'fixed';
    const shown = lines(problem, fixed);
    const before = lines(problem);
    const [a, op, b] = problem.question;

    bubble.textContent = fixed
      ? 'Oops! Thanks for fixing it.'
      : 'I made one mistake. Can you find it?';
    count.textContent = `Problem ${state.index + 1} of ${puzzle.problems.length}`;
    question.textContent = `${a} ${op} ${b} = ${fixed ? questionAnswer(problem) : '?'}`;
    question.classList.toggle('fm-question-done', fixed);

    list.replaceChildren();
    shown.forEach((line, i) => {
      const row = make('li');
      const stepButton = button('fm-step');
      const isMistake = i === problem.mistake && state.phase !== 'find';
      const isLast = i === shown.length - 1;

      const sum = make('span', 'fm-sum', `${line.left} ${line.op} ${line.right} = `);
      const result = make('span', 'fm-result');
      if (isMistake && state.phase === 'fix') {
        result.append(make('s', 'fm-old', String(before[i].result)), ' ', make('span', 'fm-typed', pad.typed || '?'));
      } else if (isMistake && fixed) {
        result.append(make('s', 'fm-old', String(before[i].result)), ' ', String(line.result));
      } else {
        result.textContent = String(line.result);
      }
      stepButton.append(sum, result);
      if (isLast) stepButton.append(make('span', 'fm-tag', 'answer'));

      let mark = '';
      let label = `${line.left} ${line.op} ${line.right} = ${line.result}`;
      if (isMistake && fixed) {
        stepButton.classList.add(state.revealed ? 'fm-shown' : 'fm-fixed');
        mark = '✓';
        label += state.revealed ? ', filled in' : ', fixed';
      } else if (isMistake) {
        stepButton.classList.add('fm-wrong');
        mark = '✗';
        label = `${line.left} ${line.op} ${line.right}, the wrong step, typing ${pad.typed || 'nothing yet'}`;
      } else if (state.checked.includes(i)) {
        stepButton.classList.add('fm-ok');
        mark = '✓';
        label += ', this step is right';
      } else if (fixed && line.result !== before[i].result) {
        stepButton.classList.add('fm-changed');
        label += ', changed';
      }
      if (mark) stepButton.append(make('span', 'fm-mark', mark));
      stepButton.setAttribute('aria-label', label);
      stepButton.disabled = state.phase !== 'find' || state.checked.includes(i);
      stepButton.addEventListener('click', () => pick(i));
      row.append(stepButton);
      list.append(row);
    });

    pad.node.hidden = state.phase !== 'fix';
    nextButton.hidden = !fixed;
    nextButton.textContent = state.index === puzzle.problems.length - 1 ? 'Finish ✓' : 'Next problem →';
  }

  if (!saved) message.textContent = 'Tap the step that is wrong.';
  else if (state.phase !== 'fixed') message.textContent = hint(state);
  draw();
}
