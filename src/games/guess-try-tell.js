// guess-try-tell.js: science experiments that run on the screen.
//
// Each round has four steps:
//   1. Guess: will it sink or float? Will the magnet pick it up? Which side
//      of the balance will go down? A guess is never right or wrong.
//   2. Try: press "Try it!" and watch the experiment.
//   3. Tell: tap what happened. (A wrong tap just says "Look again.")
//   4. Why: pick the reason from 3. This is the only step that counts as a
//      miss, and a wrong reason is crossed out with a hint.
// The experiments, their objects, and their reasons are in
// data/experiments.json. A day has 3 rounds, one for each test:
//   level 1: one object to float, one for the magnet, and the balance
//   level 2: two objects at a time ("Which one will sink?")
//   level 3: the balance, two objects, and a fair test: pick the two things
//            to try so that only the size changes
// The first round of every day has a surprise (a big watermelon floats, a
// shiny bell doesn't stick), so the game never teaches "heavy things sink".

import { createRandom, dealForDay } from '../seed.js';
import { nextRound } from '../rounds.js';
import { make, button, wiggle, roundFrame, markRight } from '../ui.js';

export const TESTS = ['float', 'magnet', 'balance'];
export const LEVELS = 3;
export const RUN_MS = 1500; // how long an experiment runs on the screen

// The words for each test. "yes" is floats, sticks, or goes down.
const WORDS = {
  float: {
    yes: { mark: '⬆️', guess: 'Float', past: 'It floated', verb: 'floated', had: 'floated' },
    no: { mark: '⬇️', guess: 'Sink', past: 'It sank', verb: 'sank', had: 'sunk' },
    ask: (name) => `Will the ${name} sink or float?`,
    pairWant: 'no',
    pairAsk: 'Which one will sink?',
    pairTell: 'Which one sank?',
    why: (name, result) => `Why did the ${name} ${result === 'yes' ? 'float' : 'sink'}?`,
    fairAsk: 'Does size change whether a thing floats? Pick the fair test.',
  },
  magnet: {
    yes: { mark: '🧲', guess: 'It will stick', past: 'It stuck', verb: 'stuck', had: 'stuck to the magnet' },
    no: { mark: '✋', guess: "It won't stick", past: "It didn't stick", verb: "didn't stick", had: 'stayed down' },
    ask: (name) => `Will the magnet pick up the ${name}?`,
    pairWant: 'yes',
    pairAsk: 'Which one will the magnet pick up?',
    pairTell: 'Which one did the magnet pick up?',
    why: (name, result) => (result === 'yes' ? `Why did the ${name} stick?` : `Why didn't the ${name} stick?`),
    fairAsk: 'Does size change whether a thing sticks to a magnet? Pick the fair test.',
  },
  balance: {
    pairAsk: 'Which side will go down?',
    pairTell: 'Which side went down?',
    why: (name) => `Why did the ${name}'s side go down?`,
  },
};

// Hints for a wrong balance reason (floating and magnets build theirs).
const BALANCE_HINTS = {
  bigger: 'Look again: the bigger one is not always the one that went down.',
  left: 'Look again: the side that went down was on the right.',
  air: 'Look again: the one that went down is not full of air.',
};

const { round: roundOf } = Math;
const lower = (text) => text[0].toLowerCase() + text.slice(1);
const unlike = (result) => (result === 'yes' ? 'no' : 'yes');
const deal = (list, dayNumber, name) => dealForDay(list, 1, dayNumber, `guess-try-tell-${name}`)[0];

/** The 3 reasons to pick from, in a shuffled order: { id, text }. */
function reasonsFor(data, test, thing, random) {
  return random.shuffle([thing.why, ...thing.wrong]).map((id) => ({ id, text: data.reasons[test][id].text }));
}

/** One object for a test: a surprise one if asked, with this result if given. */
function thingFor(data, test, dayNumber, { surprise = false, result } = {}) {
  let list = data[test].filter((thing) => !result || thing.result === result);
  if (surprise) list = list.filter((thing) => thing.surprise);
  return deal(list, dayNumber, `${test}-${result || 'any'}${surprise ? '-surprise' : ''}`);
}

/** A round with one object: "Will the apple sink or float?" */
function oneRound(data, test, dayNumber, surprise, random) {
  const thing = thingFor(data, test, dayNumber, { surprise });
  return { kind: 'one', test, things: [thing], answer: thing.why, reasons: reasonsFor(data, test, thing, random) };
}

/** A round with two objects that do different things: "Which one will sink?" */
function pairRound(data, test, dayNumber, surprise, random) {
  if (test === 'balance') {
    const pair = surprise ? deal(data.balance.filter((p) => p.surprise), dayNumber, 'balance-surprise') : deal(data.balance, dayNumber, 'balance');
    // The heavy thing goes on the right when "the left side goes down" is a choice.
    const heavyRight = pair.wrong.includes('left') || random.next() < 0.5;
    const heavy = { ...pair.heavy, result: 'yes', why: pair.why, wrong: pair.wrong, surprise: Boolean(pair.surprise) };
    const light = { ...pair.light, result: 'no' };
    const things = heavyRight ? [light, heavy] : [heavy, light];
    return { kind: 'pair', test, things, pick: things.indexOf(heavy), answer: pair.why, reasons: reasonsFor(data, test, heavy, random) };
  }
  const want = WORDS[test].pairWant;
  const surpriseSide = surprise ? random.pick(['yes', 'no']) : null;
  const yes = thingFor(data, test, dayNumber, { result: 'yes', surprise: surpriseSide === 'yes' });
  const no = thingFor(data, test, dayNumber, { result: 'no', surprise: surpriseSide === 'no' });
  const things = random.shuffle([yes, no]);
  const target = want === 'yes' ? yes : no;
  return { kind: 'pair', test, things, pick: things.indexOf(target), answer: target.why, reasons: reasonsFor(data, test, target, random) };
}

/**
 * A fair test: three pairs of things to try. Only one changes just the size:
 * the same thing, small and big. The others change two things at once, or
 * nothing at all.
 */
function fairRound(data, test, dayNumber, random) {
  const thing = deal(data[test], dayNumber, `${test}-fair`);
  const others = data[test].filter((other) => other.name !== thing.name);
  const other = deal(others, dayNumber, `${test}-fair-other`);
  const options = random.shuffle([
    { type: 'fair', pair: [{ thing, size: 'small' }, { thing, size: 'big' }] },
    { type: 'two', pair: [{ thing, size: 'small' }, { thing: other, size: 'big' }] },
    { type: 'same', pair: [{ thing, size: 'big' }, { thing, size: 'big' }] },
  ]);
  return { kind: 'fair', test, things: [thing], options, answer: options.findIndex((option) => option.type === 'fair') };
}

/** Make today's 3 rounds from the experiments data, a day number, and the level (1 to 3). */
export function generate(seed, data, dayNumber, level = 1) {
  const random = createRandom(seed);
  level = Math.min(Math.max(roundOf(level) || 1, 1), LEVELS);
  const order = random.shuffle(TESTS);
  let rounds;
  if (level === 3) {
    // The balance and one other test as pairs, then a fair test of the third.
    const fairTest = random.pick(['float', 'magnet']);
    const pairs = random.shuffle(['balance', fairTest === 'float' ? 'magnet' : 'float']);
    rounds = [
      ...pairs.map((test, i) => pairRound(data, test, dayNumber, i === 0, random)),
      fairRound(data, fairTest, dayNumber, random),
    ];
  } else {
    rounds = order.map((test, i) => (level === 1 && test !== 'balance'
      ? oneRound(data, test, dayNumber, i === 0, random)
      : pairRound(data, test, dayNumber, i === 0, random)));
  }
  return { level, rounds };
}

/** What happens in a round: 'yes' or 'no' for one object, or which of a pair does the asked thing. */
export function outcomeOf(round) {
  if (round.kind === 'one') return round.things[0].result;
  if (round.kind === 'pair') return round.pick;
  return round.things[0].result; // a fair test: small and big do the same
}

/** Whether `answer` is right: a reason id, or for a fair test, which option. */
export const isRight = (round, answer) => answer === round.answer;

/** The starting state: round 0, no tries yet. */
export function start(puzzle) {
  return { puzzle, round: 0, tries: 0, shown: [], status: 'playing', last: null };
}

/**
 * Pick the reason (or the fair test) for the current round. A miss stays on
 * the round; the screen crosses out a wrong choice, so the answer is never
 * shown for the player.
 */
export function check(state, answer) {
  if (state.status !== 'playing') throw new Error('All the rounds are done.');
  return nextRound(state, isRight(state.puzzle.rounds[state.round], answer), { canShow: false });
}

/** The object a round's "why" is about. */
export const subjectOf = (round) => (round.kind === 'pair' ? round.things[round.pick] : round.things[0]);

/** A hint after a wrong reason (an id) or a wrong fair test (an option number). */
export function hint(round, answer) {
  if (round.kind === 'fair') {
    const { type } = round.options[answer] || {};
    if (type === 'same') return 'Those two are just the same. Nothing changed, so that test can\'t tell us anything.';
    return 'Those two are different things and different sizes. A fair test changes just one thing.';
  }
  const thing = subjectOf(round);
  if (round.test === 'balance') return BALANCE_HINTS[answer] || 'Look at what each thing is made of.';
  const other = WORDS[round.test][unlike(thing.result)].had;
  return `If that were true, the ${thing.name} would have ${other}.`;
}

/** What the screen says after the right reason. */
export function explain(round) {
  if (round.kind === 'fair') {
    const { result } = round.things[0];
    const both = round.test === 'float' ? (result === 'yes' ? 'Both floated' : 'Both sank') : (result === 'yes' ? 'Both stuck' : 'Neither one stuck');
    return `✓ ${both}. Only the size changed, so it was a fair test, and size didn't matter.`;
  }
  const thing = subjectOf(round);
  const reason = lower(round.reasons.find((r) => r.id === round.answer).text).replace(/\.$/, '');
  if (round.test === 'balance') return `✓ Yes! The ${thing.name} went down because ${reason}.`;
  return `✓ Yes! The ${thing.name} ${WORDS[round.test][thing.result].verb} because ${reason}.`;
}

/** Confirm a puzzle is valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [];
  const { rounds, level = 1 } = puzzle;
  if (!Array.isArray(rounds) || rounds.length !== 3) return { ok: false, problems: ['needs 3 rounds'] };
  const kinds = rounds.map((round) => round.kind);
  const want = { 1: ['one', 'one', 'pair'], 2: ['pair', 'pair', 'pair'], 3: ['pair', 'pair', 'fair'] }[level];
  if (!want || [...kinds].sort().join() !== [...want].sort().join()) problems.push(`level ${level} has the wrong kinds of round`);
  if (new Set(rounds.map((round) => round.test)).size !== 3) problems.push('every test should come once');
  if (!rounds[0].things.some((thing) => thing.surprise)) problems.push('the first round needs a surprise');
  rounds.forEach((round, i) => {
    const at = `round ${i + 1}`;
    if (!TESTS.includes(round.test)) problems.push(`${at}: no such test`);
    if (round.kind === 'fair') {
      const fair = round.options.filter((option) => option.type === 'fair');
      if (round.options.length !== 3 || fair.length !== 1) problems.push(`${at}: needs one fair test out of 3`);
      const [a, b] = round.options[round.answer]?.pair || [];
      if (!a || a.thing.name !== b.thing.name || a.size === b.size) problems.push(`${at}: the fair test must change only the size`);
      return;
    }
    const ids = round.reasons.map((r) => r.id);
    if (ids.length !== 3 || new Set(ids).size !== 3 || !ids.includes(round.answer)) problems.push(`${at}: needs 3 different reasons with the answer`);
    if (round.kind === 'pair') {
      if (round.things.length !== 2 || round.things[0].result === round.things[1].result) problems.push(`${at}: the two things must do different things`);
      const asked = round.test === 'balance' ? 'yes' : WORDS[round.test].pairWant;
      if (round.things[round.pick]?.result !== asked) problems.push(`${at}: the picked thing is the wrong one`);
      if (round.test === 'balance' && round.reasons.some((r) => r.id === 'left') && round.pick !== 1) problems.push(`${at}: the heavy thing must be on the right`);
    }
  });
  return { ok: problems.length === 0, problems };
}

// ---------- The screen ----------

const reduceMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The experiment's picture: a tank of water, magnets, or a balance. */
function drawSim(round, things, sizes = []) {
  const sim = make('div', `gtt-sim gtt-sim-${round.test}`);
  const thingNode = (thing, i) => {
    const node = make('span', `gtt-thing gtt-${sizes[i] || 'mid'}`, thing.emoji);
    node.dataset.result = thing.result;
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', `${sizes[i] ? `${sizes[i]} ` : ''}${thing.name}`);
    return node;
  };
  if (round.test === 'balance') {
    const heavyRight = things[1].result === 'yes';
    sim.dataset.down = heavyRight ? 'right' : 'left';
    const beam = sim.appendChild(make('div', 'gtt-beam'));
    things.forEach((thing, i) => {
      const pan = beam.appendChild(make('div', `gtt-pan gtt-pan-${i ? 'right' : 'left'}`));
      pan.append(thingNode(thing, i));
    });
    sim.append(make('div', 'gtt-stand'));
  } else {
    if (round.test === 'float') sim.append(make('div', 'gtt-water'));
    things.forEach((thing, i) => {
      const lane = sim.appendChild(make('div', 'gtt-lane'));
      if (round.test === 'magnet') lane.append(make('span', 'gtt-magnet', '🧲'));
      lane.append(thingNode(thing, i));
    });
  }
  return sim;
}

/**
 * Draw the game inside `container`. Calls onDone({ status, misses, helped })
 * once when finished: misses is how many wrong reasons (or unfair tests)
 * were picked. A guess is never a miss.
 */
export function render(container, puzzle, onDone, session = {}) {
  let state = start(puzzle);
  let misses = 0;
  // Pick up where a half-done puzzle left off (see "Half-done puzzles" in src/app.js).
  if (session.saved) {
    state = { ...state, round: session.saved.round };
    misses = session.saved.misses;
  }
  container.replaceChildren();
  container.classList.add('gtt');

  const frame = roundFrame(container, {
    count: puzzle.rounds.length,
    prefix: 'gtt',
    draw: (i) => (puzzle.rounds[i].kind === 'fair' ? drawFair : drawRound)(puzzle.rounds[i], i),
  });
  const { question, stage, message } = frame;

  const finishRound = (text) => {
    session.save?.({ round: state.round, misses });
    frame.finish(text, state.round, () => onDone({ status: state.status, misses, helped: 0 }));
  };

  /** Run the experiment, then call `then`. */
  function run(sim, then) {
    sim.classList.add('gtt-run');
    setTimeout(then, reduceMotion() ? 0 : RUN_MS);
  }

  /** A row of buttons. Each choice is { mark, text, value }. */
  function choiceRow(className, choices, onPick) {
    const row = make('div', `gtt-choices ${className}`);
    for (const choice of choices) {
      const node = button('lw-button gtt-choice', '', () => onPick(choice.value, node));
      if (choice.mark) node.append(make('span', 'gtt-mark', choice.mark));
      node.append(make('span', 'gtt-choice-text', choice.text));
      row.append(node);
    }
    return row;
  }

  // The steps of a "one" or "pair" round: guess, try, tell, why.
  function drawRound(round, i) {
    const words = WORDS[round.test];
    const sim = drawSim(round, round.things);
    const step = make('div', 'gtt-step');
    stage.append(sim, step);
    const outcome = outcomeOf(round);
    const thingChoices = round.things.map((thing, k) => ({ mark: thing.emoji, text: thing.name, value: k }));
    const resultChoices = round.kind === 'one' ? ['yes', 'no'].map((result) => ({ mark: words[result].mark, text: words[result].guess, value: result })) : [];

    // 1. Guess.
    question.textContent = round.kind === 'one' ? words.ask(round.things[0].name) : words.pairAsk;
    message.textContent = 'Make a guess! There is no wrong guess.';
    step.replaceChildren(choiceRow('gtt-guess', round.kind === 'one' ? resultChoices : thingChoices, (guess) => tryIt(guess)));

    // 2. Try it.
    function tryIt(guess) {
      const said = round.kind === 'one' ? words[guess].guess : round.things[guess].name;
      message.textContent = '';
      step.replaceChildren(make('p', 'gtt-said', `Your guess: ${said}`));
      const go = step.appendChild(button('lw-button lw-enter gtt-go', '▶ Try it!', () => {
        go.disabled = true;
        run(sim, () => tell(guess));
      }));
    }

    // 3. Tell what happened.
    function tell(guess) {
      question.textContent = round.kind === 'one' ? 'What happened?' : words.pairTell;
      const choices = round.kind === 'one'
        ? ['yes', 'no'].map((result) => ({ mark: words[result].mark, text: words[result].past, value: result }))
        : thingChoices;
      step.replaceChildren(choiceRow('gtt-tell', choices, (seen, node) => {
        if (seen !== outcome) {
          message.textContent = 'Look again at the picture.';
          wiggle(node);
          return;
        }
        message.textContent = guess === outcome ? 'You guessed it!' : 'Surprise! Scientists learn the most from surprises.';
        why();
      }));
    }

    // 4. Why.
    function why() {
      const thing = subjectOf(round);
      question.textContent = words.why(thing.name, thing.result);
      step.replaceChildren(choiceRow('gtt-why', round.reasons.map((r) => ({ text: r.text, value: r.id })), (id, node) => {
        if (state.round !== i) return;
        state = check(state, id);
        if (!state.last.correct) {
          misses += 1;
          node.disabled = true;
          node.classList.add('gtt-crossed');
          message.textContent = `Not quite. ${hint(round, id)}`;
          wiggle(node);
          return;
        }
        markRight(node);
        finishRound(explain(round));
      }));
    }
  }

  // A fair test: pick the pair that changes only the size, then try it.
  function drawFair(round, i) {
    question.textContent = WORDS[round.test].fairAsk;
    message.textContent = 'A fair test changes just one thing.';
    const step = make('div', 'gtt-step');
    stage.append(step);
    const row = make('div', 'gtt-choices gtt-fair');
    round.options.forEach((option, k) => {
      const node = button('lw-button gtt-choice gtt-option', '', () => {
        if (state.round !== i) return;
        state = check(state, k);
        if (!state.last.correct) {
          misses += 1;
          node.disabled = true;
          node.classList.add('gtt-crossed');
          message.textContent = `Not quite. ${hint(round, k)}`;
          wiggle(node);
          return;
        }
        markRight(node);
        message.textContent = '✓ Yes! Only the size is different. Now try it.';
        const sim = drawSim(round, option.pair.map((p) => p.thing), option.pair.map((p) => p.size));
        const go = button('lw-button lw-enter gtt-go', '▶ Try it!', () => {
          go.disabled = true;
          run(sim, () => finishRound(explain(round)));
        });
        step.replaceChildren(sim, go);
      });
      node.setAttribute('aria-label', option.pair.map((p) => `${p.size} ${p.thing.name}`).join(' and '));
      for (const p of option.pair) node.append(make('span', `gtt-option-thing gtt-${p.size}`, p.thing.emoji));
      row.append(node);
    });
    step.append(row);
  }

  frame.begin(state.round);
}
