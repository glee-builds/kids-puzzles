// Setup code for tests/screens.mjs: for a few puzzles, the JavaScript that
// playing them needs first (the day's puzzle, and a helper or two). It is
// put in front of that puzzle's snippets in PLAYS and RESUMES, so each
// snippet only says what to play. `G`, `seed`, `today`, `wait`, `next`, and
// `tapUntilRight` come from HELPERS in tests/screens.mjs.
export default {
  // playTurn(missFirst) rolls once, fills the best open box (typing its points,
  // after one wrong total if missFirst), and hurries Old Turtle's turn along.
  // playOn(missFirst) plays turns until the game is over, then presses "All done".
  'frog-dice': `
    const game = await import('/src/games/frog-dice.js');
    const tap = async (node) => { node.click(); await wait(60); };
    const playTurn = async (missFirst = false) => {
      await tap(G.querySelector('.fd-roll'));
      const dice = [...G.querySelectorAll('.fd-die')].map((die) => Number(die.dataset.value));
      if (dice.some((die) => !(die >= 1 && die <= 6))) throw new Error('Roll did not roll 5 dice');
      const open = [...G.querySelectorAll('.fd-box:not(:disabled)')].map((node) => node.dataset.box);
      const best = open.reduce((a, b) => (game.scoreFor(b, dice) > game.scoreFor(a, dice) ? b : a));
      const box = G.querySelector('[data-box="' + best + '"]');
      await tap(box);
      if (game.scoreFor(best, dice) === 0) await tap(box); // a 0 box asks first
      if (!G.querySelector('.fd-typing').hidden) {
        if (missFirst) await type(99);
        await type(game.scoreFor(best, dice));
      }
      const hurry = G.querySelector('.fd-hurry');
      if (!hurry.hidden) await tap(hurry);
    };
    const playOn = async (missFirst = false) => {
      for (let step = 0; step < 10; step++) {
        const done = G.querySelector('.fd-next');
        if (!done.hidden) { await tap(done); return; }
        await playTurn(missFirst && step === 0);
      }
      throw new Error('the game did not end');
    };`,
  'lily-pad-paths': `
        const game = await import('/src/games/lily-pad-paths.js');
    const puzzle = game.generate(seed.seedFor(today, 'lily-pad-paths'), 1);
    const cell = ([r, c]) => G.querySelector('.lp-cell[data-r="' + r + '"][data-c="' + c + '"]');
    // join(pair) taps the squares of the stored path for one pair, in order.
    const join = async (pair) => { for (const square of puzzle.solution[pair]) { cell(square).click(); await wait(30); } };`,
  'tangram-pond': `
        const game = await import("/src/games/tangram-pond.js");
    const puzzle = game.generate(seed.seedFor(today, "tangram-pond"), dayNumber);
    const order = puzzle.pieces.map((_, i) => i);
    // Tap a piece in the tray, then a place on the board.
    const put = async (piece, place) => {
      G.querySelector(\`[data-piece="\${piece}"]\`).click(); await wait(60);
      G.querySelector(\`[data-place="\${place}"]\`).dispatchEvent(new MouseEvent("click", { bubbles: true })); await wait(60);
    };`,
  'guess-try-tell': `
        const game = await import('/src/games/guess-try-tell.js');
    const data = await (await fetch('/data/experiments.json')).json();
    const { rounds } = game.generate(seed.seedFor(today, 'guess-try-tell'), data, dayNumber, 1);
    const tap = async (selector, k) => { G.querySelectorAll(selector)[k].click(); await wait(); };
    // Press "Try it!" and wait until the experiment is over (the next step or the end of the round shows).
    const tryIt = async () => { G.querySelector('.gtt-go').click(); for (let i = 0; i < 40 && !G.querySelector('.gtt-tell') && !G.querySelector('.gtt-learn'); i++) await wait(100); };
    const why = (round) => round.reasons.findIndex((r) => r.id === round.answer);
    // playRound(round) guesses, explains, tries it, tells what happened, picks why, and presses Next.
    // A fair test (level 3) picks the fair pair and tries it.
    const playRound = async (round) => {
      if (round.kind === 'fair') { await tap('.gtt-option', round.answer); await tryIt(); await next(); return; }
      await tap('.gtt-guess .gtt-choice', 0);
      await tap('.gtt-explain .gtt-choice', 0);
      await tryIt();
      await tap('.gtt-tell .gtt-choice', round.kind === 'one' ? ['yes', 'no'].indexOf(game.outcomeOf(round)) : round.pick);
      await tap('.gtt-why .gtt-choice', why(round));
      await next();
    };`,
  'word-kinds': `
        const game = await import('/src/games/word-kinds.js');
    const { items } = await (await fetch('/data/word-kinds.json')).json();
    const { rounds } = game.generate(seed.seedFor(today, 'word-kinds'), items, dayNumber);
    // pick(kind) taps that kind's button. playRound(round) answers a "name" round right and presses Next.
    const pick = async (kind) => { G.querySelectorAll('.wk-choice')[game.KINDS.indexOf(kind)].click(); await wait(); };
    const playRound = async (round) => { await pick(round.tags[round.target]); await next(); };`,
  'shop-change': `
        const game = await import('/src/games/shop-change.js');
    const rounds = game.generate(seed.seedFor(today, 'shop-change')).rounds;
    const pick = async (cents) => { [...G.querySelectorAll('.sc-choice')].find((choice) => choice.textContent === game.money(cents)).click(); await wait(); };
    // A coin round: tap the counting-up coins from the tray, then Check.
    const give = async (round) => {
      for (const { coin } of game.countUp(round.price, round.paid)) G.querySelector('.sc-tray .sc-' + coin).click();
      G.querySelector('.sc-check').click(); await wait();
    };
    const play = (round) => (round.kind === 'make' ? give(round) : pick(round.answer));`,
  'place-value': `
        const playRound = async () => {
      if (G.querySelector('.pv-check')) {
        const digits = G.querySelector('.pv-number').textContent.padStart(3, '0');
        ['hundreds', 'tens', 'ones'].forEach((place, i) => {
          for (let n = 0; n < Number(digits[i]); n++) G.querySelector('.pv-' + place + ' .pv-plus').click();
        });
        G.querySelector('.pv-check').click(); await wait();
      } else await tapUntilRight('.pv-choice');
      await next();
    };`,
  // rounds: today's 5 rounds. playRound(round) plays one and presses Next.
  'fraction-pizza': `
    const game = await import('/src/games/fraction-pizza.js');
    const { rounds } = game.generate(seed.seedFor(today, 'fraction-pizza'));
    const playRound = async (round) => {
      if (round.kind === 'make') {
        const slices = G.querySelectorAll('.fp-slice');
        for (let i = 0; i < round.topped; i++) slices[i].dispatchEvent(new MouseEvent('click', { bubbles: true }));
        G.querySelector('.fp-check').click(); await wait();
      } else if (round.kind === 'match') {
        const fractions = G.querySelectorAll('.fp-match-fraction');
        const pizzas = G.querySelectorAll('.fp-match-pizza');
        for (let i = 0; i < 4; i++) { fractions[i].click(); pizzas[round.order.indexOf(i)].click(); await wait(40); }
      } else await tapUntilRight(round.kind === 'name' ? '.fp-choice' : '.fp-pick');
      await next();
    };`,
  // pairs: how many pairs. findPair(n) turns over both cards of pair n; turn(i) turns over card i; of(n) is pair n's two cards.
  'memory-match': `
    const game = await import('/src/games/memory-match.js');
    const { cards } = game.generate(seed.seedFor(today, 'memory-match'));
    const pairs = cards.length / 2;
    const nodes = G.querySelectorAll('.mem-card');
    const of = (pair) => cards.map((card, i) => (card.pair === pair ? i : -1)).filter((i) => i >= 0);
    const turn = async (i) => { nodes[i].click(); await wait(50); };
    const findPair = async (pair) => { await turn(of(pair)[0]); await turn(of(pair)[1]); };`,
  // puzzle: today's pond. place(id, off) taps the right animal for square `id` (or, with off = 1, a wrong one).
  'pond-sudoku': `
    const game = await import('/src/games/pond-sudoku.js');
    const puzzle = game.generate(seed.seedFor(today, 'pond-sudoku'));
    const place = async (id, off = 0) => { G.querySelectorAll('.ps-pick')[(game.answerFor(puzzle, id) + off) % 4].click(); await wait(60); };`,
};

/**
 * Magic Square and Number Pyramid: type one wrong number, then the right
 * number for `count` blanks in turn (every blank, if no count is given).
 */
export const fillBlanks = (name, count = Infinity) => `
  const game = await import('/src/games/${name}.js');
  let state = game.start(game.generate(seed.seedFor(today, '${name}')));
  await type(999);
  for (let found = 0; found < ${count} && state.status === 'playing'; found++) {
    const cell = game.workable(state)[0];
    const value = game.answerFor(state.puzzle, cell);
    await type(value);
    state = game.check(state, { cell, value });
  }`;
