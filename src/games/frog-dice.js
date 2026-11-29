// frog-dice.js: a dice game against Old Turtle, one game a day.
//
// The player and Old Turtle take 13 turns each. A turn: roll 5 dice, tap
// dice to keep them, and roll the rest again (3 rolls in all). Then pick
// one empty box on the score card. The app works out the points:
//   Top:    Ones to Sixes    add up just that number (three 4s in Fours = 12)
//           Bonus            35 more when the top boxes come to 63 or more
//   Bottom: Three Frogs      3 the same: add all 5 dice
//           Four Frogs       4 the same: add all 5 dice
//           Frog Family      3 the same and 2 the same: 25
//           Little Hop       4 in a row (like 2 3 4 5): 30
//           Big Hop          5 in a row: 40
//           Whole Pond       all 5 the same: 50
//           Lucky Lily       any dice: add all 5
// Dice that don't fit a box give it 0; filling it anyway is a choice.
//
// Old Turtle's turns are instant: it plays its whole turn as soon as the
// player fills a box, and the screen shows its dice and what it scored.
// It plays sensibly, with a little luck: now and then it stops early.
//
// At the end, the app adds up the top and the bottom of the card, and the
// player adds those two numbers for the total. A wrong total gets a hint,
// and the third shows it. Those wrong totals are the misses that rate the
// day; who wins never counts.
//
// Every die comes from the day's seed and how many dice have been rolled so
// far (`dieAt`), so a reload picks up with the same dice, and the whole game
// is plain data that can be saved.

import { createRandom, hashString } from '../seed.js';
import { make, button, shape, liveMessage, wiggle, numberPad } from '../ui.js';

export const DICE = 5;
export const ROLLS = 3; // rolls in a turn
export const MAX_TRIES = 3; // the third wrong total shows the answer
export const BONUS = 35; // added when the top boxes come to BONUS_AT or more
export const BONUS_AT = 63;
export const TURTLE = 'Old Turtle';

export const TOP = [
  { id: 'n1', name: 'Ones', rule: 'add the 1s' },
  { id: 'n2', name: 'Twos', rule: 'add the 2s' },
  { id: 'n3', name: 'Threes', rule: 'add the 3s' },
  { id: 'n4', name: 'Fours', rule: 'add the 4s' },
  { id: 'n5', name: 'Fives', rule: 'add the 5s' },
  { id: 'n6', name: 'Sixes', rule: 'add the 6s' },
];
export const BOTTOM = [
  { id: 'three', name: 'Three Frogs', rule: '3 same: add all' },
  { id: 'four', name: 'Four Frogs', rule: '4 same: add all' },
  { id: 'family', name: 'Frog Family', rule: '3 + 2 same: 25' },
  { id: 'little', name: 'Little Hop', rule: '4 in a row: 30' },
  { id: 'big', name: 'Big Hop', rule: '5 in a row: 40' },
  { id: 'pond', name: 'Whole Pond', rule: '5 same: 50' },
  { id: 'lucky', name: 'Lucky Lily', rule: 'any: add all' },
];
export const BOXES = [...TOP, ...BOTTOM];
const IDS = BOXES.map((box) => box.id);
const nameOf = (id) => BOXES.find((box) => box.id === id).name;

// ---------- Dice and points ----------

/** Die number `n` of the day: 1 to 6. The same seed and n always give the same die. */
export function dieAt(seed, n) {
  return 1 + Math.floor(createRandom(hashString(`${seed}:die:${n}`)).next() * 6);
}

/** A number from 0 to 1 for Old Turtle's luck, at the same place in the day. */
const luckAt = (seed, n) => createRandom(hashString(`${seed}:luck:${n}`)).next();

const sum = (dice) => dice.reduce((total, die) => total + die, 0);

/** How many of each number: counts[3] is how many 3s. */
function countsOf(dice) {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const die of dice) counts[die]++;
  return counts;
}

/** The number the dice have most of (the higher one on a tie), and how many. */
export function mostOf(dice) {
  const counts = countsOf(dice);
  let face = 6;
  for (let f = 6; f >= 1; f--) if (counts[f] > counts[face]) face = f;
  return { face, count: counts[face] };
}

/** The longest run of numbers in a row in the dice, as a list (like [2, 3, 4]). */
export function longestRun(dice) {
  const has = new Set(dice);
  let best = [];
  for (let start = 1; start <= 6; start++) {
    const run = [];
    for (let f = start; has.has(f); f++) run.push(f);
    if (run.length > best.length) best = run;
  }
  return best;
}

/** The points `dice` give box `id`. */
export function scoreFor(id, dice) {
  const { count } = mostOf(dice);
  const counts = countsOf(dice).filter(Boolean).sort();
  const run = longestRun(dice).length;
  if (/^n[1-6]$/.test(id)) {
    const face = Number(id[1]);
    return face * countsOf(dice)[face];
  }
  switch (id) {
    case 'three': return count >= 3 ? sum(dice) : 0;
    case 'four': return count >= 4 ? sum(dice) : 0;
    case 'family': return counts.length === 2 && counts[0] === 2 ? 25 : 0;
    case 'little': return run >= 4 ? 30 : 0;
    case 'big': return run === 5 ? 40 : 0;
    case 'pond': return count === 5 ? 50 : 0;
    case 'lucky': return sum(dice);
    default: throw new Error(`There is no box called ${id}.`);
  }
}

/** A card's totals: { top (with any bonus), bonus, bottom, total }. */
export function totalsOf(card) {
  const add = (boxes) => boxes.reduce((total, box) => total + (card[box.id] || 0), 0);
  const raw = add(TOP);
  const bonus = raw >= BONUS_AT ? BONUS : 0;
  const top = raw + bonus;
  const bottom = add(BOTTOM);
  return { raw, bonus, top, bottom, total: top + bottom };
}
const isFull = (card) => IDS.every((id) => id in card);

// ---------- The game ----------

/** Today's game: its seed (where the dice come from) and the boxes. */
export function generate(seed) {
  return { seed, boxes: [...IDS] };
}

/**
 * The start of the game. Everything is plain data, so it can be saved:
 *   cards      { you: { box: points }, turtle: { ... } }
 *   turn       'you' or 'turtle'
 *   dice       the 5 dice, or null before the turn's first roll
 *   held       which dice are kept
 *   rollsLeft  rolls left this turn
 *   n          how many dice have been rolled today (where the next comes from)
 *   status     'playing'; 'adding' when both cards are full and the player
 *              adds up the total; 'done' once that is added
 *   tries      wrong totals so far
 */
export function start() {
  return {
    cards: { you: {}, turtle: {} }, turn: 'you', dice: null, held: Array(DICE).fill(false), rollsLeft: ROLLS, n: 0,
    tries: 0, misses: 0, helped: 0, status: 'playing', last: null,
  };
}

function mustPlay(state, who) {
  if (state.status !== 'playing') throw new Error('The game is over.');
  if (state.turn !== who) throw new Error(`It isn't ${who === 'you' ? 'your' : `${TURTLE}'s`} turn.`);
}

/** Roll every die that isn't kept (all of them on the first roll). */
export function roll(state, puzzle, who = state.turn) {
  mustPlay(state, who);
  if (state.rollsLeft <= 0) throw new Error('No rolls are left this turn.');
  let n = state.n;
  const first = state.dice === null;
  const dice = Array.from({ length: DICE }, (_, i) => (!first && state.held[i] ? state.dice[i] : dieAt(puzzle.seed, n++)));
  return { ...state, dice, held: first ? Array(DICE).fill(false) : state.held, n, rollsLeft: state.rollsLeft - 1, last: { kind: 'roll', who } };
}

/** Keep die `i`, or let it go. */
export function toggleHold(state, i) {
  mustPlay(state, 'you');
  if (!state.dice || state.rollsLeft <= 0) return state;
  const held = state.held.map((keep, j) => (j === i ? !keep : keep));
  return { ...state, held, last: { kind: 'hold', who: 'you' } };
}

/** Put the dice's points in box `id` for `who`, and hand the dice over. */
function fill(state, who, id) {
  if (!state.dice) throw new Error('Roll first.');
  if (id in state.cards[who]) throw new Error(`${nameOf(id)} is already filled.`);
  const points = scoreFor(id, state.dice);
  const cards = { ...state.cards, [who]: { ...state.cards[who], [id]: points } };
  const done = isFull(cards.you) && isFull(cards.turtle);
  return {
    ...state, cards, turn: who === 'you' ? 'turtle' : 'you', dice: null, held: Array(DICE).fill(false),
    rollsLeft: ROLLS, status: done ? 'adding' : 'playing', last: { kind: 'fill', who, box: id, points, dice: state.dice },
  };
}

/** The player fills box `id` with the dice's points. */
export function choose(state, id) {
  mustPlay(state, 'you');
  return fill(state, 'you', id);
}

/** The two numbers the player adds at the end: the top and the bottom of their card. */
export const sumParts = (state) => {
  const { top, bottom } = totalsOf(state.cards.you);
  return [top, bottom];
};

/**
 * Judge the total the player typed at the end. Right ends the game; a miss
 * stays, unless it is the third, which shows the total and ends the game.
 * state.last is { kind: 'answer', correct, shown, total }.
 */
export function check(state, answer) {
  if (state.status !== 'adding') throw new Error('The cards are not full yet.');
  const total = totalsOf(state.cards.you).total;
  const correct = answer === total;
  const tries = correct ? state.tries : state.tries + 1;
  const shown = !correct && tries >= MAX_TRIES;
  const last = { kind: 'answer', correct, shown, total };
  return {
    ...state, tries, misses: state.misses + (correct ? 0 : 1), helped: state.helped + (shown ? 1 : 0),
    status: correct || shown ? 'done' : 'adding', last,
  };
}

/** Who won, once the cards are full: 'you', 'turtle', or null (a tie). */
export function winner(state) {
  const you = totalsOf(state.cards.you).total;
  const turtle = totalsOf(state.cards.turtle).total;
  return you > turtle ? 'you' : turtle > you ? 'turtle' : null;
}

// ---------- Old Turtle ----------

// When no box is worth points, Old Turtle gives a 0 to the box it will miss least.
const GIVE_UP_ORDER = ['n1', 'pond', 'big', 'n2', 'four', 'little', 'family', 'n3', 'three', 'n4', 'n5', 'n6', 'lucky'];

/**
 * What a sensible player does now with `dice`, `rollsLeft` rolls left, and
 * `card` filled so far: { box } to fill a box, or { hold } (which dice to
 * keep) to roll again. `luck` (0 to 1) sometimes makes it stop early.
 */
export function plan(dice, rollsLeft, card, luck = 1) {
  const empty = IDS.filter((id) => !(id in card));
  const points = (id) => scoreFor(id, dice);
  const { face, count } = mostOf(dice);
  const run = longestRun(dice);
  // How good a box is now: its points, plus a little for top boxes with 3 or
  // more (they help toward the bonus), less for Lucky Lily (a spare for later).
  const worth = (id) => {
    if (/^n/.test(id)) return points(id) + (countsOf(dice)[Number(id[1])] >= 3 ? 10 : 0);
    if (id === 'lucky') return points(id) - 12;
    return points(id);
  };
  const best = () => {
    const top = Math.max(...empty.map(worth));
    const pick = empty.find((id) => worth(id) === top);
    return points(pick) > 0 ? pick : GIVE_UP_ORDER.find((id) => empty.includes(id) && points(id) === 0) || pick;
  };
  // Big wins are taken at once.
  const take = ['pond', 'big', 'family'].find((id) => empty.includes(id) && points(id) > 0)
    || (empty.includes('little') && points('little') > 0 && (!empty.includes('big') || rollsLeft === 0) ? 'little' : null)
    || (count >= 4 && empty.includes(`n${face}`) && face >= 3 ? `n${face}` : null);
  if (take) return { box: take };
  if (rollsLeft <= 0) return { box: best() };
  if (luck < 0.35 && empty.some((id) => worth(id) >= 10)) return { box: best() }; // stops early, just for luck
  let hold;
  const wantsRun = (empty.includes('little') || empty.includes('big')) && count <= 2 && run.length >= 3;
  if (wantsRun) {
    const keep = new Set(run);
    hold = dice.map((die) => keep.delete(die)); // one of each number in the run
  } else if (count >= 2) {
    hold = dice.map((die) => die === face);
  } else {
    hold = dice.map((die) => die >= 5 && die === Math.max(...dice)); // keep a high die
  }
  if (hold.every(Boolean)) return { box: best() };
  return { hold };
}

/**
 * One step of Old Turtle's turn: roll, keep some and roll again, or fill a
 * box. state.last says which: { kind: 'roll' }, { kind: 'reroll' }, or
 * { kind: 'fill', box, points, dice }.
 */
export function turtleStep(state, puzzle) {
  mustPlay(state, 'turtle');
  if (!state.dice) return roll(state, puzzle, 'turtle');
  const move = plan(state.dice, state.rollsLeft, state.cards.turtle, luckAt(puzzle.seed, state.n));
  if (move.box) return fill(state, 'turtle', move.box);
  return { ...roll({ ...state, held: move.hold }, puzzle, 'turtle'), last: { kind: 'reroll', who: 'turtle' } };
}

/** Old Turtle's whole turn, at once. state.last is its fill. */
export function turtleTurn(state, puzzle) {
  let next = state;
  for (let step = 0; next.turn === 'turtle' && next.status === 'playing' && step < 10; step++) next = turtleStep(next, puzzle);
  return next;
}

/**
 * Play a whole game with both sides using `plan`, then add the total
 * right. The tests and verify use it to see that a game always ends.
 */
export function playGame(puzzle) {
  let state = start();
  for (let step = 0; state.status === 'playing' && step < 1000; step++) {
    if (state.turn === 'turtle') state = turtleTurn(state, puzzle);
    else if (!state.dice) state = roll(state, puzzle);
    else {
      const move = plan(state.dice, state.rollsLeft, state.cards.you);
      state = move.box ? choose(state, move.box) : roll({ ...state, held: move.hold }, puzzle);
    }
  }
  if (state.status === 'adding') state = check(state, totalsOf(state.cards.you).total);
  return state;
}

/** Confirm a game is valid and can be played to the end. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [];
  if (!Number.isInteger(puzzle.seed)) problems.push('the seed is not a whole number');
  if (JSON.stringify(puzzle.boxes) !== JSON.stringify(IDS)) problems.push('the boxes are not the 13 boxes');
  for (let n = 0; n < 200 && !problems.length; n++) {
    const die = dieAt(puzzle.seed, n);
    if (!(die >= 1 && die <= 6 && Number.isInteger(die))) problems.push(`die ${n} is ${die}`);
  }
  if (!problems.length) {
    const end = playGame(puzzle);
    if (end.status !== 'done') problems.push('a game did not end');
    if (!isFull(end.cards.you) || !isFull(end.cards.turtle)) problems.push('a card is not full at the end');
  }
  return { ok: problems.length === 0, problems };
}

/** A hint after a wrong total (`tries` wrong so far), or, once shown, the total. */
export function hintFor([top, bottom], tries) {
  const total = top + bottom;
  const tens = Math.floor(bottom / 10) * 10;
  if (tries === 1) return `Not quite. Try ${top} + ${tens} first, then add ${bottom - tens}.`;
  if (tries === 2) return `Not quite. ${top} + ${tens} = ${top + tens}. Now add ${bottom - tens}.`;
  return `It's ${total}: ${top} + ${tens} = ${top + tens}, and ${bottom - tens} more is ${total}.`;
}

// ---------- The screen ----------

// Where the dots go on a die, on a 3 by 3 grid: [column, row], 0 to 2.
const PIPS = {
  1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};
const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six'];

/** A die's face as a drawing: its dots. */
function dieArt(value) {
  const svg = shape('svg', { viewBox: '0 0 30 30', class: 'fd-pips', 'aria-hidden': 'true' });
  for (const [c, r] of PIPS[value] || []) svg.append(shape('circle', { cx: 7 + c * 8, cy: 7 + r * 8, r: 2.8 }));
  return svg;
}

/**
 * Draw the game inside `container`. Calls onDone({ status, misses, helped })
 * once, when "All done" is pressed after the game: misses is the wrong
 * totals typed at the end; helped is 1 if the total was shown.
 */
export function render(container, puzzle, onDone, session = {}) {
  let state = start();
  // Pick up where a half-done game left off (see "Half-done puzzles" in src/app.js).
  if (session.saved) {
    const saved = session.saved;
    if (!saved.cards?.you || !saved.cards?.turtle || !Array.isArray(saved.held)) throw new Error('Not a saved game.');
    state = { ...state, ...saved, last: null };
  }
  const keep = () => session.save?.({ ...state, last: null });
  let ghost = null; // the dice of the turn just finished, shown faded
  let askZero = null; // a box tapped once that the dice would give 0
  let finished = false; // "All done" was pressed

  container.replaceChildren();
  container.className = 'game fd';
  const diceRow = make('div', 'fd-dice');
  const dieButtons = Array.from({ length: DICE }, (_, i) => diceRow.appendChild(button('fd-die', '', () => tapDie(i))));
  for (const node of dieButtons) node.addEventListener('animationend', () => node.classList.remove('fd-spin'));
  const message = liveMessage('fd-message', '');
  const rollButton = button('button fd-roll', 'Roll', tapRoll);
  const doneButton = button('button next-button fd-next', 'All done ✓', tapDone);

  // Adding the total at the end.
  const adding = make('div', 'fd-adding');
  const question = make('p', 'fd-question');
  const entry = make('p', 'fd-entry');
  const pad = numberPad(container, {
    maxDigits: 3,
    canType: () => state.status === 'adding',
    onType() { drawEntry(); },
    onCheck: submit,
  }, 'fd-pad');
  adding.append(question, entry, pad.node);

  // The score card: the top boxes on the left, the bottom boxes on the right.
  const card = make('div', 'fd-card');
  const boxButtons = {};
  const column = (boxes, extra) => {
    const node = make('div', 'fd-column');
    const head = make('div', 'fd-head');
    head.append(make('span', '', ''), make('span', '', 'You'), make('span', '', '🐢'));
    node.append(head);
    for (const box of boxes) {
      const row = button('fd-box', '', () => tapBox(box.id));
      row.dataset.box = box.id;
      boxButtons[box.id] = row;
      node.append(row);
    }
    if (extra) node.append(extra);
    return node;
  };
  const bonusRow = make('div', 'fd-box fd-bonus');
  card.append(column(TOP, bonusRow), column(BOTTOM));
  container.append(diceRow, message, rollButton, doneButton, adding, card);

  const drawEntry = () => { entry.textContent = pad.typed || '?'; };

  function tapRoll() {
    if (state.turn !== 'you' || state.status !== 'playing' || state.rollsLeft <= 0) return;
    const rolled = state.dice ? state.held.map((kept) => !kept) : Array(DICE).fill(true);
    state = roll(state, puzzle);
    askZero = null;
    ghost = null;
    keep();
    draw(state.rollsLeft ? 'Tap dice to keep them, then roll again. Or pick a box.' : 'No rolls left. Pick a box.');
    spin(rolled);
  }

  function tapDie(i) {
    if (state.turn !== 'you' || state.status !== 'playing' || !state.dice || state.rollsLeft <= 0) return;
    state = toggleHold(state, i);
    keep();
    draw(state.held.some(Boolean) ? 'Kept dice stay on their lily pads. Roll the rest!' : 'Tap dice to keep them.');
  }

  function tapBox(id) {
    if (state.turn !== 'you' || state.status !== 'playing' || !state.dice || id in state.cards.you) return;
    const points = scoreFor(id, state.dice);
    if (points === 0 && askZero !== id) {
      askZero = id;
      draw(`These dice give ${nameOf(id)} 0. Tap it again to use it, or pick another box.`);
      return;
    }
    askZero = null;
    ghost = state.dice;
    state = choose(state, id);
    const mine = `You got ${points} in ${nameOf(id)}.`;
    if (state.status !== 'playing') return endOfCards(mine);
    // Old Turtle's turn, all at once.
    state = turtleTurn(state, puzzle);
    keep();
    const { last } = state;
    ghost = last.dice;
    const theirs = `🐢 got ${last.points} in ${nameOf(last.box)}.`;
    if (state.status !== 'playing') endOfCards(`${mine} ${theirs}`);
    else draw(`${mine} ${theirs}`);
    spin(Array(DICE).fill(true)); // Old Turtle's dice tumble in
  }

  /** Spin the dice that were just rolled (`which[i]` is true for die i). */
  function spin(which) {
    dieButtons.forEach((node, i) => {
      if (!which[i]) return;
      node.classList.remove('fd-spin');
      void node.offsetWidth; // makes the browser notice, so the spin plays again
      node.classList.add('fd-spin');
    });
  }

  /** Both cards are full: the player adds up the total. */
  function endOfCards(text) {
    keep();
    pad.set('');
    draw(`${text} Now add up your card!`);
  }

  function submit() {
    if (state.status !== 'adding') return;
    if (pad.typed === '') return draw('Type your total, then press Check.');
    state = check(state, Number(pad.typed));
    pad.set('');
    keep();
    const parts = sumParts(state);
    if (state.status === 'adding') {
      draw(hintFor(parts, state.tries));
      wiggle(entry);
      return;
    }
    const lead = state.last.correct ? `✓ Yes! Your total is ${state.last.total}.` : hintFor(parts, MAX_TRIES);
    draw(`${lead} ${result()}`);
  }

  /** Who won, in words. */
  function result() {
    const you = totalsOf(state.cards.you).total;
    const turtle = totalsOf(state.cards.turtle).total;
    const champ = winner(state);
    return champ === 'you' ? `You win, ${you} to ${turtle}! 🎉`
      : champ === 'turtle' ? `${TURTLE} wins this time, ${turtle} to ${you}. Good game!`
        : `It's a tie, ${you} to ${turtle}!`;
  }

  function tapDone() {
    if (state.status !== 'done') return;
    if (finished) { location.hash = ''; return; } // after the gift: back to the puzzles
    finished = true;
    pad.stop();
    container.classList.add('finished');
    draw(message.textContent);
    onDone({ status: 'won', misses: state.misses, helped: state.helped });
  }

  /** Draw everything from the state, with `text` in the message line. */
  function draw(text) {
    const playing = state.status === 'playing';
    const you = state.turn === 'you' && playing;
    message.textContent = text;

    // The dice: blank before the first roll; the last turn's dice stay, faded,
    // until the player rolls; kept ones sit on a lily pad.
    const faded = !state.dice && ghost;
    dieButtons.forEach((node, i) => {
      const value = state.dice ? state.dice[i] : 0;
      const held = Boolean(state.dice) && state.held[i];
      node.replaceChildren(dieArt(value || (faded ? ghost[i] : 0)));
      node.dataset.value = value || '';
      const spinning = node.classList.contains('fd-spin'); // a spin keeps going when the screen is drawn again
      node.className = 'fd-die' + (value ? '' : faded ? ' fd-die-faded' : ' fd-die-blank') + (held ? ' fd-held' : '') + (spinning ? ' fd-spin' : '');
      node.setAttribute('aria-label', value ? `Die ${i + 1}: ${WORDS[value]}${held ? ', kept' : ''}` : `Die ${i + 1}: not rolled yet`);
      node.setAttribute('aria-pressed', String(held));
      node.disabled = !you || !state.dice || state.rollsLeft <= 0;
    });

    rollButton.hidden = !playing;
    rollButton.disabled = state.rollsLeft <= 0;
    rollButton.textContent = state.dice === null ? 'Roll' : state.rollsLeft > 0 ? `Roll again (${state.rollsLeft} left)` : 'No rolls left';
    doneButton.hidden = state.status !== 'done';
    doneButton.textContent = finished ? '← Back to puzzles' : 'All done ✓';

    // At the end, the number pad takes the card's place until the total is added.
    const addingNow = state.status === 'adding';
    adding.hidden = !addingNow;
    card.hidden = addingNow;
    if (addingNow) {
      const [top, bottom] = sumParts(state);
      question.textContent = `Top ${top} + bottom ${bottom} = ?`;
      drawEntry();
    }

    // The score card: both players' points in each box. An open box shows
    // what the dice would give it, so the player can compare.
    for (const box of BOXES) {
      const node = boxButtons[box.id];
      const mine = state.cards.you[box.id];
      const theirs = state.cards.turtle[box.id];
      const open = mine === undefined;
      const canPick = you && Boolean(state.dice) && open;
      const could = canPick ? scoreFor(box.id, state.dice) : null;
      const label = make('span', 'fd-box-label');
      label.append(make('span', 'fd-box-name', box.name), make('span', 'fd-box-rule', box.rule));
      node.replaceChildren(label, make('b', 'fd-you', open ? (canPick ? `+${could}` : '–') : String(mine)), make('span', 'fd-them', theirs ?? '–'));
      node.className = 'fd-box' + (open ? '' : ' fd-box-filled') + (canPick ? ' fd-box-open' : '')
        + (canPick && could === 0 ? ' fd-box-zero' : '') + (askZero === box.id ? ' fd-box-ask' : '');
      node.disabled = !canPick;
      node.setAttribute('aria-label', `${box.name}, ${box.rule}. You: ${open ? (canPick ? `would get ${could}` : 'empty') : mine}. ${TURTLE}: ${theirs ?? 'empty'}.`);
    }
    // The bonus row: each top so far (toward 63), then the bonus once it's earned.
    const bonusText = (card) => {
      const { raw, bonus } = totalsOf(card);
      return bonus ? `+${bonus}` : TOP.every((box) => box.id in card) ? '0' : String(raw);
    };
    const label = make('span', 'fd-box-label');
    label.append(make('span', 'fd-box-name', 'Bonus'), make('span', 'fd-box-rule', `${BONUS_AT} on top: +${BONUS}`));
    bonusRow.replaceChildren(label, make('b', 'fd-you', bonusText(state.cards.you)), make('span', 'fd-them', bonusText(state.cards.turtle)));
    bonusRow.setAttribute('aria-label', `Bonus: ${BONUS} more when the top comes to ${BONUS_AT}. Top so far, you: ${totalsOf(state.cards.you).raw}. ${TURTLE}: ${totalsOf(state.cards.turtle).raw}.`);
  }

  // Start (or pick up) the game.
  if (state.status === 'done') draw(result());
  else if (state.status === 'adding') draw('The cards are full! Add your top and bottom.');
  else if (state.turn === 'turtle') {
    // Saved between the player's box and Old Turtle's turn: play it now.
    state = turtleTurn(state, puzzle);
    keep();
    if (state.status === 'adding') draw('The cards are full! Add your top and bottom.');
    else draw('Your turn! Tap Roll.');
  } else if (state.dice) {
    draw(state.rollsLeft ? 'Tap dice to keep them, then roll again. Or pick a box.' : 'No rolls left. Pick a box.');
  } else {
    draw(Object.keys(state.cards.you).length ? 'Your turn! Tap Roll.' : `You play ${TURTLE}. You go first. Tap Roll!`);
  }
}
