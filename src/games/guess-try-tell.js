// guess-try-tell.js: science experiments that run on the screen.
//
// Each day is about one idea (one test: floating, magnets, or the balance),
// shown at the top: "Today's idea: Heavy for its size". The tests take turns
// from day to day. Each of the day's 3 rounds has these steps:
//   1. Guess: will it sink or float? Which one will the magnet pick up?
//      A guess is never right or wrong, and it gets a word of praise.
//   2. Explain: "Why do you think so?" Pick a reason (a picture and words).
//      This is never right or wrong either.
//   3. Try: press "Try it!" and watch the experiment.
//   4. Tell: tap what happened. (A wrong tap just says "Look again.")
//   5. Why: pick the reason from the same 3. This is the only step that
//      counts as a miss, and a wrong reason is crossed out with a hint.
//   6. Learn: the day's idea in two sentences, and a word about how the
//      player's own explanation held up.
// The objects, reasons, and ideas are in data/experiments.json.
//   level 1: one object at a time (the balance always has two)
//   level 2: two objects at a time ("Which one will sink?")
//   level 3: two rounds of two objects, then a fair test: pick the two things
//            to try so that only the size changes
// The first round of every day has a surprise (a big watermelon floats, a
// shiny bell doesn't stick), so the game never teaches "heavy things sink".

import { createRandom, dealForDay } from '../seed.js';
import { nextRound } from '../rounds.js';
import { make, button, wiggle, roundFrame, markRight } from '../ui.js';

export const TESTS = ['float', 'magnet', 'balance'];
export const LEVELS = 3;
export const ROUNDS = 3;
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
    fairAsk: 'Is a bigger one of the same thing heavier? Pick the fair test.',
  },
};

// Praise for a guess, one for each round, so it doesn't repeat in a day.
export const GUESS_PRAISE = [
  'Great guess! Scientists always guess first.',
  'A guess is how every experiment starts.',
  'Good thinking! A guess gives you something to test.',
];
// After the explanation: the thinking is what counts.
export const EXPLAIN_PRAISE = 'You used what you know. Now test it!';

// Hints for a wrong balance reason (floating and magnets build theirs).
const BALANCE_HINTS = {
  bigger: 'Look again: the bigger one is not always the one that went down.',
  left: 'Look again: the side that went down was on the right.',
  air: 'Look again: the one that went down is not full of air.',
};

const lower = (text) => text[0].toLowerCase() + text.slice(1);
const unlike = (result) => (result === 'yes' ? 'no' : 'yes');
/** `count` things from a list for this day, none repeating until the list is used up. */
const deal = (list, count, dayNumber, name) => dealForDay(list, count, dayNumber, `guess-try-tell-${name}`);

/** The 3 reasons to pick from, in a shuffled order: { id, mark, text }. */
function reasonsFor(data, test, thing, random) {
  return random.shuffle([thing.why, ...thing.wrong]).map((id) => ({ id, mark: data.reasons[test][id].mark, text: data.reasons[test][id].text }));
}

/** The balance's pairs as things: the heavy one says "yes" (it goes down). */
function balanceThings(pair) {
  const heavy = { ...pair.heavy, result: 'yes', why: pair.why, wrong: pair.wrong, surprise: Boolean(pair.surprise) };
  return { heavy, light: { ...pair.light, result: 'no' } };
}

/** A round with one object: "Will the apple sink or float?" */
function oneRound(data, test, thing, random) {
  return { kind: 'one', test, things: [thing], answer: thing.why, reasons: reasonsFor(data, test, thing, random) };
}

/** A round with two things that do different things: "Which one will sink?" */
function pairRound(data, test, yes, no, random) {
  let things;
  if (test === 'balance') {
    // The heavy thing goes on the right when "the left side goes down" is a choice.
    const heavyRight = yes.wrong.includes('left') || random.next() < 0.5;
    things = heavyRight ? [no, yes] : [yes, no];
  } else {
    things = random.shuffle([yes, no]);
  }
  const target = test === 'balance' || WORDS[test].pairWant === 'yes' ? yes : no;
  return { kind: 'pair', test, things, pick: things.indexOf(target), answer: target.why, reasons: reasonsFor(data, test, target, random) };
}

/**
 * A fair test: three pairs of things to try. Only one changes just the size:
 * the same thing, small and big. The others change two things at once, or
 * nothing at all. On the balance, the big one goes down.
 */
function fairRound(test, thing, other, random) {
  const sized = (what, size) => ({ thing: test === 'balance' ? { ...what, result: size === 'big' ? 'yes' : 'no' } : what, size });
  const options = random.shuffle([
    { type: 'fair', pair: [sized(thing, 'small'), sized(thing, 'big')] },
    { type: 'two', pair: [sized(thing, 'small'), sized(other, 'big')] },
    { type: 'same', pair: [sized(thing, 'big'), sized(thing, 'big')] },
  ]);
  return { kind: 'fair', test, things: [thing], options, answer: options.findIndex((option) => option.type === 'fair') };
}

/** Today's test: the three take turns, one a day. */
export const testFor = (dayNumber) => TESTS[((dayNumber % TESTS.length) + TESTS.length) % TESTS.length];

/** Make today's 3 rounds from the experiments data, a day number, and the level (1 to 3). */
export function generate(seed, data, dayNumber, level = 1) {
  const random = createRandom(seed);
  level = Math.min(Math.max(Math.round(level) || 1, 1), LEVELS);
  const test = testFor(dayNumber);
  const pairs = level === 1 ? (test === 'balance' ? 3 : 0) : level === 2 ? 3 : 2;
  const rounds = [];

  if (test === 'balance') {
    // Round 1 is a surprise pair; the others are plain pairs.
    const surprise = deal(data.balance.filter((pair) => pair.surprise), 1, dayNumber, 'balance-surprise');
    const plain = deal(data.balance.filter((pair) => !pair.surprise), 2, dayNumber, 'balance');
    const chosen = [...surprise, ...plain].slice(0, pairs).map(balanceThings);
    for (const { heavy, light } of chosen) rounds.push(pairRound(data, test, heavy, light, random));
  } else if (pairs === 0) {
    const surprise = deal(data[test].filter((thing) => thing.surprise), 1, dayNumber, `${test}-surprise`);
    const plain = deal(data[test].filter((thing) => !thing.surprise), 2, dayNumber, `${test}-one`);
    for (const thing of [...surprise, ...plain]) rounds.push(oneRound(data, test, thing, random));
  } else {
    // Round 1 has a surprise on one side; then plain things.
    const side = random.pick(['yes', 'no']);
    const sideOf = (result) => {
      const list = data[test].filter((thing) => thing.result === result);
      const [first] = deal(list.filter((thing) => Boolean(thing.surprise) === (result === side)), 1, dayNumber, `${test}-${result}-first`);
      const rest = deal(list.filter((thing) => !thing.surprise && thing.name !== first.name), pairs - 1, dayNumber, `${test}-${result}`);
      return [first, ...rest];
    };
    const yeses = sideOf('yes');
    const nos = sideOf('no');
    for (let i = 0; i < pairs; i++) rounds.push(pairRound(data, test, yeses[i], nos[i], random));
  }

  if (level === 3) {
    // The fair test uses something not used in the pairs above.
    const used = new Set(rounds.flatMap((round) => round.things.map((thing) => thing.name)));
    const pool = test === 'balance'
      ? data.balance.map((pair) => pair.heavy).filter((thing) => !used.has(thing.name))
      : data[test].filter((thing) => !used.has(thing.name));
    const [thing, other] = deal(pool, 2, dayNumber, `${test}-fair`);
    rounds.push(fairRound(test, thing, other, random));
  }
  return { level, test, concept: data.concepts[test], rounds };
}

/** What happens in a round: 'yes' or 'no' for one object, or which of a pair does the asked thing. */
export function outcomeOf(round) {
  if (round.kind === 'pair') return round.pick;
  return round.things[0].result;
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
    if (round.test === 'balance') return '✓ The big one went down. Only the size changed, so it was a fair test: more of the same stuff is heavier.';
    const { result } = round.things[0];
    const both = round.test === 'float' ? (result === 'yes' ? 'Both floated' : 'Both sank') : (result === 'yes' ? 'Both stuck' : 'Neither one stuck');
    return `✓ ${both}. Only the size changed, so it was a fair test, and size didn't matter.`;
  }
  const thing = subjectOf(round);
  const reason = lower(round.reasons.find((r) => r.id === round.answer).text).replace(/\.$/, '');
  if (round.test === 'balance') return `✓ Yes! The ${thing.name} went down because ${reason}.`;
  return `✓ Yes! The ${thing.name} ${WORDS[round.test][thing.result].verb} because ${reason}.`;
}

/**
 * How the player's own guess and explanation (picked before trying) held up.
 * Never a scolding: a wrong idea is how a scientist learns.
 */
export function reflect(round, guess, explained) {
  if (!explained || round.kind === 'fair') return '';
  const guessedRight = guess === outcomeOf(round);
  if (guessedRight && explained === round.answer) return 'You explained it before you tried it. That is real science!';
  if (explained === round.answer) return 'Your reason was a good one, and now you know which thing it fits. Keep testing!';
  const text = round.reasons.find((r) => r.id === explained)?.text;
  return `You thought, "${text}" The test showed something new. That's how scientists learn!`;
}

/** Confirm a puzzle is valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [];
  const { rounds, level = 1, test } = puzzle;
  if (!Array.isArray(rounds) || rounds.length !== ROUNDS) return { ok: false, problems: [`needs ${ROUNDS} rounds`] };
  if (!TESTS.includes(test)) problems.push('no such test');
  if (rounds.some((round) => round.test !== test)) problems.push('every round should be about the day\'s test');
  const kinds = rounds.map((round) => round.kind).join();
  const want = { 1: test === 'balance' ? 'pair,pair,pair' : 'one,one,one', 2: 'pair,pair,pair', 3: 'pair,pair,fair' }[level];
  if (kinds !== want) problems.push(`level ${level} should have ${want} rounds`);
  if (!rounds[0].things.some((thing) => thing.surprise)) problems.push('the first round needs a surprise');
  const names = rounds.flatMap((round) => round.things.map((thing) => thing.name));
  if (new Set(names).size !== names.length) problems.push('a thing is used twice');
  rounds.forEach((round, i) => {
    const at = `round ${i + 1}`;
    if (round.kind === 'fair') {
      const fair = round.options.filter((option) => option.type === 'fair');
      if (round.options.length !== 3 || fair.length !== 1) problems.push(`${at}: needs one fair test out of 3`);
      const [a, b] = round.options[round.answer]?.pair || [];
      if (!a || a.thing.name !== b.thing.name || a.size === b.size) problems.push(`${at}: the fair test must change only the size`);
      return;
    }
    const ids = round.reasons.map((r) => r.id);
    if (ids.length !== 3 || new Set(ids).size !== 3 || !ids.includes(round.answer)) problems.push(`${at}: needs 3 different reasons with the answer`);
    if (round.reasons.some((r) => !r.mark)) problems.push(`${at}: every reason needs a picture`);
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
    sim.dataset.down = things[1].result === 'yes' ? 'right' : 'left';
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
 * were picked. A guess or an explanation is never a miss.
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
  const concept = puzzle.concept;
  if (concept) container.append(make('p', 'gtt-idea', `💡 Today's idea: ${concept.title}`));

  const frame = roundFrame(container, {
    count: puzzle.rounds.length,
    prefix: 'gtt',
    finishLabel: 'All done ✓', // the last idea card stays readable until tapped
    draw: (i) => (puzzle.rounds[i].kind === 'fair' ? drawFair : drawRound)(puzzle.rounds[i], i),
  });
  const { question, stage, message } = frame;

  /** The end of a round: the message, then the day's idea as a card in `step`. */
  const finishRound = (text, step, extra = '') => {
    if (step && concept) {
      const card = make('div', 'gtt-learn');
      card.append(make('p', 'gtt-learn-text', concept.teach));
      if (extra) card.append(make('p', 'gtt-learn-you', extra));
      step.replaceChildren(card);
    }
    // After the last round nothing is saved: leaving before "All done" plays that round again.
    if (state.round < puzzle.rounds.length) session.save?.({ round: state.round, misses });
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

  // The steps of a "one" or "pair" round: guess, explain, try, tell, why, learn.
  function drawRound(round, i) {
    const words = WORDS[round.test];
    const sim = drawSim(round, round.things);
    const step = make('div', 'gtt-step');
    stage.append(sim, step);
    const outcome = outcomeOf(round);
    const thingChoices = round.things.map((thing, k) => ({ mark: thing.emoji, text: thing.name, value: k }));
    const reasonChoices = round.reasons.map((r) => ({ mark: r.mark, text: r.text, value: r.id }));
    const resultChoices = round.kind === 'one'
      ? ['yes', 'no'].map((result) => ({ mark: words[result].mark, text: words[result].guess, value: result }))
      : [];

    // 1. Guess.
    question.textContent = round.kind === 'one' ? words.ask(round.things[0].name) : words.pairAsk;
    message.textContent = 'Make a guess! There is no wrong guess.';
    step.replaceChildren(choiceRow('gtt-guess', round.kind === 'one' ? resultChoices : thingChoices, (guess) => explainGuess(guess)));

    // 2. Explain the guess.
    function explainGuess(guess) {
      const said = round.kind === 'one' ? words[guess].guess : round.things[guess].name;
      question.textContent = `You guessed: ${said}. Why do you think so?`;
      message.textContent = GUESS_PRAISE[i % GUESS_PRAISE.length];
      step.replaceChildren(choiceRow('gtt-explain', reasonChoices, (explained) => tryIt(guess, explained)));
    }

    // 3. Try it.
    function tryIt(guess, explained) {
      question.textContent = 'Now try it and see!';
      message.textContent = EXPLAIN_PRAISE;
      step.replaceChildren();
      const go = step.appendChild(button('lw-button lw-enter gtt-go', '▶ Try it!', () => {
        go.disabled = true;
        run(sim, () => tell(guess, explained));
      }));
    }

    // 4. Tell what happened.
    function tell(guess, explained) {
      question.textContent = round.kind === 'one' ? 'What happened?' : words.pairTell;
      message.textContent = '';
      const choices = round.kind === 'one'
        ? ['yes', 'no'].map((result) => ({ mark: words[result].mark, text: words[result].past, value: result }))
        : thingChoices;
      step.replaceChildren(choiceRow('gtt-tell', choices, (seen, node) => {
        if (seen !== outcome) {
          message.textContent = 'Look again at the picture.';
          wiggle(node);
          return;
        }
        message.textContent = guess === outcome ? 'Your guess was right!' : 'Surprise! Your guess helped you find something new.';
        why(guess, explained);
      }));
    }

    // 5. Why. 6. Learn (in finishRound).
    function why(guess, explained) {
      const thing = subjectOf(round);
      question.textContent = words.why(thing.name, thing.result);
      step.replaceChildren(choiceRow('gtt-why', reasonChoices, (id, node) => {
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
        finishRound(explain(round), step, reflect(round, guess, explained));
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
          run(sim, () => {
            const after = make('div', 'gtt-step');
            step.replaceChildren(sim, after);
            finishRound(explain(round), after);
          });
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
