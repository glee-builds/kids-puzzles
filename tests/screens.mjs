// screens.mjs: open every screen in a real browser and check it draws.
//
// The other tests check puzzle logic. This one checks the screens: it
// starts the app, opens the home screen and every puzzle at phone size,
// and fails if a screen doesn't draw, shows the
// "Oops" message, logs an error, or (for a puzzle) doesn't fit the screen.
// At the end it turns its web server off and opens every screen again, to
// prove the app works with no internet.
// Some puzzles (see PLAYS below) are also played all the way to the end.
//
// The check always plays the same date (2026-11-13), so it gives the same
// result every day. To look at other days too (only whether each puzzle
// fits the screen), add how many:  node tests/screens.mjs --days=30
// To check one puzzle only (its screens, play, half-done and offline checks,
// with or without --days):  node tests/screens.mjs --only=maze
//
// Run it with:  node tests/screens.mjs
// It needs Google Chrome (GitHub's test computers have it) and nothing else.
// It is not a *.test.js file, so "node --test" doesn't run it.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import resumesA from './resumes-a.mjs';
import resumesB from './resumes-b.mjs';
import resumesC from './resumes-c.mjs';
import SETUP, { fillBlanks } from './play-setups.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PHONE = { width: 375, height: 667 };
const FIRST_DAY = [2026, 10, 13]; // year, month (0 = January), day
const ONLY = process.argv.find((arg) => arg.startsWith('--only='))?.split('=')[1]; // just this puzzle
const wanted = (game) => !ONLY || game === ONLY;
const DAYS = Number(process.argv.find((arg) => arg.startsWith('--days='))?.split('=')[1] || 1);
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

// ---------- A tiny web server for the app's files ----------

const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
  try {
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    response.end(body);
  } catch {
    response.writeHead(404).end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

// ---------- Start Chrome and talk to it ----------

const chromePath = [
  process.env.CHROME,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((path) => path && existsSync(path));
if (!chromePath) {
  console.error('Could not find Google Chrome. Set CHROME to its path.');
  process.exit(1);
}

const profile = mkdtempSync(join(tmpdir(), 'lily-pad-screens-'));
/** Start Chrome and wait for the address to talk to it on. */
function startChrome() {
  const chrome = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox', 'about:blank',
  ]);
  return new Promise((resolve, reject) => {
    let text = '';
    const tooSlow = setTimeout(() => { chrome.kill(); reject(new Error('Chrome did not start in 60 seconds')); }, 60000);
    chrome.stderr.on('data', (chunk) => {
      text += chunk;
      const found = text.match(/DevTools listening on (ws:\/\/\S+)/);
      if (found) {
        clearTimeout(tooSlow); // started: Chrome must keep running for the whole check
        resolve({ chrome, wsUrl: found[1] });
      }
    });
    chrome.on('exit', () => { clearTimeout(tooSlow); reject(new Error(`Chrome stopped early:\n${text}`)); });
  });
}
// A busy test computer is sometimes slow to start Chrome, so try 3 times before failing.
let chrome, wsUrl;
for (let attempt = 1; !chrome; attempt++) {
  try {
    ({ chrome, wsUrl } = await startChrome());
  } catch (error) {
    if (attempt === 3) throw error;
    console.log(`${error.message.split('\n')[0]}; trying again.`);
  }
}

const socket = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let nextId = 1;
const waiting = new Map();
const listeners = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && waiting.has(message.id)) {
    const { resolve, reject } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  } else {
    for (const listener of listeners) listener(message);
  }
};
/** Send Chrome a command and wait for its answer. */
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = nextId++;
  waiting.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params, sessionId }));
});

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const page = (method, params) => send(method, params, sessionId);
await page('Page.enable');
await page('Runtime.enable');
await page('Emulation.setDeviceMetricsOverride', { ...PHONE, deviceScaleFactor: 2, mobile: true });

/** Make every page think today is `offset` days after the first day (10 in the morning). */
let dateScript = null;
async function setDay(offset) {
  if (dateScript) await page('Page.removeScriptToEvaluateOnNewDocument', { identifier: dateScript });
  const [year, month, day] = FIRST_DAY;
  const source = `(() => {
    const Real = Date;
    const shift = new Real(${year}, ${month}, ${day + offset}, 10).getTime() - Real.now();
    window.Date = class extends Real {
      constructor(...args) { if (args.length) super(...args); else super(Real.now() + shift); }
      static now() { return Real.now() + shift; }
    };
  })();`;
  dateScript = (await page('Page.addScriptToEvaluateOnNewDocument', { source })).identifier;
}
await setDay(0);

// Errors the page logs or throws while a screen is open.
let errors = [];
listeners.push((message) => {
  if (message.method === 'Runtime.exceptionThrown') {
    const details = message.params.exceptionDetails;
    errors.push(details.exception?.description || details.text);
  }
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    errors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(' '));
  }
});

/** Run JavaScript in the page and get its value back. */
async function evaluate(expression) {
  const { result, exceptionDetails } = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  return result.value;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Open an address fresh, and wait until `ready` (a JavaScript test) is true. */
async function open(address, ready) {
  errors = [];
  await page('Page.navigate', { url: 'about:blank' });
  await page('Page.navigate', { url: `${origin}/${address}` });
  for (let tries = 0; tries < 100; tries++) {
    await sleep(100);
    try {
      if (await evaluate(`Boolean(window.lilyPadStarted) && (${ready})`)) return true;
    } catch { /* the page is still loading */ }
  }
  return false;
}

// ---------- Playing a puzzle to the end ----------

// Each of these runs inside the page and plays one puzzle until it is
// finished, the way a player would: tapping buttons and typing. `G` is the
// puzzle's area on the screen. Puzzles not listed here are only opened.
const HELPERS = `
  const wait = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));
  const key = (k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
  const type = async (text) => { for (const ch of String(text)) key(ch); key('Enter'); await wait(); };
  const message = () => G.querySelector('.message')?.textContent || '';
  const next = async () => { G.querySelector('.next-button:not([hidden])')?.click(); await wait(); };
  // Tap each of these buttons until one is right (the message starts with a check mark).
  const tapUntilRight = async (selector) => {
    for (const choice of G.querySelectorAll(selector)) {
      if (choice.disabled) continue;
      choice.click();
      await wait();
      if (message().startsWith('✓')) return;
    }
  };
  const seed = await import('/src/seed.js');
  const today = seed.dateKey();
  const dayNumber = Math.round((new Date(today) - new Date('2026-01-01')) / 86400000);
`;
const PLAYS = {
  'frog-dice': `
    // The whole game, then one wrong total before the right one.
    await playOn(true);`,
  'lily-pad-paths': `
        cell(puzzle.solution[0][1]).click(); await wait(30); // no animal is picked yet, so nothing happens
    if (G.querySelector('.lp-path')) throw new Error('a path started away from an animal');
    for (let pair = 0; pair < puzzle.pairs.length; pair++) await join(pair);`,
  'tangram-pond': `
        await put(0, order.find((j) => !game.fits(puzzle.pieces[0], puzzle.pieces[j]))); // a wrong place first
    if (G.querySelector(".tp-place-done")) throw new Error("a piece in the wrong place should stay in the tray");
    for (const i of order) await put(i, i);`,
  'guess-try-tell': `
        // Round 1: a tell that is wrong first (it only says "Look again"), then a wrong reason (crossed out), then the rest.
    const first = rounds[0];
    await tap('.gtt-guess .gtt-choice', 0);
    if (!G.querySelector('.gtt-explain')) throw new Error('a guess should be followed by "Why do you think so?"');
    await tap('.gtt-explain .gtt-choice', 0);
    await tryIt();
    const seen = first.kind === 'one' ? ['yes', 'no'].indexOf(game.outcomeOf(first)) : first.pick;
    await tap('.gtt-tell .gtt-choice', 1 - seen);
    if (!G.querySelector('.gtt-tell')) throw new Error('a wrong "what happened" should stay on that step');
    await tap('.gtt-tell .gtt-choice', seen);
    await tap('.gtt-why .gtt-choice', first.reasons.findIndex((r) => r.id !== first.answer));
    if (!G.querySelector('.gtt-crossed')) throw new Error('a wrong reason was not crossed out');
    await tap('.gtt-why .gtt-choice', why(first));
    if (!G.querySelector('.gtt-learn')) throw new Error("the idea of the day was not taught after the round");
    await next();
    for (const round of rounds.slice(1)) await playRound(round);`,
  'word-kinds': `
        await pick(game.KINDS.find((kind) => kind !== rounds[0].tags[rounds[0].target])); // one wrong answer first
    for (const round of rounds) await playRound(round);`,
  'word-builder': `
        const game = await import('/src/games/word-builder.js');
    const items = (await (await fetch('/data/word-builder.json')).json()).items;
    const { rounds } = game.generate(seed.seedFor(today, 'word-builder'), items, dayNumber, 1);
    // One wrong meaning first (round 1 is a meaning round), then every round to the end.
    [...G.querySelectorAll('.wb-choice')].find((choice) => choice.textContent !== rounds[0].answer).click(); await wait();
    for (let round = 0; round < 4; round++) { await tapUntilRight('.wb-choice'); await next(); }`,
  'shop-change': `
        await pick(rounds[0].choices.find((cents) => cents !== rounds[0].answer)); // a wrong pick first
    for (const round of rounds) { await play(round); await next(); }`,
  'number-detective': `
        const game = await import('/src/games/number-detective.js');
    const rounds = game.generate(seed.seedFor(today, 'number-detective')).rounds;
    const tap = async (n) => { [...G.querySelectorAll('.nd-suspect')].find((suspect) => suspect.textContent === String(n)).click(); await wait(); };
    const wrong = (round) => round.suspects.find((n) => n !== round.answer);
    await tap(wrong(rounds[0])); // a wrong suspect first: it is crossed out
    if (G.querySelectorAll('.nd-crossed:disabled').length !== 1) throw new Error('the wrong suspect was not crossed out');
    for (const round of rounds) { await tap(round.answer); await next(); }`,
  'share-it-out': `
        G.querySelector('.sh-check').click(); await wait(); // a wrong answer first: nothing is shared yet
    for (let round = 0; round < 3; round++) {
      const all = G.querySelector('.sh-all');
      while (!all.disabled) all.click();
      G.querySelector('.sh-check').click(); await wait();
      await tapUntilRight('.sh-choice'); await next();
    }`,
  'place-value': `
        G.querySelector('.pv-check')?.click(); await wait(); // a wrong answer first: no blocks yet (level 1 starts with a "build" round)
    for (let round = 0; round < 4; round++) await playRound();`,
  'hoop-shots': `
    const court = G.querySelector('.hs-court');
    const score = () => G.querySelector('.hs-score').textContent;
    const said = () => G.querySelector('.hs-message').textContent;
    // Shoot, then wait until the ball has landed (the score or the message changes).
    const shoot = async (go) => { const before = score() + said(); go(); for (let i = 0; i < 80 && score() + said() === before; i++) await wait(100); };
    const enter = () => court.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    // A miss first: a short flick falls in front of the hoop.
    const box = court.getBoundingClientRect();
    const at = { clientX: box.left + box.width / 2, clientY: box.bottom - 20, pointerId: 1, bubbles: true };
    await shoot(() => { court.dispatchEvent(new PointerEvent('pointerdown', at)); court.dispatchEvent(new PointerEvent('pointerup', { ...at, clientY: at.clientY - 25 })); });
    if (score() !== '0 of 20') throw new Error('a short flick should miss');
    // Then the keyboard's starting shot, which scores 2, until 20.
    for (let shot = 0; shot < 12 && !G.classList.contains('finished'); shot++) await shoot(enter);`,
  'pattern-train': `
    for (let train = 0; train < 4; train++) { await tapUntilRight('.pt-choice'); await next(); }`,
  'fraction-pizza': `
    G.querySelector('.fp-check')?.click(); await wait(); // a wrong answer first, if round 1 is a "make" round
    for (const round of rounds) await playRound(round);`,
  'memory-match': `
    await turn(of(0)[0]); await turn(of(1)[0]); // two that don't match first
    for (let pair = 0; pair < pairs; pair++) await findPair(pair);`,
  'pond-sudoku': `
    await place(puzzle.hidden[0], 1); // a wrong animal first
    for (const id of puzzle.hidden) await place(id);`,
  'dot-to-dot': `
    const dots = [...G.querySelectorAll('.dd-dot')];
    dots.at(-1).click(); await wait(60); // a wrong dot first
    for (const dot of dots) { dot.click(); await wait(60); }`,
  'magic-square': fillBlanks('magic-square'),
  'number-pyramid': fillBlanks('number-pyramid'),
  'number-line': `
    const game = await import('/src/games/number-line.js');
    const spots = game.positions(game.generate(seed.seedFor(today, 'number-line')));
    for (const spot of spots.slice(1)) await type(spot);`,
  'mystery-word': `
    // A made-up word gets a kind message and doesn't use up a try.
    await type('zzzzz'); await wait(350);
    if (!/real word/.test(G.querySelector('.wg-message').textContent)) throw new Error('a made-up word was not turned away kindly');
    if (G.querySelector('.wg-tile[class*="mark-"]')) throw new Error('a made-up word used up a try');
    for (let i = 0; i < 5; i++) key('Backspace');
    // None of these is ever the mystery word.
    const realGuesses = ['zebra', 'happy', 'pizza', 'lemon', 'robot', 'candy'];
    for (let guess = 0; guess < 6; guess++) {
      await type(realGuesses[guess]); await wait(350);
      // After the third wrong guess the clue sentence shows, and the screen must still fit.
      if (guess === 2) {
        if (!G.querySelector('.wg-sentence')) throw new Error('no clue sentence after 3 wrong guesses');
        // Try the longest sentence in the list too.
        G.querySelector('.wg-sentence').textContent = 'Clue: The ___ moved slowly across the leaf, leaving a shiny line.';
        await wait();
        if (document.documentElement.scrollHeight > innerHeight) throw new Error('the clue sentence makes the screen ' + (document.documentElement.scrollHeight - innerHeight) + 'px too tall');
      }
    }`,
  'clock-time': `
    for (let clock = 0; clock < 5; clock++) { await tapUntilRight('.ct-choice'); await next(); }`,
  'math-mix-ups': `
    for (let round = 0; round < 3; round++) { await tapUntilRight('.mm-choice'); await next(); }`,
  'graph-it': `
    const game = await import('/src/games/graph-it.js');
    const [, build, , spot] = game.generate(seed.seedFor(today, 'graph-it')).rounds;
    await tapUntilRight('.gi-choice'); await next();
    // Build the graph: one wrong try first, then press + on each bar until it matches the story.
    G.querySelector('.gi-check').click(); await wait();
    build.values.forEach((value, i) => { for (let n = 0; n < value / build.step; n++) G.querySelectorAll('[aria-label^="More"]')[i].click(); });
    G.querySelector('.gi-check').click(); await wait(); await next();
    await tapUntilRight('.gi-choice'); await next();
    // The spot: the turned-around one first (a miss), then the right one.
    G.querySelector('[data-across="' + spot.up + '"][data-up="' + spot.across + '"]')?.click(); await wait();
    G.querySelector('[data-across="' + spot.across + '"][data-up="' + spot.up + '"]').click();`,
  'coin-count': `
    const game = await import('/src/games/coin-count.js');
    const rounds = game.generate(seed.seedFor(today, 'coin-count')).rounds;
    await type(99); await type(98);          // two misses on the first handful
    for (const round of rounds) { await type(round.total); await next(); }`,
  'bug-groups': `
    await tapUntilRight('.grp-picture'); await next();
    for (const pad of G.querySelectorAll('button.grp-pad')) pad.click();
    await wait();
    await tapUntilRight('.grp-choice'); await next();
    const [, pads, bugs] = G.querySelector('.grp-ask').textContent.match(/(\\d+) × (\\d+)/);
    const more = G.querySelectorAll('[aria-label^="More"]');
    for (let i = 1; i < Number(pads); i++) more[0].click();
    for (let i = 1; i < Number(bugs); i++) more[1].click();
    G.querySelector('.grp-check').click();`,
  'garden-rows': `
    for (const row of G.querySelectorAll('button.gr-row')) row.click();
    await wait();
    await tapUntilRight('.grp-choice'); await next();
    G.querySelector('.gr-turn').click(); await wait(900);
    await tapUntilRight('.grp-choice'); await next();
    await tapUntilRight('.grp-choice');`,
  'spell-it': `
    const game = await import('/src/games/spell-it.js');
    const { words } = await (await fetch('/data/spelling.json')).json();
    const rounds = game.generate(seed.seedFor(today, 'spell-it'), words, dayNumber).rounds;
    for (const round of rounds) {
      if (round.kind === 'spell') { await type('zzzzz'); await type(round.word); } // one miss, then right
      else await tapUntilRight('.sp-choice');
      await next();
    }`,
  'end-marks': `
    for (let round = 0; round < 3; round++) { await tapUntilRight('.em-mark'); await next(); }
    for (let tries = 0; tries < 3; tries++) {            // three misses: the answer is shown
      G.querySelector('.em-spot:not(:disabled)')?.click();
      G.querySelector('.em-check')?.click(); await wait();
      G.querySelector('.em-spot-on:not(:disabled)')?.click();
    }
    await next();
    for (let tries = 0; tries < 3 && G.querySelector('.em-check'); tries++) {
      for (const line of G.querySelectorAll('.em-line')) line.querySelector('button').click();
      G.querySelector('.em-check').click(); await wait();
    }`,
};

// After the celebration card of a played puzzle: open the gift, close the
// card, and check the way back to the puzzles. Each throws if something is wrong.
const AFTERS = {
  'frog-dice': `
    document.getElementById('gift').click(); await wait();
    document.getElementById('done-close').click(); await wait();
    const back = G.querySelector('.fd-next');
    if (back.hidden || !back.textContent.includes('Back to puzzles')) throw new Error('after the gift there is no "Back to puzzles" button');
    if (document.documentElement.scrollHeight > innerHeight) throw new Error('the end of the game is too tall for the screen');
    back.click(); await wait(300);
    if (location.hash || document.getElementById('home').hidden) throw new Error('"Back to puzzles" did not go back to the puzzles');`,
};

// Short pokes at puzzles that aren't played to the end: do something a
// player might, and let the error check catch a crash.
const POKES = {
  // Change each letter of the first word to q, x, and z: most are not words,
  // which makes the ladder wiggle and say so.
  'word-ladder': `
    for (const letter of 'qxz') {
      for (let k = 0; k < 3; k++) {
        G.querySelectorAll('button.wl-tile')[k]?.click(); await wait(40);
        key(letter); await wait(60);
      }
    }
    if (!message()) throw new Error('typing letters did nothing');`,
};

// The puzzles that have levels. Each is also opened at its top level.
// (A saved level above a puzzle's top is treated as its top.)
const TOP_LEVELS = ['guess-try-tell', 'lily-pad-paths', 'word-kinds', 'word-builder', 'shop-change', 'number-detective', 'share-it-out', 'place-value', 'pattern-train', 'fraction-pizza', 'memory-match', 'pond-sudoku', 'math-mix-ups', 'graph-it', 'clock-time', 'coin-count', 'letter-scramble', 'word-search', 'spell-it', 'end-marks', 'number-pyramid', 'magic-square', 'fact-families', 'bug-groups', 'garden-rows'];

// Half-done puzzles: `play` plays part of a puzzle; then the page is
// loaded again and `check` must be true: the puzzle picked up where it
// left off. `doneDots(n)` is true when n rounds show as finished. Where
// there is a `finish`, it plays the rest, and the puzzle must end as usual.
const DONE_DOTS = `const doneDots = (n) => G.querySelectorAll('.so-dot-done').length === n;`;
const RESUMES = {
  'mystery-word': {
    play: `await type('zebra'); await wait(350); await type('happy'); await wait(350);`,
    check: `[...G.querySelectorAll('.wg-tile')].slice(0, 10).map((tile) => tile.textContent.toLowerCase()).join('') === 'zebrahappy'`,
    finish: `for (const word of ['pizza', 'lemon', 'robot', 'candy']) { await type(word); await wait(350); }`,
  },
  'bug-groups': { play: `await tapUntilRight('.grp-picture'); await next();`, check: `doneDots(1) && !G.querySelector('.grp-picture')` },
  'garden-rows': {
    play: `for (const row of G.querySelectorAll('button.gr-row')) row.click(); await wait(); await tapUntilRight('.grp-choice'); await next();`,
    check: `doneDots(1) && Boolean(G.querySelector('.gr-turn'))`,
  },
  'spell-it': { play: `await tapUntilRight('.sp-choice'); await next();`, check: `doneDots(1)` },
  'math-mix-ups': { play: `G.querySelector('.mm-heat-2').click(); await wait(); await tapUntilRight('.mm-choice'); await next();`, check: `doneDots(1) && G.querySelector('.mm-heat-on').textContent.includes('Spicy')` },
  'graph-it': { play: `await tapUntilRight('.gi-choice'); await next();`, check: `doneDots(1) && Boolean(G.querySelector('.gi-check'))` },
  'end-marks': { play: `await tapUntilRight('.em-mark'); await next(); await tapUntilRight('.em-mark'); await next();`, check: `doneDots(2)` },
  'clock-time': {
    play: `for (let clock = 0; clock < 3; clock++) { await tapUntilRight('.ct-choice'); await next(); }`,
    check: `doneDots(3)`,
    finish: `for (let clock = 0; clock < 2; clock++) { await tapUntilRight('.ct-choice'); await next(); }`,
  },
  'coin-count': {
    play: `const game = await import('/src/games/coin-count.js');
      await type(game.generate(seed.seedFor(today, 'coin-count')).rounds[0].total); await next();`,
    check: `doneDots(1) && G.querySelector('.cc-entry').textContent === '?¢'`,
    finish: `const game = await import('/src/games/coin-count.js');
      for (const round of game.generate(seed.seedFor(today, 'coin-count')).rounds.slice(1)) { await type(round.total); await next(); }`,
  },
  'word-search': {
    // Trace the first two words by pressing on their first and last letters.
    play: `const game = await import('/src/games/word-search.js');
      const { themes } = await (await fetch('/data/search-themes.json')).json();
      const puzzle = game.generate(seed.seedFor(today, 'word-search'), themes, dayNumber);
      const at = ([r, c]) => { const box = G.querySelector('[data-r="' + r + '"][data-c="' + c + '"]').getBoundingClientRect(); return { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, pointerId: 1, bubbles: true }; };
      const grid = G.querySelector('.ws-grid');
      for (const { cells } of puzzle.placed.slice(0, 2)) {
        grid.dispatchEvent(new PointerEvent('pointerdown', at(cells[0])));
        grid.dispatchEvent(new PointerEvent('pointermove', at(cells.at(-1))));
        grid.dispatchEvent(new PointerEvent('pointerup', at(cells.at(-1))));
        await wait();
      }`,
    check: `G.querySelectorAll('.ws-word-found').length === 2`,
  },
  ...resumesA, ...resumesB, ...resumesC,
};

// How each played puzzle should be rated, given how PLAYS plays it.
const EXPECTED = {
  'number-line': 'easy',   // every answer right the first time
  'mystery-word': 'hard',  // never found: the word is shown
  'end-marks': 'hard',     // two rounds are shown after 3 misses
  'coin-count': 'ok',      // two misses, no totals shown
  'frog-dice': 'ok',       // one wrong total at the end, none shown
};

// ---------- The checks ----------

const problems = [];
let checked = 0;
let serverIsOff = false;

async function checkScreen(label, address, { ready, fits, play, poke, tip }) {
  checked++;
  const ok = await open(address, ready);
  await sleep(150); // let anything late (fonts, a first draw) settle
  const found = [];
  if (!ok) found.push('did not finish drawing in 10 seconds');
  // A puzzle opened for the first time shows "How to play" first.
  if (ok && tip) {
    const lines = await evaluate('document.querySelectorAll(".view:not([hidden]) .how-line").length');
    if (lines < 2) found.push('did not show its "How to play" card');
    await evaluate('document.querySelector(".view:not([hidden]) .how-ok")?.click()');
    await sleep(100);
    if (await evaluate('Boolean(document.querySelector(".view:not([hidden]) .how-to"))')) found.push('"Got it!" did not close the card');
  }
  const text = await evaluate('document.querySelector(".view:not([hidden])")?.innerText || ""');
  if (text.includes('Oops, the puzzle could not load')) found.push('shows the "Oops, the puzzle could not load" message');
  if (text.trim().length < 10) found.push('is nearly empty');
  if (fits) {
    const height = await evaluate('document.documentElement.scrollHeight');
    if (height > PHONE.height) found.push(`is ${height}px tall, taller than a ${PHONE.height}px phone screen`);
  }
  if (ok && play) {
    try {
      await evaluate(`(async () => { const G = document.getElementById('game-${play}'); ${HELPERS} ${SETUP[play] || ''} ${PLAYS[play]} })()`);
      await sleep(900); // the celebration card comes up a moment after the last answer
      if (await evaluate('document.getElementById("done").hidden')) found.push('was played to the end, but the celebration card did not appear');
      else if (await evaluate('document.getElementById("gift").hidden')) found.push('finished, but there was no gift');
      else {
        // How it went (easy, ok, or hard) should be saved for the grown-up page and levels.
        const saved = await evaluate(`JSON.parse(localStorage.getItem('kids-puzzles.progress')).results?.['${play}']?.[0]?.score || ''`);
        if (!['easy', 'ok', 'hard'].includes(saved)) found.push('finished, but how it went was not saved');
        else if (EXPECTED[play] && saved !== EXPECTED[play]) found.push(`was saved as "${saved}", but the way it was played should be "${EXPECTED[play]}"`);
        else if (AFTERS[play]) await evaluate(`(async () => { const G = document.getElementById('game-${play}'); ${HELPERS} ${AFTERS[play]} })()`);
      }
    } catch (error) {
      found.push(`could not be played: ${String(error.message).split('\n')[0]}`);
    }
  }
  if (ok && POKES[poke]) {
    try {
      await evaluate(`(async () => { const G = document.getElementById('game-${poke}'); ${HELPERS} ${POKES[poke]} })()`);
    } catch (error) {
      found.push(`broke when poked: ${String(error.message).split('\n')[0]}`);
    }
  }
  for (const error of errors) found.push(`logged an error: ${String(error).split('\n')[0]}`);
  if (found.length) problems.push(`${label}: ${found.join('; ')}`);
  console.log(`${found.length ? '✗' : '✓'} ${label}${play ? ' (played to the end)' : ''}`);
}

try {
  // The home screen lists every puzzle, so the list of puzzles comes from it.
  await checkScreen('Home', '', { ready: 'document.querySelectorAll("#today-list a").length === 5' });
  const allGames = await evaluate('[...document.querySelectorAll("a.card-play")].map((card) => card.getAttribute("href").slice(1))');
  if (allGames.length < 10) problems.push(`Home: only ${allGames.length} puzzle cards`);
  const games = allGames.filter(wanted);
  if (!games.length) problems.push(`--only=${ONLY}: there is no puzzle called that`);

  // Each puzzle on the fixed date. Earlier days are checked once further down
  // (they use the same screens); add --days=30 to see whether more days fit.
  for (const game of games) {
    // Drawn means: the "Getting today's puzzle" line is gone and something replaced it.
    const ready = `!document.querySelector('#game-${game} .loading') && document.querySelector('#game-${game}').children.length > 0`;
    await checkScreen(game, `#${game}`, { ready, fits: true, play: PLAYS[game] ? game : null, poke: game, tip: true });
  }
  // The app's other screens; --only skips them.
  if (!ONLY) {
    await checkScreen('Sticker book', '#stickers', { ready: 'document.querySelectorAll(".sb-cover").length === 32' });
    // Tap a cover to open its page of 15 stickers, then go back to the covers.
    {
      checked++;
      const result = await evaluate(`(async () => {
        const count = (selector) => document.querySelectorAll('#game-stickers ' + selector).length;
        document.querySelectorAll('.sb-cover')[9].click();
        const page = [count('.sb-sticker'), count('.sb-cover'), document.querySelector('.sb-page').textContent];
        document.querySelector('.sb-back').click();
        return JSON.stringify({ page, covers: count('.sb-cover'), stickers: count('.sb-sticker') });
      })()`);
      const ok = result === JSON.stringify({ page: [15, 0, 'Dinosaurs and Magic0 of 15'], covers: 32, stickers: 0 });
      if (!ok) problems.push(`Sticker book page: tapping a cover and going back gave ${result}`);
      console.log(`${ok ? '✓' : '✗'} Sticker book (open a page, then back to the covers)`);
  }
  await checkScreen('For grown-ups', '#grown-ups', { ready: 'document.querySelectorAll(".gu-day").length === 28' });
  await checkScreen('Yesterday home', '?day=yesterday', { ready: 'document.getElementById("today-title").textContent.includes("Yesterday")' });
  // A week ago (the fixed date is a Friday, so 7 days back is a Friday too).
  await checkScreen('A week ago home', '?day=2026-11-06', { ready: 'document.getElementById("today-title").textContent === "Friday\'s 5" && document.querySelectorAll("#past-days a").length === 7' });
  await checkScreen('A week ago puzzle', '?day=2026-11-06#maze', { ready: 'Boolean(document.querySelector("#game-maze .mz-grid")) && document.querySelector(".yesterday-tag")?.textContent === "Friday\'s puzzle"', fits: true });
  await checkScreen('Too long ago home', '?day=2026-11-05', { ready: 'document.getElementById("today-title").textContent === "Today\'s 5"' });
  }

  // Puzzles with levels, at their top level: do they still draw and fit?
  const levels = Object.fromEntries(TOP_LEVELS.filter(wanted).map((game) => [game, { now: 9, was: 9, since: null }]));
  await evaluate(`(() => {
    const progress = JSON.parse(localStorage.getItem('kids-puzzles.progress'));
    localStorage.setItem('kids-puzzles.progress', JSON.stringify({ ...progress, levels: ${JSON.stringify(levels)} }));
  })()`);
  for (const game of TOP_LEVELS.filter(wanted)) {
    const ready = `!document.querySelector('#game-${game} .loading') && document.querySelector('#game-${game}').children.length > 0`;
    await checkScreen(`${game} (top level)`, `#${game}`, { ready, fits: true });
  }
  await evaluate(`(() => {
    const progress = JSON.parse(localStorage.getItem('kids-puzzles.progress'));
    localStorage.setItem('kids-puzzles.progress', JSON.stringify({ ...progress, levels: {} }));
  })()`);

  if (!ONLY) { // the new day and Refresh checks are not about one puzzle
    // A new day: the app is left open on a puzzle (as a home-screen app is),
    // the date changes, and the app comes back to the front. It should go
    // to the home screen with the new day's puzzles.
    checked++;
    {
      await open('#maze', `document.querySelector('#game-maze').children.length > 0`);
      const before = await evaluate('document.querySelector("#today-list").innerText');
      await setDay(1); // from the next page load on, it's tomorrow...
      await evaluate(`(() => {           // ...and for the page that's open now, too
        const Real = Date;
        const shift = 24 * 60 * 60 * 1000;
        window.Date = class extends Real {
          constructor(...args) { if (args.length) super(...args); else super(Real.now() + shift); }
          static now() { return Real.now() + shift; }
        };
        window.leftOpen = true;
        window.dispatchEvent(new Event('focus'));
      })()`);
      let problem = 'did not start the new day when the app came back to the front';
      for (let tries = 0; tries < 50 && problem; tries++) {
        await sleep(100);
        try {
          const now = await evaluate(`window.lilyPadStarted && !window.leftOpen && !location.hash && !document.getElementById('home').hidden
            ? document.querySelector('#today-list').innerText : ''`);
          if (now) problem = now === before ? 'started again, but still shows the old day\'s puzzles' : '';
        } catch { /* the page is loading */ }
      }
      await setDay(0);
      if (problem) problems.push(`New day: ${problem}`);
      console.log(`${problem ? '✗' : '✓'} New day (left open overnight, then brought back)`);
  }

    // The Refresh button: from yesterday's puzzles, it should load the app again on today's home screen.
    checked++;
    {
      await open('?day=yesterday', 'document.getElementById("today-title").textContent.includes("Yesterday")');
      await evaluate(`(() => { window.leftOpen = true; document.getElementById('refresh').click(); })()`);
      let problem = 'the Refresh button did not load the app again';
      for (let tries = 0; tries < 50 && problem; tries++) {
        await sleep(100);
        try {
          if (await evaluate(`Boolean(window.lilyPadStarted) && !window.leftOpen && !location.search && document.getElementById('today-title').textContent === "Today's 5"`)) problem = '';
        } catch { /* the page is loading */ }
      }
      if (problem) problems.push(`Refresh: ${problem}`);
      console.log(`${problem ? '✗' : '✓'} Refresh button`);
    }
  }

  // Half-done puzzles: play part of one, load the page again, and see that it picked up.
  for (const [game, { play, check, finish }] of Object.entries(RESUMES).filter(([game]) => wanted(game))) {
    checked++;
    const ready = `!document.querySelector('#game-${game} .loading') && document.querySelector('#game-${game}').children.length > 0`;
    const inPage = (code) => evaluate(`(async () => { const G = document.getElementById('game-${game}'); ${HELPERS} ${DONE_DOTS} ${SETUP[game] || ''} ${code} })()`);
    let problem = '';
    try {
      await evaluate(`(() => {
        localStorage.removeItem('kids-puzzles.half-done');
        const progress = JSON.parse(localStorage.getItem('kids-puzzles.progress'));
        const finished = Object.fromEntries(Object.entries(progress.finished).map(([day, games]) => [day, games.filter((name) => name !== '${game}')]));
        localStorage.setItem('kids-puzzles.progress', JSON.stringify({ ...progress, finished }));
      })()`);
      if (!await open(`#${game}`, ready)) problem = 'did not draw';
      else {
        await inPage(play);
        await sleep(300);
        if (!await open(`#${game}`, ready)) problem = 'did not draw after loading again';
        else if (await evaluate(`document.getElementById('game-${game}').dataset.resumed`) !== 'yes') problem = 'started over instead of picking up';
        else if (!await inPage(`return ${check};`)) problem = 'picked up, but not where it left off';
        else if (finish) {
          await inPage(finish);
          await sleep(900);
          const ended = await evaluate(`!document.getElementById('done').hidden
            && Object.values(JSON.parse(localStorage.getItem('kids-puzzles.progress')).finished).some((games) => games.includes('${game}'))
            && !JSON.parse(localStorage.getItem('kids-puzzles.half-done') || '{"games":{}}').games['${game}']`);
          if (!ended) problem = 'picked up, but could not be finished afterward';
        }
      }
    } catch (error) {
      problem = `broke: ${String(error.message).split('\n')[0]}`;
    }
    for (const error of errors) problem += `${problem ? '; ' : ''}logged an error: ${String(error).split('\n')[0]}`;
    if (problem) problems.push(`${game} (half-done): ${problem}`);
    console.log(`${problem ? '✗' : '✓'} ${game} (half-done, then loaded again${finish ? ', then finished' : ''})`);
  }
  await evaluate(`localStorage.removeItem('kids-puzzles.half-done')`);

  // Turning the device: a maze opened on an upright screen is made again,
  // wide, when the screen turns sideways (and does not sit small in the middle).
  if (wanted('maze-2')) {
    checked++;
    let problem = '';
    const grid = () => evaluate(`(() => { const style = getComputedStyle(document.querySelector('#game-maze-2 .mz-grid')); return [Number(style.getPropertyValue('--cols')), Number(style.getPropertyValue('--rows'))]; })()`);
    try {
      if (!await open('#maze-2', `Boolean(document.querySelector('#game-maze-2 .mz-grid'))`)) problem = 'did not draw';
      else {
        const [cols, rows] = await grid();
        if (!(rows > cols)) problem = `upright, but ${cols} across and ${rows} down`;
        await page('Emulation.setDeviceMetricsOverride', { width: PHONE.height, height: PHONE.width, deviceScaleFactor: 2, mobile: true });
        await sleep(800);
        const [wide, tall] = await grid();
        if (!problem && !(wide > tall)) problem = `turned sideways, but still ${wide} across and ${tall} down`;
      }
    } catch (error) {
      problem = `broke: ${String(error.message).split('\n')[0]}`;
    }
    await page('Emulation.setDeviceMetricsOverride', { ...PHONE, deviceScaleFactor: 2, mobile: true });
    await sleep(800);
    for (const error of errors) problem += `${problem ? '; ' : ''}logged an error: ${String(error).split('\n')[0]}`;
    if (problem) problems.push(`maze-2 (turned): ${problem}`);
    console.log(`${problem ? '✗' : '✓'} maze-2 (turned sideways, made again to fit)`);
  }

  // Offline: wait until the service worker has saved every file, turn the
  // web server off, and open every screen again. Nothing can come from the
  // network now, so each screen has to come from what was saved.
  await open('', 'true');
  const saved = await evaluate(`(async () => {
    await navigator.serviceWorker.ready;
    for (let tries = 0; tries < 100; tries++) {
      const names = await caches.keys();
      const count = names.length ? (await (await caches.open(names[0])).keys()).length : 0;
      if (count >= 40) return count;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return 0;
  })()`);
  if (!saved) problems.push('Offline: the service worker did not save the app\'s files');
  await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
  serverIsOff = true;
  await checkScreen('Home (offline)', '', { ready: 'document.querySelectorAll("#today-list a").length === 5' });
  for (const game of games) {
    const ready = `!document.querySelector('#game-${game} .loading') && document.querySelector('#game-${game}').children.length > 0`;
    await checkScreen(`${game} (offline)`, `#${game}`, { ready });
  }
  if (!ONLY) await checkScreen('Sticker book (offline)', '#stickers', { ready: 'document.querySelectorAll(".sb-cover").length === 32' });

  // More days, if asked for: does each puzzle still fit the screen?
  // (They are served from what the service worker saved, since the server is off.)
  for (let offset = 1; offset < DAYS; offset++) {
    await setDay(offset);
    for (const game of games) {
      const ready = `!document.querySelector('#game-${game} .loading') && document.querySelector('#game-${game}').children.length > 0`;
      await checkScreen(`${game} (day +${offset})`, `#${game}`, { ready, fits: true, tip: false });
    }
  }
} finally {
  socket.close();
  chrome.kill();
  if (!serverIsOff) server.close();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold a file; the folder is temporary */ }
}

if (problems.length) {
  console.error(`\n${problems.length} of ${checked} screens have a problem:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`\nAll ${checked} screens draw, fit a phone, and log no errors.`);
