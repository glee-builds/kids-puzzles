// frog-dice.js: a dice game against Old Turtle, one game a day.
//
// The player and Old Turtle take 6 turns each (about 2 to 3 minutes). A turn: roll 5
// dice, tap dice to keep them, and roll the rest again (3 rolls in all).
// Then pick one empty box on the score card and fill it in:
//   Big Splash    any dice: add all 5
//   Three Frogs   3 the same: 3 × that number
//   Four Frogs    4 the same: 4 × that number
//   Frog Family   3 the same and 2 the same: add all 5
//   Hop Path      4 in a row (like 2 3 4 5): 20 points
//   Whole Pond    all 5 the same: 50 points
// Dice that don't fit a box give it 0; filling it anyway is a choice.
//
// The math is the player's: for the first four boxes the player types the
// points on the number pad. A wrong total gets a hint ("Count by 4s"), and
// the third miss shows it. Wrong totals are the misses that rate the day;
// who wins never counts.
//
// The game ends when both cards are full; the bigger total wins (or it's a
// tie). Old Turtle plays sensibly, with a little luck: now and then it stops
// early instead of rolling again.
//
// Every die comes from the day's seed and how many dice have been rolled so
// far (`dieAt`), so a reload picks up with the same dice, and the whole game
// is plain data that can be saved.

import { createRandom, hashString } from '../seed.js';
import { make, button, shape, liveMessage, wiggle, numberPad } from '../ui.js';

export const DICE = 5;
export const ROLLS = 3; // rolls in a turn
export const MAX_TRIES = 3; // the third wrong total shows the answer
export const TURTLE = 'Old Turtle';

export const BOXES = [
  { id: 'splash', name: 'Big Splash', rule: 'Add all 5 dice' },
  { id: 'three', name: 'Three Frogs', rule: '3 the same, times 3' },
  { id: 'four', name: 'Four Frogs', rule: '4 the same, times 4' },
  { id: 'family', name: 'Frog Family', rule: '3 same + 2 same: add' },
  { id: 'path', name: 'Hop Path', rule: '4 in a row: 20' },
  { id: 'pond', name: 'Whole Pond', rule: 'All 5 the same: 50' },
];
const IDS = BOXES.map((box) => box.id);
const nameOf = (id) => BOXES.find((box) => box.id === id).name;
/** The boxes whose points the player types in. (Hop Path and Whole Pond are fixed points.) */
export const TYPED = ['splash', 'three', 'four', 'family'];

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
  const { face, count } = mostOf(dice);
  const counts = countsOf(dice).filter(Boolean).sort();
  switch (id) {
    case 'splash': return sum(dice);
    case 'three': return count >= 3 ? 3 * face : 0;
    case 'four': return count >= 4 ? 4 * face : 0;
    case 'family': return count === 5 || (counts.length === 2 && counts[0] === 2) ? sum(dice) : 0;
    case 'path': return longestRun(dice).length >= 4 ? 20 : 0;
    case 'pond': return count === 5 ? 50 : 0;
    default: throw new Error(`There is no box called ${id}.`);
  }
}

/** A card's total points. */
export const total = (card) => Object.values(card).reduce((a, b) => a + b, 0);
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
 *   pending    the box the player is typing points for, or null
 *   tries      wrong totals for that box so far
 *   status     'playing', or 'done' when both cards are full
 *   result     at the end, the totals: { you, turtle }
 */
export function start() {
  return {
    cards: { you: {}, turtle: {} }, turn: 'you', dice: null, held: Array(DICE).fill(false), rollsLeft: ROLLS, n: 0,
    pending: null, tries: 0, misses: 0, helped: 0, status: 'playing', result: null, last: null,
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
  if (state.pending) throw new Error('Finish the box first.');
  let n = state.n;
  const first = state.dice === null;
  const dice = Array.from({ length: DICE }, (_, i) => (!first && state.held[i] ? state.dice[i] : dieAt(puzzle.seed, n++)));
  return { ...state, dice, held: first ? Array(DICE).fill(false) : state.held, n, rollsLeft: state.rollsLeft - 1, last: { kind: 'roll', who } };
}

/** Keep die `i`, or let it go. */
export function toggleHold(state, i) {
  mustPlay(state, 'you');
  if (!state.dice || state.pending || state.rollsLeft <= 0) return state;
  const held = state.held.map((keep, j) => (j === i ? !keep : keep));
  return { ...state, held, last: { kind: 'hold', who: 'you' } };
}

/** Put the dice's points in box `id` for `who`, and hand the dice over. */
function fill(state, who, id) {
  const points = scoreFor(id, state.dice);
  const cards = { ...state.cards, [who]: { ...state.cards[who], [id]: points } };
  let next = {
    ...state, cards, turn: who === 'you' ? 'turtle' : 'you', dice: null, held: Array(DICE).fill(false),
    rollsLeft: ROLLS, pending: null, tries: 0, last: { kind: 'fill', who, box: id, points },
  };
  if (isFull(cards.you) && isFull(cards.turtle)) {
    next = { ...next, status: 'done', result: { you: total(cards.you), turtle: total(cards.turtle) } };
  }
  return next;
}

/** Who won, once the game is over: 'you', 'turtle', or null (a tie). */
export function winner(state) {
  const { you, turtle } = state.result;
  return you > turtle ? 'you' : turtle > you ? 'turtle' : null;
}

/**
 * The player picks box `id`. Hop Path, Whole Pond, and any box the dice
 * give 0 are filled at once; the others wait for the player to type the points.
 */
export function choose(state, id) {
  mustPlay(state, 'you');
  if (!state.dice) throw new Error('Roll first.');
  if (id in state.cards.you) throw new Error(`${nameOf(id)} is already filled.`);
  if (TYPED.includes(id) && scoreFor(id, state.dice) > 0) return { ...state, pending: id, tries: 0, last: { kind: 'choose', who: 'you', box: id } };
  return fill(state, 'you', id);
}

/** Pick a different box instead of the one being typed. */
export function unchoose(state) {
  return { ...state, pending: null, tries: 0, last: null };
}

/**
 * Judge the points the player typed for the chosen box. Right fills it in;
 * a miss stays, unless it is the third, which shows the points and fills
 * it in. state.last is { kind: 'answer', correct, shown, box, points }.
 */
export function check(state, answer) {
  mustPlay(state, 'you');
  if (!state.pending) throw new Error('Pick a box first.');
  const id = state.pending;
  const points = scoreFor(id, state.dice);
  const correct = answer === points;
  const tries = correct ? state.tries : state.tries + 1;
  const misses = state.misses + (correct ? 0 : 1);
  const shown = !correct && tries >= MAX_TRIES;
  if (!correct && !shown) return { ...state, tries, misses, last: { kind: 'answer', correct, shown, box: id, points } };
  const next = fill({ ...state, misses, helped: state.helped + (shown ? 1 : 0) }, 'you', id);
  return { ...next, last: { ...next.last, kind: 'answer', correct, shown } };
}

// ---------- Old Turtle ----------

// When no box is worth points, Old Turtle gives a 0 to the hardest box left.
const GIVE_UP_ORDER = ['pond', 'four', 'path', 'family', 'three', 'splash'];

/**
 * What a sensible player does now with `dice`, `rollsLeft` rolls left, and
 * `card` filled so far: { box } to fill a box, or { hold } (which dice to
 * keep) to roll again. `luck` (0 to 1) sometimes makes it stop early.
 */
export function plan(dice, rollsLeft, card, luck = 1) {
  const empty = IDS.filter((id) => !(id in card));
  const points = (id) => scoreFor(id, dice);
  const { face, count } = mostOf(dice);
  const great = {
    pond: points('pond') > 0, path: points('path') > 0, family: points('family') > 0, four: points('four') > 0,
    three: points('three') > 0 && face >= 4, splash: sum(dice) >= 24,
  };
  const take = ['pond', 'path', 'family', 'four', 'three', 'splash'].find((id) => empty.includes(id) && great[id]);
  if (take) return { box: take };
  const best = () => {
    const top = Math.max(...empty.map(points));
    return top > 0 ? empty.find((id) => points(id) === top) : GIVE_UP_ORDER.find((id) => empty.includes(id));
  };
  if (rollsLeft <= 0) return { box: best() };
  if (luck < 0.2 && empty.some((id) => points(id) > 0)) return { box: best() }; // stops early, just for luck
  const run = longestRun(dice);
  let hold;
  if (empty.includes('path') && count <= 2 && run.length >= 3) {
    const keep = new Set(run);
    hold = dice.map((die) => keep.delete(die)); // one of each number in the run
  } else {
    hold = dice.map((die) => count >= 2 && die === face);
  }
  if (hold.every(Boolean)) return { box: best() };
  return { hold };
}

/**
 * One step of Old Turtle's turn: roll, keep some and roll again, or fill a
 * box. state.last says which: { kind: 'roll' }, { kind: 'reroll', kept }, or
 * { kind: 'fill', box, points }.
 */
export function turtleStep(state, puzzle) {
  mustPlay(state, 'turtle');
  if (!state.dice) return roll(state, puzzle, 'turtle');
  const move = plan(state.dice, state.rollsLeft, state.cards.turtle, luckAt(puzzle.seed, state.n));
  if (move.box) return fill(state, 'turtle', move.box);
  const kept = state.dice.filter((_, i) => move.hold[i]);
  const next = roll({ ...state, held: move.hold }, puzzle, 'turtle');
  return { ...next, last: { kind: 'reroll', who: 'turtle', kept } };
}

/** A whole turn for Old Turtle, step by step to the end. */
export function turtleTurn(state, puzzle) {
  let next = state;
  for (let step = 0; next.turn === 'turtle' && next.status === 'playing' && step < 10; step++) next = turtleStep(next, puzzle);
  return next;
}

/**
 * Play a whole game with both sides using `plan` and typing every total
 * right. The tests and verify use it to see that a game always ends.
 */
export function playGame(puzzle) {
  let state = start();
  for (let step = 0; state.status === 'playing' && step < 1000; step++) {
    if (state.turn === 'turtle') state = turtleStep(state, puzzle);
    else if (!state.dice) state = roll(state, puzzle);
    else if (state.pending) state = check(state, scoreFor(state.pending, state.dice));
    else {
      const move = plan(state.dice, state.rollsLeft, state.cards.you);
      if (move.box) state = choose(state, move.box);
      else state = roll({ ...state, held: move.hold }, puzzle);
    }
  }
  return state;
}

/** Confirm a game is valid and can be played to the end. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [];
  if (!Number.isInteger(puzzle.seed)) problems.push('the seed is not a whole number');
  if (JSON.stringify(puzzle.boxes) !== JSON.stringify(IDS)) problems.push('the boxes are not the 6 boxes');
  for (let n = 0; n < 200; n++) {
    const die = dieAt(puzzle.seed, n);
    if (!(die >= 1 && die <= 6 && Number.isInteger(die))) { problems.push(`die ${n} is ${die}`); break; }
  }
  if (!problems.length) {
    const end = playGame(puzzle);
    if (end.status !== 'done') problems.push('a game did not end');
    else if (end.result.you !== total(end.cards.you) || end.result.turtle !== total(end.cards.turtle)) problems.push('the totals are wrong');
  }
  return { ok: problems.length === 0, problems };
}

// ---------- Hints ----------

/** The dice joined for adding: "5 + 3 + 6 + 2 + 2". */
const sumLine = (dice) => dice.join(' + ');

/** Counting on, one die at a time: "5, 8, 14, 16, 18". */
const countOn = (dice) => dice.map((_, i) => sum(dice.slice(0, i + 1))).join(', ');

/** Counting by the number the dice have 3 or 4 of: "4, 8, 12". */
const countBy = (face, times) => Array.from({ length: times }, (_, i) => face * (i + 1)).join(', ');

/** The question above the number pad for box `id`. */
export function questionFor(id, dice) {
  const { face } = mostOf(dice);
  if (id === 'three') return `Three ${face}s: 3 × ${face} = ?`;
  if (id === 'four') return `Four ${face}s: 4 × ${face} = ?`;
  return `${sumLine(dice)} = ?`;
}

/** A hint after a wrong total (`tries` wrong so far), or, once shown, the way to the answer. */
export function hintFor(id, dice, tries) {
  const { face } = mostOf(dice);
  const times = id === 'three' ? 3 : id === 'four' ? 4 : 0;
  if (times) {
    if (tries === 1) return `Not quite. Count by ${face}s, ${times} times.`;
    if (tries === 2) return `Not quite. Count by ${face}s: ${countBy(face, times - 1)}, …`;
    return `It's ${times * face}: ${countBy(face, times)}.`;
  }
  if (tries === 1) return 'Not quite. Add them again, one die at a time.';
  if (tries === 2) return `Not quite. Count on: ${countOn(dice.slice(0, 3))}, …`;
  return `It's ${sum(dice)}: ${countOn(dice)}.`;
}

// ---------- The screen ----------

// Where the dots go on a die, on a 3 by 3 grid: [column, row], 0 to 2.
const PIPS = {
  1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};
const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
const CHEERS = ['✓ Great adding!', '✓ Yes!', '✓ You got it!', '✓ Nice math!'];
const STEP_MS = 900; // how long each of Old Turtle's moves stays on screen

/** A die's face as a drawing: its dots. */
function dieArt(value) {
  const svg = shape('svg', { viewBox: '0 0 30 30', class: 'fd-pips', 'aria-hidden': 'true' });
  for (const [c, r] of PIPS[value] || []) svg.append(shape('circle', { cx: 7 + c * 8, cy: 7 + r * 8, r: 2.8 }));
  return svg;
}

/**
 * Draw the game inside `container`. Calls onDone({ status, misses, helped })
 * once, when "All done" is pressed after the game: misses is the wrong
 * totals typed; helped is the totals that were shown.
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
  // A new draw of this screen (opening it again) stops the old one's turtle.
  const run = String(Math.random());
  container.dataset.fdRun = run;
  const live = () => container.dataset.fdRun === run;
  let timer = null;
  let ghost = null; // the dice of the turn just finished
  let askZero = null; // a box tapped once that the dice would give 0
  let finished = false; // "All done" was pressed

  container.replaceChildren();
  container.className = 'game fd';
  const diceRow = make('div', 'fd-dice');
  const dieButtons = Array.from({ length: DICE }, (_, i) => diceRow.appendChild(button('fd-die', '', () => tapDie(i))));
  const message = liveMessage('fd-message', '');
  const controls = make('div', 'fd-controls');
  const rollButton = button('button fd-roll', 'Roll', tapRoll);
  const hurryButton = button('button fd-hurry', `Hurry up, ${TURTLE}! ⏩`, hurry);
  const nextButton = button('button next-button fd-next', 'All done ✓', tapDone);
  controls.append(rollButton, hurryButton, nextButton);

  const typing = make('div', 'fd-typing');
  const question = make('p', 'fd-question');
  const entryRow = make('div', 'fd-entry-row');
  const entry = make('p', 'fd-entry');
  const otherButton = button('fd-other', '← Other box', () => { state = unchoose(state); keep(); draw('Pick a box.'); });
  entryRow.append(entry, otherButton);
  const pad = numberPad(container, {
    maxDigits: 2,
    canType: () => Boolean(state.pending),
    onType() { drawEntry(); },
    onCheck: submit,
  }, 'fd-pad');
  typing.append(question, entryRow, pad.node);

  const card = make('div', 'fd-card');
  const boxButtons = Object.fromEntries(BOXES.map((box) => {
    const node = button('fd-box', '', () => tapBox(box.id));
    node.dataset.box = box.id;
    card.append(node);
    return [box.id, node];
  }));
  const totals = make('p', 'fd-totals');
  container.append(diceRow, message, controls, typing, card, totals);

  const drawEntry = () => { entry.textContent = pad.typed || '?'; };

  function tapRoll() {
    if (state.turn !== 'you' || state.status !== 'playing' || state.pending || state.rollsLeft <= 0) return;
    state = roll(state, puzzle);
    askZero = null;
    ghost = null;
    keep();
    const left = state.rollsLeft;
    draw(left ? 'Tap dice to keep them, then roll again. Or pick a box.' : 'No rolls left. Pick a box.');
  }

  function tapDie(i) {
    if (state.turn !== 'you' || !state.dice || state.pending || state.rollsLeft <= 0) return;
    state = toggleHold(state, i);
    keep();
    draw(state.held.some(Boolean) ? 'Kept dice stay on their lily pads. Roll the rest!' : 'Tap dice to keep them.');
  }

  function tapBox(id) {
    if (state.turn !== 'you' || !state.dice || state.pending || state.status !== 'playing' || id in state.cards.you) return;
    const points = scoreFor(id, state.dice);
    if (points === 0 && askZero !== id) {
      askZero = id;
      draw(`These dice give ${nameOf(id)} 0. Tap it again to use it, or pick another box.`);
      return;
    }
    askZero = null;
    const dice = state.dice;
    state = choose(state, id);
    keep();
    if (state.pending) {
      pad.set('');
      draw(`How many points for ${nameOf(id)}?`);
    } else {
      afterFill(points ? `${nameOf(id)}! That's ${points} points.` : `${nameOf(id)} gets 0. That keeps your other boxes free.`, dice);
    }
  }

  function submit() {
    if (!state.pending) return;
    if (pad.typed === '') return draw('Type the points, then press Check.');
    const id = state.pending;
    const dice = state.dice;
    state = check(state, Number(pad.typed));
    pad.set('');
    const { correct, shown, points } = state.last;
    if (!correct && !shown) {
      keep();
      draw(hintFor(id, dice, state.tries));
      wiggle(entry);
      return;
    }
    afterFill(correct ? `${CHEERS[state.n % CHEERS.length]} ${nameOf(id)}: ${points} points.` : `${hintFor(id, dice, MAX_TRIES)} ${nameOf(id)} gets ${points}.`, dice);
  }

  /** The player filled a box: Old Turtle's turn comes next (or the game is over). */
  function afterFill(text, dice) {
    ghost = dice;
    keep();
    if (state.status === 'done') return showGameOver(text);
    draw(`${text} Now it's ${TURTLE}'s turn.`);
    timer = setTimeout(turtleGo, STEP_MS + 300);
  }

  function turtleGo() {
    timer = null;
    if (!live() || state.turn !== 'turtle' || state.status !== 'playing') return;
    const before = state.dice;
    state = turtleStep(state, puzzle);
    keep();
    const { last } = state;
    if (last.kind === 'fill') {
      ghost = before; // Old Turtle's dice stay on screen, faded, until the player rolls
      const said = last.points ? `${TURTLE} fills ${nameOf(last.box)}: ${last.points} points.` : `${TURTLE} gives ${nameOf(last.box)} a 0.`;
      if (state.status === 'done') return showGameOver(said);
      draw(`${said} Your turn! Tap Roll.`);
      return;
    }
    draw(last.kind === 'roll' ? `${TURTLE} rolls.` : last.kept.length ? `${TURTLE} keeps ${keptWords(last.kept)} and rolls again.` : `${TURTLE} rolls them all again.`);
    timer = setTimeout(turtleGo, STEP_MS);
  }

  /** Finish Old Turtle's turn at once. */
  function hurry() {
    if (state.turn !== 'turtle' || state.status !== 'playing') return;
    clearTimeout(timer);
    timer = null;
    for (let step = 0; state.turn === 'turtle' && state.status === 'playing' && step < 10; step++) {
      ghost = state.dice;
      state = turtleStep(state, puzzle);
    }
    keep();
    const { last } = state;
    const said = last.points ? `${TURTLE} filled ${nameOf(last.box)}: ${last.points} points.` : `${TURTLE} gave ${nameOf(last.box)} a 0.`;
    if (state.status === 'done') return showGameOver(said);
    draw(`${said} Your turn! Tap Roll.`);
  }

  function showGameOver(text) {
    const { you, turtle } = state.result;
    const champ = winner(state);
    const end = champ === 'you' ? `You win, ${you} to ${turtle}! 🎉`
      : champ === 'turtle' ? `${TURTLE} wins this time, ${turtle} to ${you}. Great adding!`
        : `It's a tie, ${you} to ${turtle}!`;
    draw(`${text} ${end}`.trim());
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

  const keptWords = (dice) => {
    const { face, count } = mostOf(dice);
    if (count === dice.length && count > 1) return `the ${face}s`;
    return dice.length === 1 ? `the ${dice[0]}` : `the ${dice.slice(0, -1).join(', ')} and ${dice.at(-1)}`;
  };

  /** Draw everything from the state, with `text` in the message line. */
  function draw(text) {
    const playing = state.status === 'playing';
    const you = state.turn === 'you' && playing;
    const turtle = state.turn === 'turtle' && playing;
    message.textContent = text;
    container.classList.toggle('fd-turtle-turn', turtle);

    // The dice: blank before the first roll; kept ones sit on a lily pad.
    // Between turns, the last dice stay, faded, so the player can see what Old Turtle rolled.
    const faded = !state.dice && ghost;
    dieButtons.forEach((node, i) => {
      const value = state.dice ? state.dice[i] : 0;
      const held = Boolean(state.dice) && state.held[i];
      node.replaceChildren(dieArt(value || (faded ? ghost[i] : 0)));
      node.dataset.value = value || '';
      node.className = 'fd-die' + (value ? '' : faded ? ' fd-die-faded' : ' fd-die-blank') + (held ? ' fd-held' : '');
      node.setAttribute('aria-label', value ? `Die ${i + 1}: ${WORDS[value]}${held ? ', kept' : ''}` : `Die ${i + 1}: not rolled yet`);
      node.setAttribute('aria-pressed', String(held));
      node.disabled = !you || !state.dice || Boolean(state.pending) || state.rollsLeft <= 0;
    });

    // The buttons under the message.
    const typingNow = you && Boolean(state.pending);
    rollButton.hidden = !you || typingNow;
    rollButton.disabled = state.rollsLeft <= 0;
    rollButton.textContent = state.dice === null ? 'Roll' : state.rollsLeft > 0 ? `Roll again (${state.rollsLeft} left)` : 'No rolls left';
    hurryButton.hidden = !turtle;
    nextButton.hidden = playing;
    nextButton.textContent = finished ? '← Back to puzzles' : 'All done ✓';
    controls.hidden = typingNow;

    typing.hidden = !typingNow;
    if (typingNow) {
      question.textContent = questionFor(state.pending, state.dice);
      drawEntry();
    }

    // The score card: both players' points in each box.
    card.hidden = typingNow;
    for (const box of BOXES) {
      const node = boxButtons[box.id];
      const mine = state.cards.you[box.id];
      const theirs = state.cards.turtle[box.id];
      const open = mine === undefined;
      node.replaceChildren(
        make('span', 'fd-box-name', box.name),
        make('span', 'fd-box-rule', box.rule),
        make('span', 'fd-box-scores', ''),
      );
      const scores = node.lastChild;
      scores.append(make('b', 'fd-you', open ? 'You –' : `You ${mine}`), make('span', 'fd-them', `🐢 ${theirs ?? '–'}`));
      const canPick = you && Boolean(state.dice) && !state.pending && open;
      node.className = 'fd-box' + (open ? '' : ' fd-box-filled') + (canPick ? ' fd-box-open' : '') + (askZero === box.id ? ' fd-box-ask' : '');
      node.disabled = !canPick;
      node.setAttribute('aria-label', `${box.name}, ${box.rule}. You: ${open ? 'empty' : mine}. ${TURTLE}: ${theirs ?? 'empty'}.`);
    }
    totals.textContent = `Points: You ${total(state.cards.you)} · 🐢 ${TURTLE} ${total(state.cards.turtle)}`;
  }

  // Start (or pick up) the game.
  if (state.status === 'done') showGameOver('');
  else if (state.turn === 'turtle') {
    draw(`It's ${TURTLE}'s turn.`);
    timer = setTimeout(turtleGo, STEP_MS);
  } else if (state.pending) {
    draw(`How many points for ${nameOf(state.pending)}?`);
  } else if (state.dice) {
    draw(state.rollsLeft ? 'Tap dice to keep them, then roll again. Or pick a box.' : 'No rolls left. Pick a box.');
  } else {
    draw(Object.keys(state.cards.you).length ? 'Your turn! Tap Roll.' : `You play ${TURTLE}. You go first. Tap Roll!`);
  }
}
