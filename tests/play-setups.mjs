// Setup code for tests/screens.mjs: for a few puzzles, the JavaScript that
// playing them needs first (the day's puzzle, and a helper or two). It is
// put in front of that puzzle's snippets in PLAYS and RESUMES, so each
// snippet only says what to play. `G`, `seed`, `today`, `wait`, `next`, and
// `tapUntilRight` come from HELPERS in tests/screens.mjs.
export default {
  // Word Workshop: wwPuzzle is today's puzzle; kindRounds are the Word Kinds rounds it plays.
  'word-workshop': `
    const ww = await import('/src/games/word-workshop.js');
    const wk = await import('/src/games/word-kinds.js');
    const wbItems = (await (await fetch('/data/word-builder.json')).json()).items;
    const wkItems = (await (await fetch('/data/word-kinds.json')).json()).items;
    const wwPuzzle = ww.generate(seed.seedFor(today, 'word-workshop'), wbItems, wkItems, dayNumber, 1);
    const kindRounds = ww.KIND_ROUNDS.map((i) => wwPuzzle.kinds.rounds[i]);
    const pickKind = async (kind) => { G.querySelectorAll('.wk-choice')[wk.KINDS.indexOf(kind)].click(); await wait(); };
    const builderRounds = async (from, to) => { for (let round = from; round < to; round++) { await tapUntilRight('.wb-choice'); await next(); } };`,
  // Share and Slice: ssPuzzle is today's puzzle; slices are the pizza rounds it plays.
  'share-and-slice': `
    const ss = await import('/src/games/share-and-slice.js');
    const ssPuzzle = ss.generate(seed.seedFor(today, 'share-and-slice'), 1);
    const slices = ss.pizzaRounds(ssPuzzle.pizza).map((i) => ssPuzzle.pizza.rounds[i]);
    const shareRound = async () => {
      const all = G.querySelector('.sh-all');
      while (!all.disabled) all.click();
      G.querySelector('.sh-check').click(); await wait();
      await tapUntilRight('.sh-choice'); await next();
    };
    const pizzaRound = async (round) => {
      if (round.kind === 'make') {
        const parts = G.querySelectorAll('.fp-slice');
        for (let i = 0; i < round.topped; i++) parts[i].dispatchEvent(new MouseEvent('click', { bubbles: true }));
        G.querySelector('.fp-check').click(); await wait();
      } else if (round.kind === 'match') {
        const fractions = G.querySelectorAll('.fp-match-fraction');
        const pizzas = G.querySelectorAll('.fp-match-pizza');
        for (let i = 0; i < 4; i++) { fractions[i].click(); pizzas[round.order.indexOf(i)].click(); await wait(40); }
      } else await tapUntilRight(round.kind === 'compare' ? '.fp-pick' : '.fp-choice');
      await next();
    };`,
  // Number Hunt: spots are where the frog lands; mysteries are the detective's rounds.
  'number-hunt': `
    const nh = await import('/src/games/number-hunt.js');
    const nl = await import('/src/games/number-line.js');
    const nhPuzzle = nh.generate(seed.seedFor(today, 'number-hunt'), 1);
    const spots = [0, ...nl.answers(nhPuzzle.line)];
    const mysteries = nhPuzzle.detective.rounds;
    const suspect = async (n) => { [...G.querySelectorAll('.nd-suspect')].find((node) => node.textContent === String(n)).click(); await wait(); };`,
  // playTurn() rolls once and fills the best open box (Old Turtle then plays at once).
  // playOn(missFirst) plays turns until the cards are full, adds the total (one
  // wrong total first if missFirst), and presses "All done".
  'frog-dice': `
    const game = await import('/src/games/frog-dice.js');
    const tap = async (node) => { node.click(); await wait(40); };
    const playTurn = async () => {
      await tap(G.querySelector('.fd-roll'));
      const dice = [...G.querySelectorAll('.fd-die')].map((die) => Number(die.dataset.value));
      if (dice.some((die) => !(die >= 1 && die <= 6))) throw new Error('Roll did not roll 5 dice');
      const open = [...G.querySelectorAll('button.fd-box:not(:disabled)')].map((node) => node.dataset.box);
      const best = open.reduce((a, b) => (game.scoreFor(b, dice) > game.scoreFor(a, dice) ? b : a));
      const box = G.querySelector('[data-box="' + best + '"]');
      await tap(box);
      if (game.scoreFor(best, dice) === 0) await tap(box); // a 0 box asks first
    };
    const playOn = async (missFirst = false) => {
      for (let turn = 0; turn < 13 && G.querySelector('.fd-adding').hidden; turn++) await playTurn();
      if (G.querySelector('.fd-adding').hidden) throw new Error('the cards were not full after 13 turns');
      const [, top, bottom] = G.querySelector('.fd-question').textContent.match(/(\\d+) \\+ bottom (\\d+)/);
      if (missFirst) await type(999);
      await type(Number(top) + Number(bottom));
      await tap(G.querySelector('.fd-next'));
    };`,
  'tangram-pond': `
        const game = await import("/src/games/tangram-pond.js");
    const puzzle = game.generate(seed.seedFor(today, "tangram-pond"), dayNumber);
    const order = puzzle.pieces.map((_, i) => i);
    // Tap a piece in the tray, then a place on the board.
    const put = async (piece, place) => {
      G.querySelector(\`[data-piece="\${piece}"]\`).click(); await wait(60);
      G.querySelector(\`[data-place="\${place}"]\`).dispatchEvent(new MouseEvent("click", { bubbles: true })); await wait(60);
    };`,
  // puzzle: today's Coin Shop; shopRounds: the shop part's rounds. pick(cents) taps a change choice;
  // play(round) plays a shop round (a coin round taps the counting-up coins, then Check).
  'coin-shop': `
    const game = await import('/src/games/coin-shop.js');
    const shop = await import('/src/games/shop-change.js');
    const puzzle = game.generate(seed.seedFor(today, 'coin-shop'));
    const shopRounds = game.SHOP_ROUNDS.map((i) => puzzle.shop.rounds[i]);
    const pick = async (cents) => { [...G.querySelectorAll('.sc-choice')].find((choice) => choice.textContent === shop.money(cents)).click(); await wait(); };
    const give = async (round) => {
      for (const { coin } of shop.countUp(round.price, round.paid)) G.querySelector('.sc-tray .sc-' + coin).click();
      G.querySelector('.sc-check').click(); await wait();
    };
    const play = (round) => (round.kind === 'make' ? give(round) : pick(round.answer));`,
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
 * Magic Square: type one wrong number, then the right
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
