// math-mix-ups.js: puzzles that take some thinking. It's the start of
// algebra: working out what you don't know from what you do.
//
// There are 11 kinds of round. Each day has 3 of them, dealt in turn so all
// 11 come around every 4 days:
//   shapes    each shape stands for a number:  ▲ + ▲ = 10,  ▲ + ● = 8,  ● = ?
//   scale     2 triangles balance 6 squares; how many squares balance one?
//   machine   2 goes in and 7 comes out; what comes out for 9?
//   pattern   3, 6, 9, ?, 15: which number is missing?
//   missing   8 + □ = 15: what goes in the box?
//   equal     6 + 4 = 7 + □: make both sides the same
//   area      how many small squares make this shape? (or how far around)
//   sides     2 triangles and a square: how many sides in all?
//   story     a short story about the pond, with two steps to work out
//   riddle    "I'm thinking of a number": clues that leave just one number
//   chart     a piece of the hundred chart: which number goes in the gap?
//
// Every kind comes in two heats (the puzzle's two levels). A switch at the
// top of the screen lets the player pick; the same kinds of round are there
// at both heats, so switching keeps the player's place.
//   1  Mild   about 2nd grade: one step.
//   2  Spicy  about 3rd to 4th grade: the THINKING is harder (two unknowns,
//             working backwards, keeping two sides equal), not the sums.
// At both heats the sums stay small: times facts up to 9 × 9, and adding or
// taking away numbers below 100. `verify` checks that.
//
// Each kind has a few forms (Spicy scales, for example, have extra squares,
// two scales in a row, or triangles on both sides), and the forms take turns.
//
// No repeats: each kind and heat has a deck of every round it can make (see
// DECKS). Each time a kind comes around, the next card of its deck is dealt,
// so a round only comes back once the whole deck is used. Every deck is
// longer than the number of times a kind comes in 60 days; a test checks
// that no round repeats within 60 days.
//
// Every round has: a question, 3 choices (one right), two hints (a nudge,
// then a stronger one), and `why`, a sentence that explains the answer.

import { createRandom, dealForDay, hashString } from '../seed.js';
import { choicesFor } from '../times.js';
import { make, button, wiggle, roundFrame, markRight } from '../ui.js';

export const KINDS = ['shapes', 'scale', 'machine', 'pattern', 'missing', 'equal', 'area', 'sides', 'story', 'riddle', 'chart'];
const ROUNDS_PER_DAY = 3;
export const HEATS = ['Mild', 'Spicy'];
const clampLevel = (level = 1) => Math.min(Math.max(level, 1), HEATS.length);

/** The kinds of round for a day number (days since a fixed start date). */
export const kindsForDay = (dayNumber = 0) => dealForDay(KINDS, ROUNDS_PER_DAY, dayNumber, 'math-mix-ups');

/**
 * How many times a kind of round has come around before: the round in
 * place `place` (0, 1, or 2) on day `dayNumber`. A kind is dealt once in
 * every KINDS.length rounds, so this goes up by one each time it comes.
 */
export const turnFor = (dayNumber, place) => Math.floor((dayNumber * ROUNDS_PER_DAY + place) / KINDS.length);

// How many sides each shape has (for the "sides" rounds).
const SIDES = { triangle: 3, square: 4, pentagon: 5, hexagon: 6 };

const BOX = '□';

// ---------- Decks ----------

/** The whole numbers from low to high: range(2, 5) is [2, 3, 4, 5]. */
const range = (low, high) => Array.from({ length: high - low + 1 }, (_, i) => low + i);

/**
 * Every mix of the choices: grid({ a: [1, 2], b: [5, 6] }) gives
 * { a: 1, b: 5 }, { a: 1, b: 6 }, { a: 2, b: 5 }, { a: 2, b: 6 }.
 */
function grid(choices) {
  return Object.entries(choices).reduce(
    (cards, [key, values]) => cards.flatMap((card) => values.map((value) => ({ ...card, [key]: value }))),
    [{}],
  );
}

/**
 * One deck from a few forms: { form: [cards] }. Each form's cards are
 * shuffled (the same way every time) and cut to the shortest form's
 * length, then the forms take turns: a card of the first form, then the
 * second, and so on. Each card remembers its form.
 */
function deck(name, forms) {
  const lists = Object.entries(forms).map(([form, cards]) =>
    createRandom(hashString(`${name}-${form}`)).shuffle(cards).map((card) => ({ form, ...card })));
  const size = Math.min(...lists.map((list) => list.length));
  return Array.from({ length: size * lists.length }, (_, i) => lists[i % lists.length][Math.floor(i / lists.length)]);
}

// Shapes in two different orders: [triangle, square] and [square, triangle].
const pairsOf = (names) => names.flatMap((a) => names.filter((b) => b !== a).map((b) => [a, b]));
const SHAPE_NAMES = Object.keys(SIDES);

// The hundred chart: which column (1 to 10) a number is in.
const columnOf = (n) => ((n - 1) % 10) + 1;
/** The number `down` rows and `right` columns away on the hundred chart, or 0 if it's off the chart. */
const chartStep = (n, down, right) => {
  const column = columnOf(n) + right;
  const result = n + 10 * down + right;
  return column >= 1 && column <= 10 && result >= 1 && result <= 95 ? result : 0;
};

// ---------- Riddle clues ----------
// A clue is data ({ type, n }), so a round can be compared and saved. CLUES
// says each kind of clue aloud and tests a number against it.
const tensOf = (n) => Math.floor(n / 10);
const onesOf = (n) => n % 10;
const CLUES = {
  between: { say: ({ n, m }) => `I am more than ${n} and less than ${m}.`, test: (x, { n, m }) => x > n && x < m },
  even: { say: () => 'I am even.', test: (x) => x % 2 === 0 },
  odd: { say: () => 'I am odd.', test: (x) => x % 2 === 1 },
  countBy: { say: ({ n }) => `You say me when you count by ${n}s.`, test: (x, { n }) => x % n === 0 },
  tens: { say: ({ n }) => `My tens digit is ${n}.`, test: (x, { n }) => tensOf(x) === n },
  ones: { say: ({ n }) => `My ones digit is ${n}.`, test: (x, { n }) => onesOf(x) === n },
  digitsAdd: { say: ({ n }) => `My two digits add up to ${n}.`, test: (x, { n }) => tensOf(x) + onesOf(x) === n },
  tensMore: { say: ({ n }) => `My tens digit is ${n} more than my ones digit.`, test: (x, { n }) => tensOf(x) - onesOf(x) === n },
  onesMore: { say: ({ n }) => `My ones digit is ${n} more than my tens digit.`, test: (x, { n }) => onesOf(x) - tensOf(x) === n },
  same: { say: () => 'My two digits are the same.', test: (x) => tensOf(x) === onesOf(x) },
};
const SPICY_CLUES = ['digitsAdd', 'tensMore', 'onesMore', 'same'];
const sayClue = (clue) => CLUES[clue.type].say(clue);
const fitsClue = (x, clue) => CLUES[clue.type].test(x, clue);
/** The numbers from 10 to 99 that fit every clue. */
const fitting = (clues) => range(10, 99).filter((x) => clues.every((clue) => fitsClue(x, clue)));
/** Every way to pick `size` clues from a list, in order. */
const chooseFrom = (list, size) => (size === 0 ? [[]] : list.flatMap((item, i) => chooseFrom(list.slice(i + 1), size - 1).map((rest) => [item, ...rest])));

/** The clues that are true of a number, at a heat. */
function cluesFor(number, spicy) {
  const tens = tensOf(number);
  const ones = onesOf(number);
  const clues = [
    { type: 'tens', n: tens },
    { type: 'ones', n: ones },
    { type: number % 2 ? 'odd' : 'even' },
  ];
  // Between two numbers that end in 0 or 5, 10 apart: 37 is more than 35 and less than 45.
  const low = Math.floor((number - 1) / 5) * 5;
  if (low >= 10 && low + 10 <= 95) clues.push({ type: 'between', n: low, m: low + 10 });
  for (const n of spicy ? [3, 4, 5, 10] : [5, 10]) if (number % n === 0) clues.push({ type: 'countBy', n });
  if (spicy) {
    clues.push({ type: 'digitsAdd', n: tens + ones });
    if (tens > ones) clues.push({ type: 'tensMore', n: tens - ones });
    if (ones > tens) clues.push({ type: 'onesMore', n: ones - tens });
    if (tens === ones) clues.push({ type: 'same' });
  }
  return clues;
}

/**
 * Every set of 2 clues (or, if none works, 3) that leaves only this
 * number. Not just "tens digit" and "ones digit" together (too easy), and
 * at Spicy, at least one clue about the digits.
 */
function clueSets(number, spicy) {
  const pool = cluesFor(number, spicy);
  for (const size of [2, 3]) {
    const sets = chooseFrom(pool, size).filter((set) => {
      const types = set.map((clue) => clue.type);
      if (types.includes('tens') && types.includes('ones')) return false;
      if (spicy && !types.some((type) => SPICY_CLUES.includes(type))) return false;
      return fitting(set).length === 1;
    });
    if (sets.length) return sets;
  }
  return [];
}

// Every round each kind can make, at each heat: [mild deck, spicy deck].
const DECKS = {
  shapes: [
    deck('shapes-mild', {
      plus: grid({ triangle: range(2, 9), circle: range(1, 9) }).filter((c) => c.triangle !== c.circle),
      minus: grid({ triangle: range(3, 9), circle: range(1, 8) }).filter((c) => c.triangle > c.circle),
    }),
    deck('shapes-spicy', {
      pair: grid({ triangle: range(2, 9), circle: range(1, 8) }).filter((c) => c.triangle > c.circle),
      chain: grid({ triangle: range(2, 9), circle: range(1, 9), square: range(1, 9) })
        .filter((c) => new Set([c.triangle, c.circle, c.square]).size === 3),
    }),
  ],
  scale: [
    deck('scale-mild', {
      share: grid({ left: range(2, 4), each: range(2, 6) }).filter((c) => c.left * c.each <= 12),
      times: grid({ each: range(2, 5), count: range(2, 4) }),
    }),
    deck('scale-spicy', {
      extra: grid({ left: range(2, 3), each: range(2, 4), extra: range(1, 3) }).filter((c) => c.left * c.each + c.extra <= 12),
      chain: grid({ circles: range(2, 4), each: range(2, 4) }),
      both: grid({ left: range(3, 4), right: range(1, 3), each: range(2, 4) })
        .filter((c) => c.right < c.left && c.right + (c.left - c.right) * c.each <= 12),
    }),
  ],
  machine: [
    deck('machine-mild', {
      add: grid({ k: range(2, 9), input: range(1, 20) }),
      take: grid({ k: range(2, 9), input: range(11, 30) }),
      double: grid({ input: range(2, 20) }),
    }),
    deck('machine-spicy', {
      times: grid({ k: range(2, 5), input: range(2, 9) }),
      twostep: grid({ k: [-1, 1, 2, 3], input: range(2, 9) }),
      backwards: grid({ add: [true, false], k: range(2, 9), input: range(11, 20) }),
    }),
  ],
  pattern: [
    deck('pattern-mild', {
      up: grid({ step: [2, 3, 4, 5, 10], first: range(1, 10), hidden: [3, 4] }),
      down: grid({ step: [2, 5, 10], last: range(1, 10), hidden: [3, 4] }),
    }),
    deck('pattern-spicy', {
      double: grid({ first: range(1, 3), hidden: range(1, 4) }),
      grow: grid({ first: range(1, 9), hidden: range(1, 4) }),
      down: grid({ step: range(3, 9), last: range(1, 20), hidden: range(1, 4) }),
      zigzag: grid({ up: range(3, 6), down: range(1, 5), first: range(1, 10), hidden: range(1, 4) })
        .filter((c) => c.down < c.up && c.up !== 2 * c.down),
    }),
  ],
  missing: [
    deck('missing-mild', {
      add: grid({ a: range(2, 9), answer: range(2, 9) }),
      front: grid({ a: range(2, 9), answer: range(2, 9) }),
    }),
    deck('missing-spicy', {
      start: grid({ a: range(4, 19), c: range(5, 30) }),
      taken: grid({ a: range(4, 19), c: range(5, 30) }),
      times: grid({ a: range(2, 9), answer: range(2, 9) }),
    }),
  ],
  equal: [
    deck('equal-mild', {
      right: grid({ a: range(2, 9), b: range(2, 9), c: range(2, 16) }).filter((x) => x.c <= x.a + x.b - 2 && x.c !== x.a && x.c !== x.b),
      left: grid({ a: range(2, 9), b: range(2, 9), c: range(2, 16) }).filter((x) => x.c <= x.a + x.b - 2 && x.c !== x.a && x.c !== x.b),
    }),
    deck('equal-spicy', {
      shift: grid({ a: range(11, 45), b: range(11, 45), shift: [-2, -1, 1, 2] }),
      times: grid({ a: range(2, 9), b: range(2, 9), c: range(2, 9) }).filter(({ a, b, c }) => {
        const answer = (a * b) / c;
        return c !== a && c !== b && Number.isInteger(answer) && answer >= 2 && answer <= 9;
      }),
    }),
  ],
  area: [
    deck('area-mild', {
      count: grid({ wide: range(3, 6), tall: range(2, 4) }),
      fill: grid({ wide: range(3, 6), tall: range(2, 4), cutWide: range(1, 3), cutTall: range(1, 2) })
        .filter((c) => c.cutWide <= c.wide - 2 && c.cutTall <= c.tall - 1),
    }),
    deck('area-spicy', {
      around: grid({ wide: range(3, 6), tall: range(2, 4) }),
      cut: grid({ wide: range(3, 6), tall: range(2, 4), cutWide: range(1, 4), cutTall: range(1, 3) })
        .filter((c) => c.cutWide <= c.wide - 2 && c.cutTall <= c.tall - 1),
      rows: grid({ wide: range(3, 6), tall: range(2, 6) }).filter((c) => c.wide !== c.tall),
    }),
  ],
  sides: [
    deck('sides-mild', {
      count: [
        ...grid({ shapes: pairsOf(['triangle', 'square']), first: range(1, 3), second: range(1, 3) })
          .map(({ shapes, first, second }) => ({ group: [[shapes[0], first], [shapes[1], second]] })),
        ...grid({ shape: ['triangle', 'square'], count: range(2, 5) }).map(({ shape, count }) => ({ group: [[shape, count]] })),
      ],
    }),
    deck('sides-spicy', {
      backwards: grid({ shape: SHAPE_NAMES, count: range(3, 9) }),
      mixed: [
        ...grid({ shapes: pairsOf(SHAPE_NAMES), first: range(1, 3), second: range(1, 3) })
          .map(({ shapes, first, second }) => ({ group: [[shapes[0], first], [shapes[1], second]] })),
        ...grid({ shapes: pairsOf(SHAPE_NAMES), third: SHAPE_NAMES, counts: [[1, 1, 2], [1, 2, 1], [2, 1, 1]] })
          .filter(({ shapes, third }) => !shapes.includes(third))
          .map(({ shapes, third, counts }) => ({ group: [[shapes[0], counts[0]], [shapes[1], counts[1]], [third, counts[2]]] })),
      ],
    }),
  ],
  story: [
    deck('story-mild', {
      onoff: grid({ start: range(3, 12), on: range(2, 9), off: range(1, 9) }).filter((c) => c.off < c.start + c.on),
      compare: grid({ more: range(8, 20), fewer: range(2, 15) }).filter((c) => c.fewer < c.more),
      groups: grid({ groups: range(2, 5), each: range(2, 5) }),
    }),
    deck('story-spicy', {
      start: grid({ came: range(3, 19), now: range(10, 40) }).filter((c) => c.came < c.now),
      leftover: grid({ groups: range(2, 9), each: range(2, 9), away: range(1, 20) }).filter((c) => c.away < c.groups * c.each && c.groups * c.each <= 81),
      together: grid({ first: range(3, 20), more: range(2, 9) }),
    }),
  ],
  riddle: [
    // Only numbers that some small set of clues can pin down.
    deck('riddle-mild', { clues: range(10, 95).filter((number) => clueSets(number, false).length).map((number) => ({ number })) }),
    deck('riddle-spicy', { clues: range(10, 95).filter((number) => clueSets(number, true).length).map((number) => ({ number })) }),
  ],
  chart: [
    deck('chart-mild', {
      one: grid({ from: range(1, 95), down: [-1, 1], right: [0] }).filter((c) => chartStep(c.from, c.down, c.right)),
      two: grid({ from: range(1, 95), down: [-2, 2], right: [0] }).filter((c) => chartStep(c.from, c.down, c.right)),
    }),
    deck('chart-spicy', {
      corner: grid({ from: range(1, 95), down: [-1, 1], right: [-1, 1] }).filter((c) => chartStep(c.from, c.down, c.right)),
      far: grid({ from: range(1, 95), down: [-2, -1, 1, 2], right: [-2, -1, 1, 2] })
        .filter((c) => Math.abs(c.down) + Math.abs(c.right) >= 3 && chartStep(c.from, c.down, c.right)),
    }),
  ],
};

/** The card for a kind of round, at a heat (0 mild, 1 spicy), the `turn`th time it comes around. */
export function cardFor(kind, heat, turn) {
  const cards = DECKS[kind][heat];
  return cards[((turn % cards.length) + cards.length) % cards.length];
}

/** How many rounds each kind can make at each heat (for the tests). */
export const deckSizes = () => Object.fromEntries(KINDS.map((kind) => [kind, DECKS[kind].map((cards) => cards.length)]));

// ---------- Making each kind of round ----------
// Each maker takes (card, random): the card from the deck says what this
// round is about; `random` picks the small things that don't make it a
// different round (the other numbers in a machine's examples, the animals
// in a story). It returns the round, plus `near`: the wrong answers a
// player is most likely to reach.

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const MAKERS = {
  /** Lines of shapes with totals, and the shape to work out. */
  shapes({ form, triangle, circle, square }, random) {
    const done = (values, lines, ask, near, hints, why) => ({
      lines, ask, values, text: `Each shape stands for a number. What is the ${ask}?`, answer: values[ask], near, hints, why,
    });
    if (form === 'plus' || form === 'minus') {
      // The first line has one kind of shape, so it can be solved on its own.
      const minus = form === 'minus';
      const second = minus ? triangle - circle : triangle + circle;
      return done(
        { triangle, circle },
        [{ shapes: ['triangle', 'triangle'], op: '+', total: triangle * 2 }, { shapes: ['triangle', 'circle'], op: minus ? '−' : '+', total: second }],
        'circle', [triangle, minus ? second : circle + 2],
        ['Start with the top line. It has only one kind of shape.', `The triangle is ${triangle}. ${triangle} ${minus ? '−' : '+'} what makes ${second}?`],
        `The triangle is ${triangle}, so the circle is ${circle}.`,
      );
    }
    if (form === 'pair') {
      // Two unknowns at once: what they add up to, and how far apart they are.
      return done(
        { triangle, circle },
        [{ shapes: ['triangle', 'circle'], op: '+', total: triangle + circle }, { shapes: ['triangle', 'circle'], op: '−', total: triangle - circle }],
        'triangle', [circle, triangle + 1],
        [`Two numbers add up to ${triangle + circle}. The triangle is ${triangle - circle} more than the circle.`, `Try pairs that make ${triangle + circle}, and look for the pair that is ${triangle - circle} apart.`],
        `${triangle} + ${circle} = ${triangle + circle}, and ${triangle} − ${circle} = ${triangle - circle}.`,
      );
    }
    // Three of a kind, then a chain through all three shapes.
    const takeAway = circle > square;
    return done(
      { triangle, circle, square },
      [
        { shapes: ['triangle', 'triangle', 'triangle'], op: '+', total: triangle * 3 },
        { shapes: ['triangle', 'circle'], op: '+', total: triangle + circle },
        { shapes: ['circle', 'square'], op: takeAway ? '−' : '+', total: takeAway ? circle - square : circle + square },
      ],
      'square', [triangle, circle],
      ['Start with the top line. It has only one kind of shape.', `Three triangles make ${triangle * 3}, so the triangle is ${triangle}. Now find the circle.`],
      `Triangle ${triangle}, circle ${circle}, so the square is ${square}.`,
    );
  },

  /**
   * Level balances. Each scale is { left: [shapes], right: [shapes] }, and
   * `weights` says how many squares each shape weighs, so `verify` can check
   * every scale balances.
   */
  scale({ form, left, each, extra, count, circles, right }) {
    const fill = (name, n) => Array(n).fill(name);
    const text = 'The scale is level. How many squares balance one triangle?';
    if (form === 'share') {
      return {
        form, scales: [{ left: fill('triangle', left), right: fill('square', left * each) }], weights: { triangle: each, square: 1 },
        text, answer: each, near: [left * each, each + 1],
        hints: [`Share the ${left * each} squares equally between the ${left} triangles.`, `${left} groups of what make ${left * each}?`],
        why: `${left * each} squares shared by ${left} triangles is ${each} each.`,
      };
    }
    if (form === 'times') {
      // One triangle balances some squares; how many for a few triangles?
      return {
        form, scales: [{ left: ['triangle'], right: fill('square', each) }], weights: { triangle: each, square: 1 }, count,
        text: `One triangle balances ${plural(each, 'square')}. How many squares balance ${count} triangles?`,
        answer: each * count, near: [each + count, each * count + each],
        hints: [`Each triangle needs ${each} squares.`, `Count by ${each}s, ${count} times.`],
        why: `${count} triangles × ${each} squares = ${each * count} squares.`,
      };
    }
    if (form === 'extra') {
      // A few squares sit with the triangles, and have to come off both sides first.
      const total = left * each + extra;
      const ofEach = plural(extra, 'square');
      return {
        form, scales: [{ left: [...fill('triangle', left), ...fill('square', extra)], right: fill('square', total) }], weights: { triangle: each, square: 1 },
        text, answer: each, near: [total - extra, each + 1],
        hints: [`Take ${ofEach} off both sides. The scale stays level.`, `That leaves ${left} triangles and ${total - extra} squares. Share the squares equally.`],
        why: `Take ${ofEach} off each side: ${left} triangles balance ${total - extra} squares, so one balances ${each}.`,
      };
    }
    if (form === 'chain') {
      // Two scales: a triangle balances circles, and a circle balances squares.
      return {
        form, scales: [{ left: ['triangle'], right: fill('circle', circles) }, { left: ['circle'], right: fill('square', each) }],
        weights: { triangle: circles * each, circle: each, square: 1 },
        text, answer: circles * each, near: [circles + each, circles],
        hints: [`Each circle is worth ${each} squares. Swap every circle for squares.`, `${circles} circles, each worth ${each} squares: ${circles} × ${each}.`],
        why: `One triangle balances ${circles} circles, and each circle balances ${each} squares: ${circles} × ${each} = ${circles * each}.`,
      };
    }
    // Triangles on both sides: take the same number off each side first.
    const squares = (left - right) * each;
    return {
      form, scales: [{ left: fill('triangle', left), right: [...fill('triangle', right), ...fill('square', squares)] }], weights: { triangle: each, square: 1 },
      text, answer: each, near: [squares, each + 1],
      hints: [`Take ${plural(right, 'triangle')} off both sides. The scale stays level.`, `That leaves ${plural(left - right, 'triangle')} and ${squares} squares.`],
      why: `Take ${plural(right, 'triangle')} off each side: ${plural(left - right, 'triangle')} ${left - right === 1 ? 'balances' : 'balance'} ${squares} squares, so one balances ${each}.`,
    };
  },

  /** Two examples of in and out; then what comes out (or, spicy, what went in). */
  machine({ form, k, input, add }, random) {
    const rules = {
      add: { name: `add ${k}`, run: (n) => n + k, inputs: [1, 20] },
      take: { name: `take away ${k}`, run: (n) => n - k, inputs: [11, 30] },
      double: { name: 'double it', run: (n) => n * 2, inputs: [2, 20] },
      times: { name: `times ${k}`, run: (n) => n * k, inputs: [2, 9] },
      twostep: { name: k > 0 ? `double it, then add ${k}` : 'double it, then take away 1', run: (n) => n * 2 + k, inputs: [2, 9] },
      backwards: add
        ? { name: `add ${k}`, undo: `take away ${k}`, run: (n) => n + k, inputs: [1, 20] }
        : { name: `take away ${k}`, undo: `add ${k}`, run: (n) => n - k, inputs: [11, 30] },
    };
    const rule = rules[form];
    // Two more numbers to show as examples, different from the one asked about.
    const examples = [];
    while (examples.length < 2) {
      const n = random.int(...rule.inputs);
      if (n !== input && !examples.includes(n) && rule.run(n) >= 1) examples.push(n);
    }
    const output = rule.run(input);
    const backwards = form === 'backwards';
    const [first] = examples;
    const spot = `What happens to ${first} to make ${rule.run(first)}? Check that it works for the next pair too.`;
    return {
      examples: examples.map((n) => [n, rule.run(n)]),
      input, output, backwards,
      rule: rule.name,
      text: backwards ? 'The number machine has a rule. What number went in?' : 'The number machine has a rule. What comes out?',
      answer: backwards ? input : output,
      near: backwards ? [rule.run(output), input + 1] : [input, output + 1],
      hints: backwards
        ? [spot, `The rule is: ${rule.name}. To go backwards, ${rule.undo}.`]
        : [spot, `The rule is: ${rule.name}.`],
      why: backwards ? `The rule is: ${rule.name}. Going backwards, ${output} came from ${input}.` : `The rule is: ${rule.name}.`,
    };
  },

  /** Five numbers that follow a rule, with one missing. */
  pattern({ form, step, first, last, hidden, up, down }) {
    let numbers;
    let rule;
    if (form === 'double') {
      numbers = [0, 1, 2, 3, 4].map((i) => first * 2 ** i);
      rule = 'each number is double the one before';
    } else if (form === 'grow') {
      // The jump grows by 1 each time: +1, +2, +3, +4.
      numbers = [first];
      for (let jump = 1; jump <= 4; jump++) numbers.push(numbers[jump - 1] + jump);
      rule = 'the jump gets 1 bigger each time';
    } else if (form === 'zigzag') {
      // Up, then down a little, again and again.
      numbers = [first, first + up, first + up - down, first + 2 * up - down, first + 2 * up - 2 * down];
      rule = `it goes up ${up}, then down ${down}, again and again`;
    } else if (form === 'down') {
      numbers = [4, 3, 2, 1, 0].map((i) => last + step * i);
      rule = `it goes down by ${step} each time`;
    } else {
      numbers = [0, 1, 2, 3, 4].map((i) => first + step * i);
      rule = `it goes up by ${step} each time`;
    }
    const answer = numbers[hidden];
    return {
      numbers, hidden,
      text: 'The numbers follow a rule. Which number is missing?',
      answer,
      near: [answer + 1, numbers[hidden - 1] + 1],
      hints: [
        form === 'zigzag' ? 'Look at each jump. Do they all go the same way?' : 'Look at how much it changes from one number to the next.',
        `The rule: ${rule}.`,
      ],
      why: `The rule: ${rule}.`,
    };
  },

  /** A number sentence with a box in it: 8 + □ = 15. */
  missing({ form, a, answer, c }) {
    const text = 'What number goes in the box?';
    if (form === 'add' || form === 'front') {
      const sentence = form === 'add' ? `${a} + ${BOX} = ${a + answer}` : `${BOX} + ${a} = ${a + answer}`;
      return {
        sentence, text, answer, near: [a + answer, answer + 1],
        hints: [`Count up from ${a} to ${a + answer}. How many steps?`, `Think: ${a + answer} take away ${a}.`],
        why: form === 'add' ? `${a} + ${answer} = ${a + answer}.` : `${answer} + ${a} = ${a + answer}.`,
      };
    }
    if (form === 'times') {
      return {
        sentence: `${a} × ${BOX} = ${a * answer}`, text, answer, near: [a * answer - a, answer + 1],
        hints: [`${a} groups of what number make ${a * answer}?`, `Count by ${a}s up to ${a * answer}. How many counts?`],
        why: `${a} × ${answer} = ${a * answer}.`,
      };
    }
    if (form === 'start') {
      // The box is the number you start with, before taking away.
      return {
        sentence: `${BOX} − ${a} = ${c}`, text, answer: a + c, near: [Math.abs(c - a) || a + c + 2, a + c + 1],
        hints: ['The box is the number you start with, before taking away.', `Put the ${a} back: ${c} + ${a}.`],
        why: `${a + c} − ${a} = ${c}.`,
      };
    }
    // The box is the part taken away.
    return {
      sentence: `${a + c} − ${BOX} = ${c}`, text, answer: a, near: [a + c + c, a + 1],
      hints: [`Something was taken from ${a + c}, and ${c} is left.`, `How far is it from ${c} up to ${a + c}?`],
      why: `${a + c} − ${a} = ${c}.`,
    };
  },

  /** Both sides have to be the same amount: 6 + 4 = 7 + □. */
  equal({ form, a, b, c, shift }) {
    const text = 'Both sides must be the same amount. What goes in the box?';
    if (form === 'right' || form === 'left') {
      const answer = a + b - c;
      return {
        sentence: form === 'right' ? `${a} + ${b} = ${c} + ${BOX}` : `${a} + ${b} = ${BOX} + ${c}`, text, answer,
        // The usual mistake: writing the left side's total in the box.
        near: [a + b, answer + 1],
        hints: ['Work out the left side first. The right side has to make the same amount.', `The left side makes ${a + b}. So ${c} + what = ${a + b}?`],
        why: `Both sides make ${a + b}: ${c} + ${answer} = ${a + b}.`,
      };
    }
    if (form === 'shift') {
      // Two-digit numbers, but no big sum is needed: one number goes up, so the other comes down.
      return {
        sentence: `${a} + ${b} = ${a + shift} + ${BOX}`, text, answer: b - shift,
        near: [b + shift, b],
        hints: [`You don't have to add them up. Look at how ${a} changed to ${a + shift}.`, `${a + shift} is ${Math.abs(shift)} ${shift > 0 ? 'more' : 'less'} than ${a}. So the box is ${Math.abs(shift)} ${shift > 0 ? 'less' : 'more'} than ${b}.`],
        why: `${a} went ${shift > 0 ? 'up' : 'down'} by ${Math.abs(shift)}, so ${b} goes ${shift > 0 ? 'down' : 'up'} by ${Math.abs(shift)}: ${b - shift}.`,
      };
    }
    // Two times facts that make the same amount.
    const answer = (a * b) / c;
    return {
      sentence: `${a} × ${b} = ${c} × ${BOX}`, text, answer,
      near: [a * b, answer + 1],
      hints: ['Work out the left side first. The right side has to make the same amount.', `The left side makes ${a * b}. So ${c} groups of what make ${a * b}?`],
      why: `Both sides make ${a * b}: ${c} × ${answer} = ${a * b}.`,
    };
  },

  /** A shape made of small squares: how many squares, how far around, or how many rows. */
  area({ form, wide, tall, cutWide, cutTall }) {
    const cut = cutWide ? [cutWide, cutTall] : null;
    const base = { form, wide, tall, cut, around: form === 'around' };
    if (form === 'count') {
      return {
        ...base,
        text: 'How many small squares make this shape?',
        answer: wide * tall,
        near: [wide + tall, wide * tall + wide],
        hints: ['Count one row, then count how many rows.', `${tall} rows of ${wide}.`],
        why: `${tall} rows of ${wide} make ${wide * tall}.`,
      };
    }
    if (form === 'fill') {
      // A rectangle with a corner missing: how many squares would fill it?
      const answer = cutWide * cutTall;
      return {
        ...base,
        text: 'Some squares are missing from the corner. How many squares would fill the gap?',
        answer,
        near: [wide * tall - answer, answer + 1],
        hints: ['Look only at the dashed squares in the corner.', `The gap is ${plural(cutTall, 'row')} of ${cutWide}.`],
        why: `${plural(cutTall, 'row')} of ${cutWide} make ${answer}.`,
      };
    }
    if (form === 'around') {
      const around = 2 * (wide + tall);
      return {
        ...base,
        text: 'How far is it all the way around? Count the sides of the small squares on the outside edge.',
        answer: around,
        near: [wide * tall, wide + tall],
        hints: ['Go around the outside edge, counting one for each small side.', `Top ${wide}, right side ${tall}, bottom ${wide}, left side ${tall}.`],
        why: `${wide} + ${tall} + ${wide} + ${tall} = ${around}.`,
      };
    }
    if (form === 'rows') {
      // Working backwards: the total and one row are shown.
      return {
        ...base,
        text: `A rectangle is made of ${wide * tall} small squares. Here is its top row. How many rows does it have?`,
        answer: tall,
        near: [wide, tall + 1],
        hints: [`Each row has ${wide} squares.`, `Count by ${wide}s up to ${wide * tall}. How many counts?`],
        why: `${tall} rows of ${wide} make ${wide * tall}.`,
      };
    }
    // An L shape: a rectangle with a corner cut out.
    const answer = wide * tall - cutWide * cutTall;
    return {
      ...base,
      text: 'How many small squares make this shape?',
      answer,
      near: [wide * tall, answer + 1],
      hints: ['Split the shape into two rectangles, and count each one.', `A full ${wide} by ${tall} rectangle is ${wide * tall}. The missing corner is ${cutWide * cutTall}.`],
      why: `${wide * tall} − ${cutWide * cutTall} = ${answer}.`,
    };
  },

  /** A few shapes: how many sides altogether? Or, spicy: how many shapes make that many sides? */
  sides({ form, shape, count, group: pairs }) {
    if (form === 'backwards') {
      const total = SIDES[shape] * count;
      return {
        group: [{ shape, count }], backwards: true, total,
        text: `Some ${shape}s have ${total} sides in all. How many ${shape}s are there?`,
        answer: count,
        near: [SIDES[shape], count + 1],
        hints: [`One ${shape} has ${SIDES[shape]} sides.`, `Count by ${SIDES[shape]}s up to ${total}. How many counts?`],
        why: `${count} × ${SIDES[shape]} = ${total}.`,
      };
    }
    const group = pairs.map(([name, n]) => ({ shape: name, count: n }));
    const answer = group.reduce((sum, g) => sum + SIDES[g.shape] * g.count, 0);
    const shapesInAll = group.reduce((sum, g) => sum + g.count, 0);
    const parts = group.map((g) => `${g.count} × ${SIDES[g.shape]}`);
    return {
      group, backwards: false, total: answer,
      text: 'How many sides do these shapes have in all?',
      answer,
      near: [shapesInAll, answer + 1],
      hints: [`A ${group[0].shape} has ${SIDES[group[0].shape]} sides. Count the sides of each shape, then add.`, parts.length === 1 ? `Count by ${SIDES[group[0].shape]}s, ${group[0].count} times.` : `Add them up: ${parts.join(' + ')}.`],
      why: `${parts.join(' + ')} = ${answer}.`,
    };
  },

  /**
   * A short story about the pond. `steps` is the sum the story needs, in
   * order (like [7, '+', 5, '−', 3]), so `verify` can check the answer.
   */
  story(card, random) {
    const { form } = card;
    if (form === 'onoff') {
      const { start, on, off } = card;
      const [who, where, emoji] = random.pick([['frogs', 'on the log', '🐸'], ['ducks', 'in the pond', '🦆'], ['turtles', 'on the rock', '🐢']]);
      const answer = start + on - off;
      return {
        emoji, steps: [start, '+', on, '−', off],
        story: `${start} ${who} are ${where}. ${on} more come. Then ${off} ${off === 1 ? 'goes' : 'go'} away.`,
        text: `How many ${who} are ${where} now?`,
        answer, near: [start + on, start + on + off],
        hints: ['There are two steps. First, how many after more come?', `${start} + ${on} = ${start + on}. Now take away ${off}.`],
        why: `${start} + ${on} = ${start + on}, and ${start + on} − ${off} = ${answer}.`,
      };
    }
    if (form === 'compare') {
      const { more, fewer } = card;
      const [what, emoji] = random.pick([['seeds', '🌻'], ['bugs', '🐞'], ['shells', '🐚']]);
      return {
        emoji, steps: [more, '−', fewer],
        story: `A duck finds ${more} ${what}. A goose finds ${fewer} ${what}.`,
        text: `How many more ${what} does the duck find?`,
        answer: more - fewer, near: [more + fewer, more - fewer + 1],
        hints: ['"How many more" means: how far is it from the smaller number up to the bigger one?', `Count up from ${fewer} to ${more}.`],
        why: `${more} − ${fewer} = ${more - fewer}.`,
      };
    }
    if (form === 'groups') {
      const { groups, each } = card;
      const [holders, things, emoji] = random.pick([['nests', 'eggs', '🥚'], ['lily pads', 'frogs', '🐸'], ['logs', 'turtles', '🐢']]);
      return {
        emoji, steps: [groups, '×', each],
        story: `There are ${groups} ${holders}. Each one has ${each} ${things}.`,
        text: `How many ${things} are there in all?`,
        answer: groups * each, near: [groups + each, groups * each + each],
        hints: [`Count ${each} for each of the ${groups} ${holders}.`, `Count by ${each}s, ${groups} times.`],
        why: `${groups} groups of ${each} make ${groups * each}.`,
      };
    }
    if (form === 'start') {
      // Working backwards: the start is the unknown.
      const { came, now } = card;
      const [who, where, emoji] = random.pick([['fish', 'in the pond', '🐟'], ['ducks', 'on the water', '🦆'], ['frogs', 'on the bank', '🐸']]);
      return {
        emoji, steps: [now, '−', came],
        story: `Some ${who} were ${where}. ${came} more came. Now there are ${now}.`,
        text: `How many ${who} were ${where} at the start?`,
        answer: now - came, near: [now + came, now - came + 1],
        hints: ['Work backwards: take away the ones that came.', `${now} take away ${came}.`],
        why: `${now} − ${came} = ${now - came}, and ${now - came} + ${came} = ${now}.`,
      };
    }
    if (form === 'leftover') {
      const { groups, each, away } = card;
      const holders = random.pick(['lily pads', 'logs', 'rocks']);
      const emoji = '🐸';
      const all = groups * each;
      return {
        emoji, steps: [groups, '×', each, '−', away],
        story: `There are ${groups} ${holders} with ${each} frogs on each. Then ${away} ${away === 1 ? 'frog hops' : 'frogs hop'} away.`,
        text: 'How many frogs are left?',
        answer: all - away, near: [all, all - away + 10],
        hints: ['Two steps. First find how many frogs there are in all.', `${groups} × ${each} = ${all}. Now take away ${away}.`],
        why: `${groups} × ${each} = ${all}, and ${all} − ${away} = ${all - away}.`,
      };
    }
    // Together: one has some, the other has more; how many altogether?
    const { first, more } = card;
    const [what, emoji] = random.pick([['worms', '🐛'], ['berries', '🍓'], ['flies', '🦟']]);
    const second = first + more;
    return {
      emoji, steps: [first, '+', first, '+', more],
      story: `A bird has ${first} ${what}. A frog has ${more} more ${what} than the bird.`,
      text: `How many ${what} do they have together?`,
      answer: first + second, near: [first + more, second],
      hints: ['Two steps. First find how many the frog has.', `The frog has ${first} + ${more} = ${second}. Now add the bird's ${first}.`],
      why: `The frog has ${second}, and ${first} + ${second} = ${first + second}.`,
    };
  },

  /** "I'm thinking of a number from 10 to 99", with clues that leave just one number. */
  riddle({ number }, random, spicy) {
    const clues = random.pick(clueSets(number, spicy));
    // The best wrong answers: numbers that fit every clue but one.
    const near = clues.flatMap((_, i) => fitting(clues.filter((__, j) => j !== i))).filter((n) => n !== number && n <= 95);
    // The first hint points to the clue that leaves the fewest numbers.
    const best = [...clues].sort((x, y) => fitting([x]).length - fitting([y]).length)[0];
    return {
      clues,
      text: "I'm thinking of a number from 10 to 99. Read the clues. What is my number?",
      answer: number,
      near: random.shuffle([...new Set(near)]).slice(0, 2),
      hints: [`Start with this clue: ${sayClue(best)}`, 'Check each choice against every clue. Only one fits them all.'],
      why: `${number} is the only number that fits every clue.`,
    };
  },

  /** A piece of the hundred chart, with one number shown and one to find. */
  chart({ form, from, down, right }) {
    const answer = from + 10 * down + right;
    const rows = Math.abs(down);
    const across = Math.abs(right);
    const moves = [
      rows ? `${plural(rows, 'row')} ${down > 0 ? 'down' : 'up'}` : '',
      across ? `${plural(across, 'step')} ${right > 0 ? 'right' : 'left'}` : '',
    ].filter(Boolean).join(' and ');
    const changes = [
      rows ? `${down > 0 ? 'adds' : 'takes away'} ${10 * rows}` : '',
      across ? `${right > 0 ? 'adds' : 'takes away'} ${across}` : '',
    ].filter(Boolean).join(', and ');
    return {
      form, from, down, right,
      text: 'This is a piece of the hundred chart. What number goes in the dashed box?',
      answer,
      // The usual mistakes: moving by ones instead of tens, or the wrong way.
      near: [from + down + 10 * right, from - 10 * down - right].filter((n) => n >= 1 && n <= 99),
      hints: ['On the hundred chart, one row down adds 10. One step right adds 1.', `The box is ${moves} from ${from}. That ${changes}.`],
      why: `${moves[0].toUpperCase()}${moves.slice(1)} from ${from} is ${answer}.`,
    };
  },
};

/**
 * Make today's rounds from a seed and the day number (which picks the 3
 * kinds, and which card of each kind's deck). Returns { heats: [mild
 * rounds, spicy rounds] }: the same kinds, in the same order, at both heats.
 */
export function generate(seed, dayNumber = 0) {
  const kinds = kindsForDay(dayNumber);
  const heats = HEATS.map((_, index) => {
    const random = createRandom(seed + index);
    return kinds.map((kind, place) => {
      const card = cardFor(kind, index, turnFor(dayNumber, place));
      const { near, ...round } = MAKERS[kind](card, random, index === 1);
      return { kind, ...round, choices: choicesFor(round.answer, near) };
    });
  });
  return { heats };
}

/** The rounds of a puzzle at a level (1 mild, 2 spicy). */
export const roundsAt = (puzzle, level) => puzzle.heats[clampLevel(level) - 1];

/** The starting state: round 0, at a level (1 mild, 2 spicy). */
export function start(puzzle, level = 1) {
  return { puzzle, level: clampLevel(level), round: 0, tries: 0, status: 'playing', last: null };
}

/** Switch to the other heat. The round stays where it is. */
export function switchHeat(state, level) {
  return { ...state, level: clampLevel(level), tries: 0 };
}

/** Answer the current round with a number. A miss stays on the round (no penalty). */
export function check(state, answer) {
  if (state.status !== 'playing') throw new Error('All the rounds are done.');
  const rounds = roundsAt(state.puzzle, state.level);
  const correct = answer === rounds[state.round].answer;
  const next = correct ? state.round + 1 : state.round;
  return {
    ...state,
    round: next,
    tries: correct ? 0 : state.tries + 1,
    status: next >= rounds.length ? 'won' : 'playing',
    last: { round: state.round, correct },
  };
}

/** A hint for a round: a nudge after the first miss, a stronger one after that. */
export const hint = (round, tries) => round.hints[tries >= 2 ? 1 : 0];

/** Every number a round shows or asks for (used to check the sums stay small). */
function numbersIn(round) {
  const inText = (text) => (String(text).match(/\d+/g) || []).map(Number);
  return [
    round.answer, ...round.choices,
    ...(round.lines || []).map((line) => line.total),
    ...(round.examples || []).flat(), ...(round.numbers || []),
    ...inText(round.sentence || ''), ...inText(round.text), ...inText(round.story || ''),
    ...(round.clues || []).flatMap((clue) => inText(sayClue(clue))),
  ];
}

/** Work out a sum written as steps, left to right: [7, '+', 5, '−', 3] is 9. */
function runSteps([first, ...rest]) {
  let total = first;
  for (let i = 0; i < rest.length; i += 2) {
    const [op, n] = [rest[i], rest[i + 1]];
    total = op === '+' ? total + n : op === '−' ? total - n : total * n;
  }
  return total;
}

/** Confirm a puzzle is valid. Returns { ok, problems }. */
export function verify(puzzle) {
  if (!Array.isArray(puzzle.heats) || puzzle.heats.length !== HEATS.length) return { ok: false, problems: ['needs a mild and a spicy set of rounds'] };
  const problems = puzzle.heats.flatMap((rounds) => verifyRounds(rounds).problems);
  const [mild, spicy] = puzzle.heats.map((rounds) => (rounds || []).map((r) => r.kind).join());
  if (mild !== spicy) problems.push('mild and spicy must have the same kinds of round');
  return { ok: problems.length === 0, problems };
}

/** Confirm one heat's rounds are valid. Returns { ok, problems }. */
function verifyRounds(rounds) {
  const problems = [];
  if (!Array.isArray(rounds) || rounds.length !== ROUNDS_PER_DAY) return { ok: false, problems: [`needs ${ROUNDS_PER_DAY} rounds`] };
  if (new Set(rounds.map((r) => r.kind)).size !== rounds.length) problems.push('two rounds are the same kind');
  for (const round of rounds) {
    const name = round.kind;
    if (!KINDS.includes(name)) problems.push(`${name} is not a kind of round`);
    if (round.choices.length !== 3 || new Set(round.choices).size !== 3 || !round.choices.includes(round.answer)) problems.push(`${name} needs 3 different choices, one right`);
    if (!Number.isInteger(round.answer) || round.answer < 1) problems.push(`${name}: the answer must be a whole number above 0`);
    if (!round.text || round.hints?.length !== 2 || !round.why) problems.push(`${name} needs a question, two hints, and a why`);
    // The sums stay small: nothing on the screen reaches 100.
    if (numbersIn(round).some((n) => n < 0 || n > 99)) problems.push(`${name}: a number is above 99`);
    // Each kind's own sums.
    if (name === 'shapes') {
      for (const { shapes, op, total } of round.lines) {
        const [first, ...rest] = shapes.map((shape) => round.values[shape]);
        if (rest.reduce((sum, n) => (op === '+' ? sum + n : sum - n), first) !== total || total < 1) problems.push(`shapes: a line doesn't make ${total}`);
      }
      if (Object.values(round.values).some((n) => n > 9)) problems.push('shapes: a shape stands for more than 9');
      if (round.values[round.ask] !== round.answer) problems.push('shapes: the answer is not the shape asked for');
    }
    if (name === 'scale') {
      // Weigh both pans of every scale, in squares.
      const weigh = (pan) => pan.reduce((sum, shape) => sum + round.weights[shape], 0);
      for (const { left, right } of round.scales) {
        if (weigh(left) !== weigh(right)) problems.push('scale: a scale does not balance');
        if (left.length > 12 || right.length > 12) problems.push('scale: too many shapes on a pan');
      }
      if (round.answer !== round.weights.triangle * (round.count || 1)) problems.push('scale: the answer is wrong');
    }
    if (name === 'machine' && (round.examples.some(([, out]) => out < 1) || round.answer !== (round.backwards ? round.input : round.output))) problems.push('machine: a number came out below 1, or the answer is wrong');
    if (name === 'pattern' && (round.numbers[round.hidden] !== round.answer || round.numbers.some((n) => n < 1) || new Set(round.numbers).size !== 5)) problems.push('pattern: the missing number is wrong, or a number repeats');
    if (name === 'missing' || name === 'equal') {
      // Put the answer in the box; both sides must come to the same amount.
      const value = (side) => {
        const [a, op, b] = side.trim().split(' ').map((piece) => (piece === BOX ? round.answer : /^\d+$/.test(piece) ? Number(piece) : piece));
        if (op === '×' && (a > 9 || b > 9)) problems.push(`${name}: a times fact goes past 9`);
        return op === undefined ? a : op === '+' ? a + b : op === '−' ? a - b : a * b;
      };
      const [left, right] = round.sentence.split('=');
      if (value(left) !== value(right)) problems.push(`${name}: the two sides are not equal`);
    }
    if (name === 'area') {
      const { form, wide, tall, cut } = round;
      const right = { count: wide * tall, fill: cut && cut[0] * cut[1], around: 2 * (wide + tall), rows: tall, cut: cut && wide * tall - cut[0] * cut[1] }[form];
      if (right !== round.answer) problems.push('area: the count is wrong');
      if (cut && (cut[0] >= wide || cut[1] >= tall)) problems.push('area: the cut-out corner is too big');
    }
    if (name === 'sides') {
      const total = round.group.reduce((sum, { shape, count }) => sum + SIDES[shape] * count, 0);
      if (total !== round.total || round.answer !== (round.backwards ? round.group[0].count : total)) problems.push('sides: the total is wrong');
    }
    if (name === 'story') {
      if (runSteps(round.steps) !== round.answer) problems.push('story: the answer is wrong');
      for (let i = 1; i < round.steps.length; i += 2) {
        if (round.steps[i] === '×' && (round.steps[i - 1] > 9 || round.steps[i + 1] > 9)) problems.push('story: a times fact goes past 9');
      }
    }
    if (name === 'riddle') {
      const fits = fitting(round.clues);
      if (fits.length !== 1 || fits[0] !== round.answer) problems.push('riddle: the clues must fit just one number, the answer');
    }
    if (name === 'chart' && chartStep(round.from, round.down, round.right) !== round.answer) problems.push('chart: the number in the box is wrong');
  }
  return { ok: problems.length === 0, problems };
}

// ---------- The screen ----------

/** One shape, as a picture. Each has its own color and its own outline, so it isn't color alone. */
const shapeNode = (name) => {
  const node = make('span', `mm-shape mm-${name}`);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', name);
  return node;
};

/** A big number sentence, with its □ drawn as a dashed box. */
function sentenceNode(sentence) {
  const node = make('p', 'mm-sentence');
  sentence.split(BOX).forEach((piece, i) => {
    if (i > 0) node.append(make('span', 'mm-blank', '?'));
    node.append(piece);
  });
  node.setAttribute('aria-label', sentence.replace(BOX, 'box'));
  return node;
}

/** Name a pan's shapes in words: "2 triangles and 1 square". */
function panWords(shapes) {
  const counts = {};
  for (const shape of shapes) counts[shape] = (counts[shape] || 0) + 1;
  return Object.entries(counts).map(([shape, n]) => plural(n, shape)).join(' and ');
}

// What each kind of round draws above its three choices.
const DRAW = {
  shapes(round) {
    const lines = make('div', 'mm-lines');
    for (const { shapes, op, total } of round.lines) {
      const line = make('p', 'mm-line');
      shapes.forEach((shape, i) => line.append(i ? ` ${op} ` : '', shapeNode(shape)));
      line.append(` = ${total}`);
      lines.append(line);
    }
    const asked = make('p', 'mm-line mm-line-ask');
    asked.append(shapeNode(round.ask), ' = ?');
    lines.append(asked);
    return [lines];
  },

  scale({ scales, count }) {
    const pan = (shapes) => {
      const node = make('div', 'mm-pan');
      for (const name of shapes) node.append(shapeNode(name));
      return node;
    };
    const drawn = [];
    for (const { left, right } of scales) {
      const scale = make('div', 'mm-scale' + (scales.length > 1 ? ' mm-scale-small' : ''));
      scale.append(pan(left), make('span', 'mm-post'), pan(right));
      scale.setAttribute('aria-label', `${panWords(left)} balance ${panWords(right)}`);
      drawn.push(scale);
    }
    if (count) {
      // "How many squares balance these triangles?": the triangles, and a dashed box.
      const ask = make('div', 'mm-group mm-group-small');
      for (let i = 0; i < count; i++) ask.append(shapeNode('triangle'));
      ask.append(' = ', make('span', 'mm-box mm-box-ask', '?'), ' squares');
      drawn.push(ask);
    } else if (scales.length === 1) {
      drawn.push(make('p', 'mm-note', `${panWords(scales[0].left)} on one side, ${panWords(scales[0].right)} on the other`));
    }
    return drawn;
  },

  machine(round) {
    const table = make('div', 'mm-machine');
    const row = (input, output) => {
      const line = make('p', 'mm-run');
      const box = (value) => make('span', 'mm-box' + (value === '?' ? ' mm-box-ask' : ''), String(value));
      line.append(box(input), make('span', 'mm-arrow', '→'), box(output));
      return line;
    };
    for (const [input, output] of round.examples) table.append(row(input, output));
    table.append(round.backwards ? row('?', round.output) : row(round.input, '?'));
    return [table];
  },

  pattern({ numbers, hidden }) {
    const row = make('div', 'mm-pattern');
    numbers.forEach((n, i) => row.append(make('span', 'mm-box' + (i === hidden ? ' mm-box-ask' : ''), i === hidden ? '?' : String(n))));
    row.setAttribute('aria-label', numbers.map((n, i) => (i === hidden ? 'blank' : n)).join(', '));
    return [row];
  },

  missing: (round) => [sentenceNode(round.sentence)],
  equal: (round) => [sentenceNode(round.sentence)],

  area({ form, wide, tall, cut }) {
    const grid = make('div', 'mm-area');
    grid.style.setProperty('--wide', wide);
    // "How many rows?" shows only the top row.
    const rows = form === 'rows' ? 1 : tall;
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < wide; column++) {
        // The cut-out corner (top right) is left empty: dashed when it's the gap to fill.
        const gone = cut && row < cut[1] && column >= wide - cut[0];
        grid.append(make('span', gone ? (form === 'fill' ? 'mm-hole' : 'mm-gap') : 'mm-unit'));
      }
    }
    grid.setAttribute('role', 'img');
    const label = {
      rows: `The top row: ${wide} squares`,
      fill: `A ${wide} by ${tall} rectangle with a ${cut?.[0]} by ${cut?.[1]} gap in the corner`,
      cut: `An L shape: ${wide} by ${tall} squares with a ${cut?.[0]} by ${cut?.[1]} corner missing`,
    }[form] || `A rectangle ${wide} squares wide and ${tall} squares tall`;
    grid.setAttribute('aria-label', label);
    return form === 'rows' ? [grid, make('p', 'mm-note', `${wide} squares in each row`)] : [grid];
  },

  sides({ group, backwards, total }) {
    const row = make('div', 'mm-group');
    if (backwards) {
      // One shape as a reminder, and the total: "? of these = 24 sides".
      row.append(make('span', 'mm-box mm-box-ask', '?'), ' × ', shapeNode(group[0].shape), ` = ${total} sides`);
      return [row];
    }
    for (const { shape, count } of group) for (let i = 0; i < count; i++) row.append(shapeNode(shape));
    return [row];
  },

  story({ emoji, story }) {
    const card = make('p', 'mm-story');
    const picture = make('span', 'mm-story-art', emoji);
    picture.setAttribute('aria-hidden', 'true');
    card.append(picture, story);
    return [card];
  },

  riddle({ clues }) {
    const list = make('ul', 'mm-clues');
    for (const clue of clues) list.append(make('li', 'mm-clue', sayClue(clue)));
    return [list];
  },

  chart({ from, down, right, answer }) {
    // The piece of the chart from the shown number to the box (3 squares wide when the box is straight up or down).
    const rows = range(Math.min(0, down), Math.max(0, down));
    const columns = right === 0 ? [-1, 0, 1] : range(Math.min(0, right), Math.max(0, right));
    const piece = make('div', 'mm-chart');
    piece.style.setProperty('--wide', columns.length);
    for (const r of rows) {
      for (const c of columns) {
        const n = from + 10 * r + c;
        const onChart = columnOf(from) + c >= 1 && columnOf(from) + c <= 10 && n >= 1;
        if (r === 0 && c === 0) piece.append(make('span', 'mm-cell mm-cell-shown', String(from)));
        else if (r === down && c === right) piece.append(make('span', 'mm-cell mm-box-ask', '?'));
        else piece.append(make('span', onChart ? 'mm-cell' : 'mm-cell mm-cell-off'));
      }
    }
    piece.setAttribute('role', 'img');
    piece.setAttribute('aria-label', `A piece of the hundred chart. ${from} is shown; the box is ${answer > from ? 'after' : 'before'} it`);
    return [piece];
  },
};

/**
 * Draw the game inside `container`. Calls onDone({ status, misses, helped })
 * once when finished: misses is the wrong picks; helped is always 0.
 */
export function render(container, puzzle, onDone, session = {}) {
  // Start at the heat the player last picked (or the puzzle's level, to begin with).
  let state = start(puzzle, session.saved?.level ?? session.level ?? 1);
  let misses = 0;
  // Pick up where a half-done puzzle left off (see "Half-done puzzles" in src/app.js).
  if (session.saved) {
    state = { ...state, round: session.saved.round };
    misses = session.saved.misses;
  }
  const count = puzzle.heats[0].length;
  const keep = () => session.save?.({ level: state.level, round: state.round, misses });
  container.replaceChildren();
  container.classList.add('mm');

  const frame = roundFrame(container, {
    count,
    prefix: 'mm',
    draw(i) {
      const round = roundsAt(puzzle, state.level)[i];
      question.append(heatSwitch(), make('p', 'mm-ask', round.text));
      stage.append(...DRAW[round.kind](round), choiceRow(round));
    },
  });
  const { question, stage, message } = frame;

  /** The Mild / Spicy switch: peppers and a word on each side, and the picked one is marked. */
  function heatSwitch() {
    const row = make('div', 'mm-heats');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'How spicy?');
    HEATS.forEach((name, index) => {
      const level = index + 1;
      const picked = level === state.level;
      const choice = button(`mm-heat mm-heat-${level}` + (picked ? ' mm-heat-on' : ''), `${'🌶️'.repeat(level)} ${name}`, () => {
        if (level === state.level || state.status !== 'playing') return;
        state = switchHeat(state, level);
        session.setLevel?.(level); // remembered for the days after, too
        keep();
        frame.begin(state.round); // the same round, at the other heat
      });
      choice.setAttribute('aria-pressed', String(picked));
      row.append(choice);
    });
    return row;
  }

  /** The three answer buttons for a round. */
  function choiceRow(round) {
    const row = make('div', 'mm-choices');
    for (const n of round.choices) {
      const choice = button('lw-button mm-choice', String(n), () => {
        if (state.round !== roundsAt(puzzle, state.level).indexOf(round)) return;
        state = check(state, n);
        if (!state.last.correct) {
          misses += 1;
          message.textContent = `Not quite. ${hint(round, state.tries)}`;
          wiggle(choice);
          return;
        }
        markRight(choice);
        keep();
        frame.finish(`✓ ${round.why}`, state.round, () => onDone({ status: state.status, misses, helped: 0 }));
      });
      row.append(choice);
    }
    return row;
  }

  frame.begin(state.round);
}
