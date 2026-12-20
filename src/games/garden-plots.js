// garden-plots.js: area and perimeter with garden plots.
//
// A garden plot is made of squares. Its area is how many squares it covers;
// its perimeter is how many fence pieces go all the way around it (one piece
// for each square's side on the edge). Each day has 5 rounds, and the player
// picks each answer from 3 choices. The wrong choices are the mistakes kids
// really make: giving the fence when the question asks for squares (and the
// other way round), counting a row too few, and fencing only two sides.
// The kinds of round:
//   area       how many squares cover the plot?
//   fence      how many fence pieces go all the way around?
//   side       the plot covers 24 squares and one side is 4: how long is the other?
//   sideFence  the fence is 20 pieces and one side is 4: how long is the other?
//   lArea      an L-shaped plot: split it into two rectangles to find its squares
//
//   level 1: plots 2 to 5 squares a side, with every square drawn
//   level 2: plots 3 to 9 a side, with only the side lengths written; a missing side
//   level 3: L-shaped plots, and a missing side from the fence

import { createRandom, forLevel } from '../seed.js';
import { nextRound } from '../rounds.js';
import { make, button, shape, wiggle, roundFrame, markRight } from '../ui.js';

export const ROUNDS = 5;
export const LEVELS = [
  { sizes: [2, 5], grid: true, kinds: ['area', 'fence', 'area', 'fence', 'area'] },
  { sizes: [3, 9], grid: false, kinds: ['area', 'fence', 'side', 'area', 'fence'] },
  { sizes: [3, 9], grid: false, kinds: ['lArea', 'fence', 'sideFence', 'lArea', 'side'] },
];
const settingsFor = (level) => forLevel(LEVELS, level);

export const areaOf = ({ wide, tall, cut }) => wide * tall - (cut ? cut.wide * cut.tall : 0);
// An L-shaped plot has the same fence as the whole rectangle it was cut from.
export const fenceOf = ({ wide, tall }) => 2 * (wide + tall);

/** Up to 3 different whole numbers above 0: the answer, then the first wrong ones that fit. */
function choicesFrom(random, answer, wrong) {
  const choices = [answer];
  for (const value of wrong) {
    if (choices.length < 3 && Number.isInteger(value) && value > 0 && !choices.includes(value)) choices.push(value);
  }
  for (let step = 1; choices.length < 3; step++) {
    if (!choices.includes(answer + step)) choices.push(answer + step);
  }
  return random.shuffle(choices);
}

/** A plot `wide` by `tall` within this level's sizes, never a square at level 2 and up (so the sides differ). */
function plot(random, [low, high], grid) {
  const wide = random.int(low, high);
  let tall = random.int(low, Math.min(high, grid ? 4 : high)); // a drawn plot stays short enough to fit
  if (!grid && tall === wide) tall = wide === low ? wide + 1 : wide - 1;
  return { wide, tall };
}

const MAKERS = {
  area(random, { sizes, grid }) {
    const p = plot(random, sizes, grid);
    const answer = areaOf(p);
    return { kind: 'area', ...p, answer, choices: choicesFrom(random, answer, [fenceOf(p), answer - p.wide, answer + p.wide, p.wide + p.tall]) };
  },
  fence(random, { sizes, grid }) {
    const p = plot(random, sizes, grid);
    const answer = fenceOf(p);
    return { kind: 'fence', ...p, answer, choices: choicesFrom(random, answer, [areaOf(p), p.wide + p.tall, answer - 2, answer + 2]) };
  },
  side(random, { sizes, grid }) {
    // The area is given and the wide side is written; the tall side is missing.
    const p = plot(random, sizes, grid);
    const answer = p.tall;
    return { kind: 'side', ...p, given: areaOf(p), answer, choices: choicesFrom(random, answer, [areaOf(p) - p.wide, answer + 1, answer - 1]) };
  },
  sideFence(random, { sizes, grid }) {
    // The fence is given and the wide side is written; the tall side is missing.
    const p = plot(random, sizes, grid);
    const answer = p.tall;
    const fence = fenceOf(p);
    return { kind: 'sideFence', ...p, given: fence, answer, choices: choicesFrom(random, answer, [fence - p.wide, fence / 2, fence - 2 * p.wide, answer + 1]) };
  },
  lArea(random, { sizes }) {
    // A rectangle with a smaller one cut from its top right corner.
    const wide = random.int(Math.max(sizes[0], 4), sizes[1]);
    const tall = random.int(4, 7);
    const cut = { wide: random.int(1, wide - 2), tall: random.int(1, tall - 2) };
    const p = { wide, tall, cut };
    const answer = areaOf(p);
    return { kind: 'lArea', ...p, answer, choices: choicesFrom(random, answer, [wide * tall, fenceOf(p), answer - cut.wide * cut.tall]) };
  },
};

const sameShape = (a, b) => a.wide === b.wide && a.tall === b.tall && JSON.stringify(a.cut) === JSON.stringify(b.cut);

/** Make today's 5 rounds from a seed and a level (1 to 3). */
export function generate(seed, level = 1) {
  const random = createRandom(seed);
  const spec = settingsFor(level);
  const rounds = [];
  for (const kind of spec.kinds) {
    let round;
    do round = MAKERS[kind](random, spec);
    while (rounds.some((r) => sameShape(r, round)));
    rounds.push(round);
  }
  return { level, grid: spec.grid, rounds };
}

/** The starting state: round 0. */
export function start(puzzle) {
  return { puzzle, round: 0, tries: 0, shown: [], status: 'playing', last: null };
}

/** Answer the current round with a number. A miss stays on it. */
export function check(state, answer) {
  if (state.status !== 'playing') throw new Error('All the rounds are done.');
  const round = state.puzzle.rounds[state.round];
  return nextRound(state, answer === round.answer, { canShow: false });
}

/** A hint after a wrong pick. */
export function hint(round, answer) {
  const { wide, tall } = round;
  if (round.kind === 'area') {
    if (answer === fenceOf(round)) return 'That counts the fence around the edge. Count the squares inside.';
    return `There are ${tall} rows, with ${wide} squares in each row.`;
  }
  if (round.kind === 'fence') {
    if (answer === areaOf(round)) return 'That counts the squares inside. Count the fence pieces along the edge.';
    if (answer === wide + tall) return 'That fences only two sides. Go all the way around: four sides.';
    return `Go all the way around: ${wide} + ${tall} + ${wide} + ${tall}.`;
  }
  if (round.kind === 'side') return `${round.given} squares in rows of ${wide}. How many rows of ${wide} make ${round.given}?`;
  if (round.kind === 'sideFence') return `The two ${wide} sides use ${2 * wide} pieces. The other two sides share what is left.`;
  // lArea
  if (answer === wide * tall) return 'That counts the corner that was cut out. Take it away, or split the plot into two rectangles.';
  return 'Split the plot into two rectangles. Find the squares in each, then add.';
}

/** Confirm a puzzle is valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [];
  const { rounds, level = 1 } = puzzle;
  const spec = settingsFor(level);
  if (!Array.isArray(rounds) || rounds.length !== ROUNDS) return { ok: false, problems: [`there must be ${ROUNDS} rounds`] };
  rounds.forEach((round, i) => {
    const where = `round ${i + 1}`;
    if (round.kind !== spec.kinds[i]) problems.push(`${where} should be a "${spec.kinds[i]}" round`);
    const right = { area: areaOf(round), lArea: areaOf(round), fence: fenceOf(round), side: round.tall, sideFence: round.tall }[round.kind];
    if (round.answer !== right) problems.push(`${where}: the answer is wrong`);
    if (round.kind === 'side' && round.given !== areaOf(round)) problems.push(`${where}: the squares given are wrong`);
    if (round.kind === 'sideFence' && round.given !== fenceOf(round)) problems.push(`${where}: the fence given is wrong`);
    if (round.cut && !(round.cut.wide >= 1 && round.cut.wide <= round.wide - 2 && round.cut.tall >= 1 && round.cut.tall <= round.tall - 2)) {
      problems.push(`${where}: the corner cut leaves no L`);
    }
    if (round.choices?.length !== 3 || new Set(round.choices).size !== 3 || !round.choices.includes(round.answer)) {
      problems.push(`${where} needs 3 different choices, one right`);
    }
  });
  for (let a = 0; a < rounds.length; a++) {
    for (let b = a + 1; b < rounds.length; b++) if (sameShape(rounds[a], rounds[b])) problems.push(`rounds ${a + 1} and ${b + 1} are the same plot`);
  }
  return { ok: problems.length === 0, problems };
}

// ---------- The screen ----------

const QUESTIONS = {
  area: 'How many squares does this plot cover?',
  fence: 'How many fence pieces go all the way around?',
  side: (r) => `This plot covers ${r.given} squares. How long is the ? side?`,
  sideFence: (r) => `The fence around it is ${r.given} pieces. How long is the ? side?`,
  lArea: 'How many squares does this plot cover?',
};

/** The plot as a drawing: squares (or a plain field with side lengths), and a fence on fence rounds. */
function plotDrawing(round, grid) {
  const { wide, tall, cut } = round;
  const room = grid ? 12 : 32; // pixels around the plot: room for the posts, or for the side lengths
  const unit = Math.min(44, (300 - 2 * room) / wide, (200 - 2 * room) / tall); // pixels per square
  const margin = room / unit;
  const svg = shape('svg', {
    viewBox: `${-margin} ${-margin} ${wide + 2 * margin} ${tall + 2 * margin}`,
    width: Math.round((wide + 2 * margin) * unit),
    height: Math.round((tall + 2 * margin) * unit),
    class: 'gp-plot',
    role: 'img',
  });
  // The outline, going clockwise from the top left, around the cut corner if there is one.
  const corners = cut
    ? [[0, 0], [wide - cut.wide, 0], [wide - cut.wide, cut.tall], [wide, cut.tall], [wide, tall], [0, tall]]
    : [[0, 0], [wide, 0], [wide, tall], [0, tall]];
  svg.append(shape('polygon', { points: corners.map((c) => c.join(',')).join(' '), class: 'gp-field' }));
  if (grid || cut) {
    for (let y = 0; y < tall; y++) {
      for (let x = 0; x < wide; x++) {
        if (cut && x >= wide - cut.wide && y < cut.tall) continue;
        svg.append(shape('rect', { x: x + 0.06, y: y + 0.06, width: 0.88, height: 0.88, rx: 0.12, class: 'gp-square' }));
      }
    }
  }
  const fence = round.kind === 'fence' || round.kind === 'sideFence';
  svg.append(shape('polygon', { points: corners.map((c) => c.join(',')).join(' '), class: fence ? 'gp-edge gp-fence' : 'gp-edge' }));
  if (fence && grid) {
    // A post at every corner of a square along the edge, so each fence piece can be counted.
    for (let x = 0; x <= wide; x++) for (const y of [0, tall]) svg.append(shape('circle', { cx: x, cy: y, r: 0.1, class: 'gp-post' }));
    for (let y = 1; y < tall; y++) for (const x of [0, wide]) svg.append(shape('circle', { cx: x, cy: y, r: 0.1, class: 'gp-post' }));
  }
  if (!grid) {
    const size = 18 / unit; // about 18px text, whatever the plot's size
    const label = (x, y, text) => svg.append(shape('text', { x, y, 'font-size': size, class: `gp-side${text === '?' ? ' gp-missing' : ''}`, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, String(text)));
    const missing = round.kind === 'side' || round.kind === 'sideFence';
    if (cut) {
      label((wide - cut.wide) / 2, -margin / 2, wide - cut.wide);
      label(wide - cut.wide / 2, cut.tall - margin / 2, cut.wide);
      label(wide + margin / 2, (cut.tall + tall) / 2, tall - cut.tall);
      label(wide / 2, tall + margin / 2, wide);
      label(-margin / 2, tall / 2, tall);
    } else {
      label(wide / 2, -margin / 2, wide);
      label(-margin / 2, tall / 2, missing ? '?' : tall);
    }
  }
  const what = cut ? `An L-shaped plot` : `A plot ${wide} squares wide and ${tall} tall`;
  svg.setAttribute('aria-label', round.kind === 'side' || round.kind === 'sideFence' ? `A plot ${wide} squares wide. Its other side is missing.` : `${what}.`);
  return svg;
}

/**
 * Draw the game inside `container`. Calls onDone({ status, misses, helped })
 * once when finished: misses is the wrong picks; helped is always 0.
 */
export function render(container, puzzle, onDone, session = {}) {
  let state = start(puzzle);
  let misses = 0;
  // Pick up where a half-done puzzle left off (see "Half-done puzzles" in src/app.js).
  if (session.saved) {
    state = { ...state, round: session.saved.round };
    misses = session.saved.misses;
  }
  const keep = () => session.save?.({ round: state.round, misses });
  container.replaceChildren();
  container.classList.add('gp');

  const frame = roundFrame(container, {
    count: puzzle.rounds.length,
    prefix: 'gp',
    draw(i) {
      const round = puzzle.rounds[i];
      const ask = QUESTIONS[round.kind];
      question.textContent = typeof ask === 'function' ? ask(round) : ask;
      const row = make('div', 'gp-choices');
      for (const value of round.choices) {
        const choice = button('lw-button gp-choice', String(value), () => {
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
          frame.finish(`✓ ${doneText(round)}`, state.round, () => onDone({ status: state.status, misses, helped: 0 }));
        });
        row.append(choice);
      }
      stage.append(plotDrawing(round, puzzle.grid ?? settingsFor(puzzle.level).grid), row);
    },
  });
  const { question, stage, message } = frame;
  frame.begin(state.round);
}

/** What a right answer says. */
function doneText(round) {
  const { wide, tall, cut } = round;
  if (round.kind === 'area') return `${tall} rows of ${wide} is ${wide * tall} squares.`;
  if (round.kind === 'fence') return `${wide} + ${tall} + ${wide} + ${tall} is ${fenceOf(round)} fence pieces.`;
  if (round.kind === 'side') return `${wide} × ${tall} = ${round.given}, so the side is ${tall}.`;
  if (round.kind === 'sideFence') return `${wide} + ${tall} + ${wide} + ${tall} = ${round.given}, so the side is ${tall}.`;
  return `${wide} × ${tall} is ${wide * tall}, take away the ${cut.wide * cut.tall} cut out: ${areaOf(round)} squares.`;
}
