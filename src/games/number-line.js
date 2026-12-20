// number-line.js: a frog hops along a number line. Where does it land?
//
// Each day has 5 hops from a starting number, like +10, -3, +20, +5, -10.
// The player types where the frog lands after each hop.
//
//   level 1: hops of tens (change the tens digit) and ones (count on or
//            back), between 0 and 100
//   level 2: the same, ten times bigger: hops of hundreds and tens,
//            between 0 and 1,000 (the line counts by 10s)
//   level 3: rounding. The frog sits on a number up to 1,000 and hops to
//            the nearest ten or the nearest hundred; type where it lands.
//            Every day has one number right in the middle (a 5 rounds up).

import { createRandom } from '../seed.js';
import { make, button, liveMessage, numberPad } from '../ui.js';

export const HOPS = 5;
const MIN = 0;
export const MAX_TRIES = 3; // after this many misses the frog hops there itself

const TENS = [10, 20];
const ONES = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** How big one step of the line is: 1 at level 1, 10 at levels 2 and 3. */
export const unitFor = (level = 1) => (level >= 2 ? 10 : 1);
const maxFor = (puzzle) => 100 * (puzzle.unit || 1);

/** Make today's hops (or, at level 3, numbers to round) from a seed. */
export function generate(seed, level = 1) {
  if (level >= 3) return makeRounding(seed);
  const unit = unitFor(level);
  const random = createRandom(seed);
  // At least 2 tens hops and 2 ones hops; at least one back and one forward.
  const sizes = random.shuffle([TENS, TENS, ONES, ONES, random.pick([TENS, ONES])]);
  const [back, forward] = random.shuffle([0, 1, 2, 3, 4]);
  const hops = sizes.map((choices, i) => ({
    op: i === back ? '-' : i === forward ? '+' : random.int(0, 2) === 0 ? '-' : '+',
    amount: random.pick(choices) * unit,
  }));
  // Then start where every landing spot stays between 0 and 100 (and not
  // right at either end). There's always room: the hops spread at most 80.
  const offsets = positions({ start: 0, hops }).map((n) => n / unit);
  const start = random.int(Math.max(5, MIN - Math.min(...offsets)), Math.min(95, 100 - Math.max(...offsets))) * unit;
  return unit === 1 ? { start, hops } : { level, unit, start, hops };
}

/** Level 3: 5 numbers to round, taking turns between the nearest 10 and the nearest 100. */
function makeRounding(seed) {
  const random = createRandom(seed);
  const middle = random.int(0, HOPS - 1); // this round's number sits right in the middle
  const rounds = Array.from({ length: HOPS }, (_, i) => {
    const to = i % 2 ? 100 : 10;
    let n;
    do {
      n = random.int(101, 990);
      // Right in the middle: 345 to the nearest 10, or 350 to the nearest 100.
      if (i === middle) n = to === 10 ? Math.floor(n / 10) * 10 + 5 : Math.floor(n / 100) * 100 + 50;
    } while (n % to === 0 || (i !== middle && n % to === to / 2));
    return { n, to };
  });
  return { level: 3, unit: 10, rounds };
}

/** A number rounded to the nearest `to` (10 or 100). Right in the middle rounds up. */
export const roundTo = (n, to) => Math.floor((n + to / 2) / to) * to;

/** The right answer for each round, in order. */
export function answers(puzzle) {
  return puzzle.rounds ? puzzle.rounds.map(({ n, to }) => roundTo(n, to)) : positions(puzzle).slice(1);
}

/** Where the frog sits before round `i`: a hop starts where the last one landed; a rounding round starts on its number. */
export const fromFor = (puzzle, i) => (puzzle.rounds ? puzzle.rounds[i].n : positions(puzzle)[i]);

/** Where the frog is before hop 0, after hop 0, after hop 1, and so on. */
export function positions(puzzle) {
  const spots = [puzzle.start];
  for (const { op, amount } of puzzle.hops) {
    const at = spots[spots.length - 1];
    spots.push(op === '+' ? at + amount : at - amount);
  }
  return spots;
}

const isTens = (amount, unit = 1) => amount % (10 * unit) === 0;

/** The starting state: on hop 0, no misses. */
export function start(puzzle) {
  return { puzzle, hop: 0, tries: {}, revealed: [], status: 'playing', last: null };
}

/**
 * Answer where the frog lands on the current hop. Returns the new state;
 * state.last says what happened: { hop, correct, revealed }.
 */
export function check(state, value) {
  if (state.status !== 'playing') throw new Error('All the hops are done.');
  const { hop } = state;
  const answer = answers(state.puzzle)[hop];
  const tries = { ...state.tries };
  const revealed = [...state.revealed];
  const correct = Number(value) === answer;
  let wasRevealed = false;
  let next = hop;

  if (correct) {
    next = hop + 1;
  } else {
    tries[hop] = (tries[hop] || 0) + 1;
    if (tries[hop] >= MAX_TRIES) {
      revealed.push(hop);
      wasRevealed = true;
      next = hop + 1;
    }
  }

  const done = next >= HOPS;
  return {
    ...state,
    hop: next,
    tries,
    revealed,
    status: done ? 'won' : 'playing',
    last: { hop, correct, revealed: wasRevealed },
  };
}

/**
 * A hint for the current hop, stronger after each miss:
 *   0-1 misses: a strategy (tens: change the tens digit; ones: count on/back)
 *   2+ misses:  the number sentence ("34 + 10 = ?")
 */
export function hint(state) {
  const { hop, puzzle } = state;
  if (puzzle.rounds) return roundingHint(puzzle.rounds[hop], state.tries[hop] || 0);
  const { op, amount } = puzzle.hops[hop];
  const from = positions(puzzle)[hop];
  const unit = puzzle.unit || 1;
  if ((state.tries[hop] || 0) >= 2) return `${from} ${op === '+' ? '+' : '−'} ${amount} = ?`;
  // The big hops change one digit (tens at level 1, hundreds at level 2); the small ones count on or back.
  const [big, place] = unit === 1 ? ['ten', 'tens'] : ['hundred', 'hundreds'];
  if (isTens(amount, unit)) {
    const count = amount / (10 * unit);
    const word = count === 1 ? `one ${big}` : `${count} ${big}s`;
    return op === '+' ? `+${amount} means ${word} more. Change the ${place} digit.`
      : `−${amount} means ${word} less. Change the ${place} digit.`;
  }
  if (unit > 1) {
    const count = amount / unit;
    return op === '+' ? `+${amount} is ${count} ten${count === 1 ? '' : 's'}. Count on by tens from ${from}.` : `−${amount} is ${count} ten${count === 1 ? '' : 's'}. Count back by tens from ${from}.`;
  }
  return op === '+' ? `Count on ${amount} from ${from}.` : `Count back ${amount} from ${from}.`;
}

/** A rounding hint: which two numbers it sits between, then which one is closer. */
function roundingHint({ n, to }, tries) {
  const lo = Math.floor(n / to) * to;
  const hi = lo + to;
  const half = lo + to / 2;
  if (tries >= 2) return n >= half ? `${n} is ${half} or more, so it rounds up to ${hi}.` : `${n} is less than ${half}, so it rounds down to ${lo}.`;
  return `${n} is between ${lo} and ${hi}. Which one is closer? (Right in the middle rounds up.)`;
}

/** Confirm a set of hops is valid. Returns { ok, problems }. */
export function verify(puzzle) {
  if (puzzle.rounds) return verifyRounding(puzzle);
  const problems = [];
  const { start: from, hops } = puzzle;
  const unit = puzzle.unit || 1;
  const max = maxFor(puzzle);
  if (!Number.isInteger(from) || from < MIN || from > max || from % unit) problems.push(`start ${from} is outside 0 to ${max}`);
  if (!Array.isArray(hops) || hops.length !== HOPS) {
    return { ok: false, problems: [...problems, `there must be ${HOPS} hops`] };
  }
  for (const { op, amount } of hops) {
    if (op !== '+' && op !== '-') problems.push(`hop sign "${op}" must be + or -`);
    if (![...TENS, ...ONES].map((a) => a * unit).includes(amount)) problems.push(`hop size ${amount} is not allowed`);
  }
  if (positions(puzzle).some((p) => p < MIN || p > max)) problems.push(`the frog leaves 0 to ${max}`);
  const tens = hops.filter((h) => isTens(h.amount, unit)).length;
  if (tens < 2) problems.push('needs at least 2 tens hops');
  if (hops.length - tens < 2) problems.push('needs at least 2 ones hops');
  if (!hops.some((h) => h.op === '-')) problems.push('needs at least one hop backward');
  if (!hops.some((h) => h.op === '+')) problems.push('needs at least one hop forward');
  return { ok: problems.length === 0, problems };
}

function verifyRounding({ rounds }) {
  const problems = [];
  if (!Array.isArray(rounds) || rounds.length !== HOPS) return { ok: false, problems: [`there must be ${HOPS} numbers`] };
  rounds.forEach(({ n, to }, i) => {
    if (to !== (i % 2 ? 100 : 10)) problems.push(`round ${i + 1} must round to the nearest ${i % 2 ? 100 : 10}`);
    if (!Number.isInteger(n) || n < 100 || n >= 1000) problems.push(`round ${i + 1}: ${n} is not between 100 and 999`);
    if (n % to === 0) problems.push(`round ${i + 1}: ${n} is already rounded`);
  });
  const middles = rounds.filter(({ n, to }) => n % to === to / 2).length;
  if (middles !== 1) problems.push('there must be exactly one number right in the middle');
  return { ok: problems.length === 0, problems };
}

/**
 * The stretch of the number line to show for a hop: from a multiple of 10
 * at or below both numbers, to a multiple of 10 at or above both, at least
 * 20 wide. Both the frog and where it lands are always inside.
 */
export function windowFor(from, to, unit = 1) {
  const ten = 10 * unit;
  const max = 100 * unit;
  let lo = Math.floor(Math.min(from, to) / ten) * ten;
  let hi = Math.ceil((Math.max(from, to) + unit) / ten) * ten;
  if (hi - lo < 2 * ten) hi = lo + 2 * ten;
  if (hi > max) {
    hi = max;
    lo = Math.min(lo, max - 2 * ten);
  }
  return { lo, hi };
}

/**
 * The line for a rounding round: from the round-down number to the
 * round-up one, so both choices are the ends. To the nearest 10 the line
 * counts by 1s; to the nearest 100 it counts by 10s.
 */
export function roundingWindow({ n, to }) {
  const lo = Math.floor(n / to) * to;
  return { lo, hi: lo + to, step: to / 10 };
}

// ---------- The screen: number line with the frog, the hop card, and a number pad. ----------

const CHEERS = ['Hop! Yes!', 'Great counting!', 'You got it!', 'Nice jump!', 'Correct!'];

/**
 * Draw the game inside `container`. Calls onDone({ status, misses, helped })
 * once when finished: how many wrong answers, and how many answers were shown.
 */
export function render(container, puzzle, onDone, session = {}) {
  let state = start(puzzle);
  // Picking up a half-done puzzle: put back the hop it was on and the misses so far.
  if (session.saved) state = { ...state, ...session.saved };
  const keep = () => session.save?.({ hop: state.hop, tries: state.tries, revealed: state.revealed });
  const landings = answers(puzzle);
  const unit = puzzle.unit || 1;
  const rounding = Boolean(puzzle.rounds);
  let frogAt = state.hop < HOPS ? fromFor(puzzle, state.hop) : landings[HOPS - 1]; // the frog sits where the current round starts
  let cheerCount = 0;

  container.replaceChildren();
  container.classList.add('nl');

  const dots = make('div', 'nl-dots');
  const dotNodes = landings.map(() => {
    const dot = make('span', 'nl-dot');
    dots.append(dot);
    return dot;
  });

  const line = make('div', 'nl-line');
  const ticks = make('div', 'nl-ticks');
  const frog = make('img', 'nl-frog');
  frog.src = 'assets/frog.svg';
  frog.alt = ''; // the line's label already says where the frog is
  line.append(ticks, frog);

  const card = make('div', 'nl-card');
  const message = liveMessage('nl-message', rounding ? 'The frog hops to the closer end. Where will it land?' : 'Where will the frog land?');

  const pad = numberPad(container, { onType: drawCard, onCheck: submit, canType: () => state.status === 'playing' });

  container.append(dots, line, card, message, pad.node);

  /** The stretch of line for round `i`: around the hop, or from the round-down to the round-up number. */
  const viewFor = (i) => (rounding ? roundingWindow(puzzle.rounds[i]) : { ...windowFor(fromFor(puzzle, i), landings[i], unit), step: unit });
  let view = viewFor(Math.min(state.hop, HOPS - 1));

  function drawLine() {
    ticks.replaceChildren();
    const width = view.hi - view.lo;
    const { step } = view;
    // A tall tick and a label every 10 steps (or at both ends of a rounding line); a middle tick every 5.
    const labelled = (n) => (rounding ? n === view.lo || n === view.hi : n % (10 * step) === 0);
    for (let n = view.lo; n <= view.hi; n += step) {
      const tick = make('span', 'nl-tick' + (labelled(n) ? ' nl-tick-ten' : (n / step) % 5 === 0 ? ' nl-tick-five' : ''));
      tick.style.left = `${((n - view.lo) / width) * 100}%`;
      if (labelled(n)) tick.append(make('span', 'nl-label', String(n)));
      ticks.append(tick);
    }
    // A number between ticks (347 on a line that counts by 10s) still gets the frog in its place.
    frog.style.left = `${((frogAt - view.lo) / width) * 100}%`;
    line.setAttribute('aria-label', `Number line from ${view.lo} to ${view.hi}. The frog is on ${frogAt}.`);
  }

  function drawCard() {
    card.replaceChildren();
    if (state.status !== 'playing') return;
    const hopLabel = rounding
      ? [`nl-hop nl-hop-round`, `nearest ${puzzle.rounds[state.hop].to}`]
      : [`nl-hop ${puzzle.hops[state.hop].op === '+' ? 'nl-hop-plus' : 'nl-hop-minus'}`, `${puzzle.hops[state.hop].op === '+' ? '+' : '−'}${puzzle.hops[state.hop].amount}`];
    card.append(
      make('span', 'nl-from', String(fromFor(puzzle, state.hop))),
      make('span', hopLabel[0], hopLabel[1]),
      make('span', 'nl-arrow', '→'),
      make('span', 'nl-answer', pad.typed || '?'),
    );
    dotNodes.forEach((dot, i) => {
      dot.className = 'nl-dot'
        + (i < state.hop ? (state.revealed.includes(i) ? ' nl-dot-shown' : ' nl-dot-done') : '')
        + (i === state.hop ? ' nl-dot-now' : '');
    });
  }

  function submit() {
    if (state.status !== 'playing') return;
    if (pad.typed === '') {
      message.textContent = 'Type a number, then press Check.';
      return;
    }
    state = check(state, Number(pad.typed));
    pad.set('');
    if (state.status === 'playing') keep();
    const { hop, correct, revealed } = state.last;

    if (correct || revealed) {
      frogAt = landings[hop];
      message.textContent = correct
        ? CHEERS[cheerCount++ % CHEERS.length]
        : `The frog lands on ${frogAt}. On to the next hop!`;
      // Let the frog hop on the current line, then move the line if needed.
      frog.classList.remove('nl-frog-jump');
      void frog.offsetWidth;
      frog.classList.add('nl-frog-jump');
      drawLine();
      if (state.status === 'playing') {
        const nextView = viewFor(state.hop);
        if (rounding) frogAt = fromFor(puzzle, state.hop); // the next number to round
        if (nextView.lo !== view.lo || nextView.hi !== view.hi || rounding) {
          setTimeout(() => { view = nextView; drawLine(); }, 600);
        }
      }
    } else {
      message.textContent = `Not quite. ${hint(state)}`;
    }
    drawCard();

    if (state.status === 'won') {
      dotNodes.forEach((dot, i) => {
        dot.className = 'nl-dot ' + (state.revealed.includes(i) ? 'nl-dot-shown' : 'nl-dot-done');
      });
      message.textContent = 'The frog finished all its hops!';
      pad.stop();
      container.classList.add('finished');
      // Every wrong answer is in state.tries; every answer shown is in state.revealed.
      const misses = Object.values(state.tries).reduce((sum, n) => sum + n, 0);
      onDone({ status: state.status, misses, helped: state.revealed.length });
    }
  }


  drawLine();
  drawCard();
}
