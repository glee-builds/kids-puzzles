// clock-time.js: read the time on a clock with hands.
//
// Each day has 5 clocks. The player picks the time each one shows from 3
// choices. The short hand (orange) shows the hour and the long hand (teal)
// shows the minutes.
//   level 1: on the hour and half past (3:00, 3:30)
//   level 2: quarter hours too (3:15, 3:45)
//   level 3: any 5 minutes (3:05, 3:40)
//   level 4: any 5 minutes, and the last 2 clocks ask how the time moves on:
//            "Frog starts a nap at this time. 35 minutes later, what time is
//            it?" The last one always goes past the hour (3:40 + 35 is 4:15).
// The wrong choices are the mistakes kids really make: mixing up the two
// hands, and being an hour off.

import { createRandom, forLevel } from '../seed.js';
import { make, button, wiggle, roundFrame, shape, markRight } from '../ui.js';

export const CLOCKS = 5;
// The minutes a clock can show at each level.
export const MINUTES = [
  [0, 30],
  [0, 15, 30, 45],
  [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55],
  [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55],
];
const minutesFor = (level) => forLevel(MINUTES, level);
export const LATER_ROUNDS = 2; // at level 4, the last 2 clocks ask "how many minutes later"
const laterFor = (level) => (level >= 4 ? LATER_ROUNDS : 0);
export const ACTIVITIES = ['a nap', 'a swim', 'a snack', 'a game of tag', 'a book', 'a bug hunt', 'a puzzle', 'a walk'];

/** A time as text: timeText(3, 5) is "3:05". */
export const timeText = (hour, minute) => `${hour}:${String(minute).padStart(2, '0')}`;

/** The hour before or after, staying on a 12-hour clock (12 then 1). */
const hourPlus = (hour, by) => ((hour - 1 + by + 12) % 12) + 1;

/**
 * Three times to choose from, in a mixed order: the right one, the time
 * you'd read with the two hands mixed up, and an hour off (or two).
 */
function choicesFor(random, hour, minute) {
  const right = timeText(hour, minute);
  // Mixed-up hands: the long hand's number read as the hour, and the short
  // hand's number read as minutes.
  const mixed = timeText(minute === 0 ? 12 : minute / 5, (hour % 12) * 5);
  const picked = [right];
  for (const wrong of [mixed, timeText(hourPlus(hour, 1), minute), timeText(hourPlus(hour, -1), minute)]) {
    if (picked.length < 3 && !picked.includes(wrong)) picked.push(wrong);
  }
  return random.shuffle(picked);
}

/** The time `plus` minutes after hour:minute, as { hour, minute }. */
export function later(hour, minute, plus) {
  const total = minute + plus;
  return { hour: hourPlus(hour, Math.floor(total / 60)), minute: total % 60 };
}

/** The time a round's answer is: the clock's time, or the time `plus` minutes later. */
export function answerFor(round) {
  const { hour, minute } = round.plus ? later(round.hour, round.minute, round.plus) : round;
  return timeText(hour, minute);
}

/**
 * Three times to choose for "how many minutes later": the right one, the
 * time with the hour left behind (3:40 + 35 read as 3:15), and 10 minutes
 * off either way.
 */
function laterChoices(random, hour, minute, plus) {
  const end = later(hour, minute, plus);
  const right = timeText(end.hour, end.minute);
  const picked = [right];
  const wrong = [
    timeText(hour, end.minute), // forgot that the hour moved on
    ...[plus + 10, plus - 10].map((minutes) => {
      const off = later(hour, minute, minutes); // counted 10 minutes too many or too few
      return timeText(off.hour, off.minute);
    }),
    timeText(hourPlus(end.hour, 1), end.minute),
  ];
  for (const time of wrong) if (picked.length < 3 && !picked.includes(time)) picked.push(time);
  return random.shuffle(picked);
}

/** Make today's 5 clocks from a seed and a level (1 to 4). */
export function generate(seed, level = 1) {
  const random = createRandom(seed);
  const minutes = minutesFor(level);
  const laters = laterFor(level);
  const rounds = [];
  while (rounds.length < CLOCKS - laters) {
    const hour = random.int(1, 12);
    const minute = random.pick(minutes);
    if (rounds.some((r) => r.hour === hour && r.minute === minute)) continue;
    rounds.push({ hour, minute, choices: choicesFor(random, hour, minute) });
  }
  while (rounds.length < CLOCKS) {
    const crossing = rounds.length === CLOCKS - 1; // the last one goes past the hour
    const hour = random.int(1, 12);
    const minute = random.pick(minutes);
    const plus = random.int(3, 10) * 5; // 15 to 50 minutes
    if ((minute + plus >= 60) !== crossing || rounds.some((r) => r.hour === hour && r.minute === minute)) continue;
    rounds.push({ hour, minute, plus, activity: random.pick(ACTIVITIES), choices: laterChoices(random, hour, minute, plus) });
  }
  return { level, rounds };
}

/** The starting state: clock 0. */
export function start(puzzle) {
  return { puzzle, round: 0, status: 'playing', last: null };
}

/** Pick a time for the current clock. A miss stays on the clock (no penalty). */
export function check(state, answer) {
  if (state.status !== 'playing') throw new Error('All the clocks are done.');
  const correct = answer === answerFor(state.puzzle.rounds[state.round]);
  const next = correct ? state.round + 1 : state.round;
  return {
    ...state,
    round: next,
    status: next >= state.puzzle.rounds.length ? 'won' : 'playing',
    last: { round: state.round, correct },
  };
}

/** A hint after a miss, about the hand that was read wrong. */
export function hint(round, answer) {
  const { hour, minute } = round;
  if (round.plus) {
    const end = later(hour, minute, round.plus);
    const [pickedHour, pickedMinute] = answer.split(':').map(Number);
    if (pickedMinute === end.minute && pickedHour !== end.hour) {
      return end.hour === hour ? `It's still the ${hour} o'clock hour.` : `Going past :00 starts a new hour. After ${timeText(hour, 55)} comes ${timeText(end.hour, 0)}.`;
    }
    return minute + round.plus >= 60
      ? `Count on to the next hour first: ${timeText(hour, minute)} to ${timeText(hourPlus(hour, 1), 0)} is ${60 - minute} minutes. Then ${round.plus - (60 - minute)} more.`
      : `Count on by 5s from ${timeText(hour, minute)}, ${round.plus} minutes.`;
  }
  const [pickedHour] = answer.split(':').map(Number);
  if (pickedHour !== hour) {
    return minute === 0
      ? `The short hand shows the hour. It points right at ${hour}.`
      : `The short hand shows the hour. It's past ${hour}, but not at ${hourPlus(hour, 1)} yet.`;
  }
  return `The long hand shows the minutes. Count by 5s from the top to where it points.`;
}

/** Confirm a puzzle is valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [];
  const { rounds, level = 1 } = puzzle;
  if (!Array.isArray(rounds) || rounds.length !== CLOCKS) return { ok: false, problems: [`there must be ${CLOCKS} clocks`] };
  const minutes = minutesFor(level);
  rounds.forEach((round, i) => {
    const { hour, minute, choices, plus } = round;
    if (!Number.isInteger(hour) || hour < 1 || hour > 12) problems.push(`clock ${i + 1}: hour ${hour}`);
    if (!minutes.includes(minute)) problems.push(`clock ${i + 1}: ${minute} minutes isn't in level ${level}`);
    if (Boolean(plus) !== i >= CLOCKS - laterFor(level)) problems.push(`clock ${i + 1}: "minutes later" is only for the last ${laterFor(level)} clocks`);
    if (plus && !(plus % 5 === 0 && plus >= 15 && plus <= 50)) problems.push(`clock ${i + 1}: ${plus} minutes later`);
    if (choices.length !== 3 || new Set(choices).size !== 3 || !choices.includes(answerFor(round))) {
      problems.push(`clock ${i + 1} needs 3 different choices, one right`);
    }
  });
  if (new Set(rounds.map((r) => timeText(r.hour, r.minute))).size !== rounds.length) problems.push('two clocks show the same time');
  return { ok: problems.length === 0, problems };
}

// ---------- The screen ----------

/** A clock face showing hour:minute, drawn in a 100 by 100 box. */
function clockFace(hour, minute) {
  const svg = shape('svg', { viewBox: '0 0 100 100', class: 'ct-clock', role: 'img', 'aria-label': 'A clock. Read its hands.' });
  svg.append(shape('circle', { cx: 50, cy: 50, r: 47, class: 'ct-face' }));
  for (let n = 1; n <= 12; n++) {
    const angle = (n * 30 * Math.PI) / 180;
    const number = shape('text', { x: 50 + 37 * Math.sin(angle), y: 50 - 37 * Math.cos(angle), class: 'ct-number' });
    number.textContent = String(n);
    svg.append(number);
  }
  for (let tick = 0; tick < 60; tick++) {
    const angle = (tick * 6 * Math.PI) / 180;
    const from = tick % 5 === 0 ? 43.5 : 45;
    svg.append(shape('line', {
      x1: 50 + from * Math.sin(angle), y1: 50 - from * Math.cos(angle),
      x2: 50 + 46.5 * Math.sin(angle), y2: 50 - 46.5 * Math.cos(angle), class: 'ct-tick',
    }));
  }
  // The hour hand moves a little past its number as the minutes go by.
  const hourAngle = ((hour % 12) + minute / 60) * 30;
  svg.append(
    shape('line', { x1: 50, y1: 50, x2: 50, y2: 30, class: 'ct-hand ct-hour', transform: `rotate(${hourAngle} 50 50)` }),
    shape('line', { x1: 50, y1: 50, x2: 50, y2: 17, class: 'ct-hand ct-minute', transform: `rotate(${minute * 6} 50 50)` }),
    shape('circle', { cx: 50, cy: 50, r: 3, class: 'ct-pin' }),
  );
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
  container.classList.add('ct');

  const frame = roundFrame(container, {
    count: puzzle.rounds.length,
    prefix: 'ct',
    draw(i) {
      const round = puzzle.rounds[i];
      question.textContent = round.plus
        ? `Frog starts ${round.activity} at this time. ${round.plus} minutes later, what time is it?`
        : 'What time is it?';
      const key = make('p', 'ct-key');
      key.append(make('span', 'ct-key-hour', 'short hand: hour'), ' · ', make('span', 'ct-key-minute', 'long hand: minutes'));
      const row = make('div', 'ct-choices');
      for (const time of round.choices) {
        const choice = button('lw-button ct-choice', time, () => {
          if (state.round !== i) return;
          state = check(state, time);
          if (!state.last.correct) {
            misses += 1;
            message.textContent = `Not quite. ${hint(round, time)}`;
            wiggle(choice);
            return;
          }
          markRight(choice);
          keep();
          frame.finish(round.plus ? `✓ ${round.plus} minutes after ${timeText(round.hour, round.minute)} is ${time}!` : `✓ It's ${time}!`, state.round, () => onDone({ status: state.status, misses, helped: 0 }));
        });
        row.append(choice);
      }
      stage.append(clockFace(round.hour, round.minute), key, row);
    },
  });
  const { question, stage, message } = frame;
  frame.begin(state.round);
}
