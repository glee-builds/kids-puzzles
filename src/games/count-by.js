// count-by.js: skip counting, the first part of Times Garden (since
// 2026-12-20, when Dot to Dot, which counted by 3s, 4s, and 6s, was retired).
//
// Each round is a row of 6 hops that count by one number, like
// 7, 14, __, 28, __, 42. Type the missing numbers, left to right. The
// numbers are 2 to 10, 12, and 15, dealt 2 a day so each comes around
// about every 6 days of the calendar (Times Garden itself comes every few days).
//
// The level (Times Garden's level, 1 to 4) changes the row, not the number:
//   level 1: from the start (7, 14, 21 ...), 2 gaps
//   level 2: starting partway (28, 35, 42 ...), 3 gaps
//   level 3: counting back (84, 77, 70 ...), 3 gaps
//   level 4: starting partway, only the first two given, 4 gaps

import { createRandom, dealForDay } from '../seed.js';
import { make, numberPad, roundFrame } from '../ui.js';
import { factKey } from '../times.js';

export const STEPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15];
export const PER_DAY = 2;
export const HOPS = 6;
const MAX_TRIES = 3; // the third miss on a gap fills it in

/** Which hops start the row (how many steps along) and which are gaps, by level. */
function rowFor(random, level) {
  if (level <= 1) return { from: 1, back: false, gaps: random.shuffle([2, 3, 4, 5]).slice(0, 2) };
  if (level === 2) return { from: random.int(3, 6), back: false, gaps: random.shuffle([1, 2, 3, 4, 5]).slice(0, 3) };
  if (level === 3) return { from: random.int(10, 12), back: true, gaps: random.shuffle([1, 2, 3, 4, 5]).slice(0, 3) };
  return { from: random.int(4, 7), back: false, gaps: [2, 3, 4, 5] };
}

/** Make today's rounds. `dayNumber` deals the numbers; `level` is 1 to 4. */
export function generate(seed, level = 1, dayNumber = 0) {
  const random = createRandom(seed);
  const steps = dealForDay(STEPS, PER_DAY, dayNumber, 'count-by');
  const rounds = steps.map((step) => {
    const { from, back, gaps } = rowFor(random, level);
    const times = Array.from({ length: HOPS }, (_, i) => (back ? from - i : from + i));
    return { kind: 'count', step, times, numbers: times.map((k) => k * step), gaps: gaps.sort((a, b) => a - b) };
  });
  return { level, rounds };
}

/** Confirm a puzzle is valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [];
  const { rounds } = puzzle;
  if (!Array.isArray(rounds) || rounds.length !== PER_DAY) return { ok: false, problems: [`there must be ${PER_DAY} rounds`] };
  if (rounds[0].step === rounds[1].step) problems.push('both rows count by the same number');
  rounds.forEach((round, r) => {
    const { step, numbers, gaps, times } = round;
    if (!STEPS.includes(step)) problems.push(`row ${r + 1}: can't count by ${step}`);
    if (numbers.length !== HOPS) problems.push(`row ${r + 1}: needs ${HOPS} numbers`);
    if (numbers.some((n, i) => n !== times[i] * step || n <= 0)) problems.push(`row ${r + 1}: the numbers don't count by ${step}`);
    if (!gaps.length || gaps.includes(0) || gaps.some((g) => g >= HOPS) || new Set(gaps).size !== gaps.length) problems.push(`row ${r + 1}: bad gaps`);
    if (Math.max(...numbers) > 999) problems.push(`row ${r + 1}: a number is too big to type`);
  });
  return { ok: problems.length === 0, problems };
}

/** A hint for a gap: the number before it, and the hop. */
export function hint(round, gap) {
  const before = round.numbers[gap - 1];
  return round.times[1] < round.times[0]
    ? `Counting back by ${round.step}s: ${before} − ${round.step} = ?`
    : `${before} + ${round.step} = ?`;
}

// ---------- The screen ----------

/**
 * Draw the rows inside `container`. Calls onDone({ status, misses, helped,
 * practiced, missed }) once: a missed gap is saved as a times fact (like
 * "4x7" for 28) so it can come back in the bugs or the garden.
 */
export function render(container, puzzle, onDone, session = {}) {
  let round = 0;
  let misses = 0;
  let helped = 0;
  const missed = new Set();
  if (session.saved) ({ round, misses, helped } = session.saved);
  for (const item of session.saved?.missed || []) missed.add(item);
  const keep = (next) => session.save?.({ round: next, misses, helped, missed: [...missed] });

  container.replaceChildren();
  container.classList.add('cb');

  let row = null; // the round on screen: { data, boxes, gap index, tries }
  let done = false;

  const frame = roundFrame(container, {
    count: puzzle.rounds.length,
    prefix: 'cb',
    draw(i) {
      const data = puzzle.rounds[i];
      const back = data.times[1] < data.times[0];
      const ask = make('p', 'cb-ask');
      ask.append(back ? 'Count back by ' : 'Count by ', make('span', 'grp-size', String(data.step)), 's. Fill in the gaps.');
      frame.question.append(ask);
      const hops = make('div', 'cb-hops');
      const boxes = data.numbers.map((n, k) => {
        const box = make('span', data.gaps.includes(k) ? 'cb-hop cb-gap' : 'cb-hop', data.gaps.includes(k) ? '' : String(n));
        hops.append(box);
        return box;
      });
      frame.stage.append(hops);
      row = { data, boxes, at: 0, tries: 0 };
      showGap();
    },
  });
  const { message } = frame;

  const gapIndex = () => row.data.gaps[row.at];
  function showGap() {
    row.boxes.forEach((box) => box.classList.remove('cb-now'));
    if (row.at < row.data.gaps.length) {
      const box = row.boxes[gapIndex()];
      box.classList.add('cb-now');
      box.textContent = '?';
    }
  }

  function fill(text) {
    const box = row.boxes[gapIndex()];
    box.textContent = text;
    box.classList.remove('cb-now', 'cb-gap');
  }

  function submit() {
    if (done || !row || row.at >= row.data.gaps.length || pad.typed === '') return;
    const { data } = row;
    const gap = gapIndex();
    const typed = Number(pad.typed);
    pad.set('');
    if (typed === data.numbers[gap]) {
      fill(String(typed));
      row.boxes[gap].classList.add('cb-right');
      message.textContent = '';
      row.at += 1;
      row.tries = 0;
    } else {
      misses += 1;
      row.tries += 1;
      missed.add(factKey(data.times[gap], data.step));
      if (row.tries >= MAX_TRIES) {
        helped += 1;
        fill(String(data.numbers[gap]));
        row.boxes[gap].classList.add('cb-shown');
        message.textContent = `It's ${data.numbers[gap]}. ${hint(data, gap).replace('?', String(data.numbers[gap]))}`;
        row.at += 1;
        row.tries = 0;
      } else {
        row.boxes[gap].textContent = '?';
        message.textContent = `Not quite. ${hint(data, gap)}`;
        return;
      }
    }
    if (row.at < data.gaps.length) return showGap();
    const next = round + 1;
    round = next;
    keep(next);
    if (next >= puzzle.rounds.length) {
      done = true;
      pad.stop();
    }
    frame.finish(`✓ ${data.numbers.join(', ')}`, next, () => onDone({
      status: 'won', misses, helped,
      practiced: puzzle.rounds.flatMap((r) => r.gaps.map((g) => factKey(r.times[g], r.step))),
      missed: [...missed],
    }));
  }

  const pad = numberPad(container, {
    maxDigits: 3,
    canType: () => !done && row && row.at < row.data.gaps.length,
    onType(typed) {
      message.textContent = '';
      if (row && row.at < row.data.gaps.length) row.boxes[gapIndex()].textContent = typed || '?';
    },
    onCheck: submit,
  });
  container.append(pad.node);

  frame.begin(round);
}
