# kids-puzzles: working rules for Claude Code

Shared rules for all coding projects are in `../CLAUDE.md`. This file adds the rules for this project. The full decision history is in `docs/decisions.md`; when a decision changes, update that file and note why.

## Working with the owner

- The owner is learning Git and GitHub through this project. Claude writes the code; the owner reviews and merges.
- Explain each change in plain language before and after making it. Name the Git or GitHub concept being used (commit, branch, pull request, merge) and what it does in one or two sentences.
- Keep changes small. One pull request does one thing.
- Ask before adding any dependency, tool, or service.
- **Never commit directly to `main`.** Phase 0 (the first commit) was the only exception. All work goes on a branch and reaches `main` through a pull request that the owner merges.
- `main` is protected on GitHub (set 2026-11-08): changes only arrive through a pull request, the `test` check must pass before merging, and `main` can't be force-pushed or deleted. The rules apply to admins too.

## Locked decisions

- **Platform:** web app, installable to the phone home screen as a PWA. It works offline: `sw.js` (the service worker) saves every file and uses the newest copy whenever the phone is online. No App Store.
- **Code:** plain HTML, CSS, and JavaScript ES modules. No framework, no build step, no npm packages. Every file must stay readable for a beginner.
- **Hosting:** GitHub Pages, deployed from the root of `main`.
- **Repo:** public, named `kids-puzzles`. Nothing sensitive goes in it.
- **Daily puzzles:** generated in the browser using today's date as a seed (`src/seed.js`). Same date, same puzzles. No server, no database.
- **Levels:** puzzles with `levels` in `GAMES` (for example Magic Square and Times Garden; not the Maze, which is one size) each keep their own level in saved progress: up after 3 easy days in a row, down after 2 hard ones, starting the next day (`recordResult` and `levelOf` in `src/progress.js`). Same date and same level, same puzzle. Every game's `render` calls `onDone({ status, misses, helped })`; that is how a day is rated easy, ok, or hard.
- **Progress:** stored in the browser's `localStorage`. One player, no accounts. Optional sync (`src/sync.js`, off until a grown-up turns it on on the grown-up page; approved 2026-12-05) keeps a copy on the family's own sync service (a Cloudflare Worker in the private `pond-sync` repo), keyed by a four-word code. `mergeProgress` in `src/progress.js` puts two devices' progress together so nothing is lost: a new field in progress needs a rule there and a test in `tests/merge.test.js`. Duck Pond and Tadpole Tales share the service and a copy of `src/sync.js`.
- **Times puzzles:** Times Garden (`src/games/times-garden.js`, since 2026-12-20) plays 2 rounds of Bug Groups and then 2 of Garden Rows as one puzzle (`playParts` in `src/parts.js`); the two old files are its parts and pick group sizes from `src/times.js` by level. Orange text means how many groups; teal (`--size-ink`) means how many in each.
- **Math Mix-Ups:** two levels, shown as heats: Mild (about 2nd grade) and Spicy (about 3rd to 4th grade). The player picks with a switch on the puzzle screen (`session.level` and `session.setLevel` from `src/app.js`); the pick is saved as the puzzle's level. Spicy makes the thinking harder, not the numbers: times facts stay within 9 × 9, and adding or taking away stays below 100. A new kind of round goes in `KINDS`, `DECKS`, `MAKERS`, and `DRAW` in `src/games/math-mix-ups.js`, with a mild and a spicy form. No round repeats within 60 days: each kind deals the next card of its deck each time it comes around, and every deck must stay longer than the times its kind comes in 60 days (a test checks).
- **Science:** Guess, Try, Tell (`src/games/guess-try-tell.js`) runs experiments on the screen. Each day is one test and one idea (`concepts` in the data; floating, magnets, and the balance take turns). A round: guess (with praise), explain the guess, try it, tell what happened, pick why, then a short teaching card on the day's idea. A guess or an explanation is never a miss; only a wrong reason (or an unfair test at level 3) counts. A day stays at about 2 to 3 minutes. Objects and reasons are in `data/experiments.json`; each object's two wrong reasons must predict the other result, and every day starts with a surprise (a big thing that floats, a metal thing that doesn't stick) so the game never teaches a myth.
- **Spoken words:** Spell It's "Hear it" uses the device's built-in voice (`speechSynthesis`), approved 2026-11-13. `src/voice.js` picks the most natural English voice on the device and skips any voice that isn't stored on the device, so it makes no network request. Don't add other speech or audio services.
- **Groups:** puzzles are in five groups (`GROUPS` in `src/app.js`): Spelling, Reading, Numbers, Everyday Math, and Just for Fun (the Maze, Dot to Dot, Pond Sudoku, Memory Match, Guess, Try, Tell, Frog Dice, and the other fun puzzles). Each has a color and a shape (`.kind-...` in `styles.css`).
- **Today's set:** the home screen leads with 5 puzzles for the day (`src/today.js`); all puzzles stay under "All puzzles". A new game joins a group and the rotation through its `kind` in `GAMES`.
- **Sticker gifts:** the first finish of each puzzle each day gives a gift with a new sticker (`src/stickers.js`; never a repeat). The sticker book is the `#stickers` screen: 32 pages of 15. It opens to covers (a tile for each page); tapping one opens that page (`drawStickerBook` in `src/sticker-book.js`). Stickers are emoji from 2019 or earlier; no image files. A sticker is saved by its page and place, so new pages go at the end and existing stickers never move (a test pins the first 16 pages). When the book is full, gifts are shiny copies (a gold edge; `shiny` in saved progress) until every sticker is shiny, then rainbow copies (an edge in rainbow colors that follows the sticker's shape, drawn by `stickerArt` in `src/sticker-book.js`; `rainbow`) until every sticker is rainbow.
- **Earlier days:** under Today's 5, the home screen has a row of the 7 days before today; each opens `?day=2026-11-20` (for example), which plays that day's puzzles (`playDay` and `PAST_DAYS` in `src/app.js`). `?day=yesterday` works too, and after a missed day a link offers yesterday. Finishing a puzzle fills in that day: the frog hops, and yesterday also joins the days in a row (catching up in `src/progress.js`). Nothing older than 7 days.
- **Difficulty:** lives in data, not code. Hand-curated word lists by level in `data/words/` (JSON).
- **Game modules:** each game is one file in `src/games/` that exports:
  - `generate(seed, words)`: build a puzzle (word games get their word list passed in)
  - `check(state, answer)`: judge a move or answer
  - `verify(puzzle)`: confirm a puzzle is valid and solvable
  - `render(container, puzzle, onDone, session)`: draw it and call `onDone({ status, misses, helped })` when finished. To let a half-done puzzle pick up after a reload, call `session.save?.(snapshot)` as it goes and restore from `session.saved` at the start; add a check for it to `RESUMES` in `tests/screens.mjs`

  Adding a game means adding its file and one entry in the `GAMES` list in `src/app.js` (title, kind, legend, the data it needs, and the picture for its card). The game's card and screen are built from that entry. Add any new file (game, data, image) to `FILES` in `sw.js` too, so it works offline; `tests/offline.test.js` fails if one is missing.
- **Testing:** Node's built-in test runner (`node --test`), no test libraries. One test file per game in `tests/`, plus seed tests. GitHub Actions runs the tests on every pull request and after each merge (`.github/workflows/tests.yml`); check that the pull request shows a green check before merging. `node tests/screens.mjs` (also run on GitHub) opens every screen in headless Chrome at phone size on a fixed date and fails if one doesn't draw, logs an error, or (for a puzzle) is taller than 667px; add `--days=30` to check more days, and `--only=maze` for one puzzle.

## Phone-first design rules

- Portrait layout, designed for a phone screen first. Tap targets at least 48px.
- Word games use a custom on-screen letter keyboard, never the system keyboard.
- Feedback uses color plus a shape or icon, never color alone.
- Use original names, visuals, and colors. Do not use names, logos, or color schemes from existing commercial games.
- Word games are aimed at about a 2nd to 3rd grade reading level (changed 2026-11-08; see `docs/decisions.md`). Mystery Word uses 5-letter words from `data/words/level-3.json`, and a guess must be a real word in `data/words/guesses.json` (a made-up word gets a kind message and doesn't use a try).
- No timers and no penalties. Use encouraging messages and one celebration at the end of the daily set.
- No crosswords for now (too small on a phone). Mazes use finger tracing; the Maze screen has two a day, one after the other (since 2026-12-20; they were Maze 1 and Maze 2), both 20 by 20 with a different outline each (there was a 30 by 30 Big Maze until 2026-11-15; its paths were too narrow to trace well, even on an iPad). The numbers are the size of a square one: each maze is made in the shape of the screen it is opened on (`gridFor`), tall on a phone and wide on an iPad held sideways, with about the same number of squares. A maze that is showing is made again when the screen changes shape (`refitMaze` in `src/app.js`).

## Privacy (a child holds this phone)

- No analytics, no ads, no tracking.
- No external network requests: no CDNs, web fonts, or third-party scripts. Everything is served from this repo. The one exception is sync, to the family's own service, and only after a grown-up turns it on.
- No links out of the app.
- No child names anywhere in the repo, including code, comments, commit messages, and docs.

## Repo layout

```
index.html          home screen: the pond, Today's 5, and room for the cards
styles.css
src/app.js          the GAMES list, game screens, streak, navigation
src/seed.js         date -> repeatable random numbers
src/games/          one file per game
src/ui.js           screen helpers the games share (buttons, number pad, the
                    fill-in screen, tracing, drag-or-tap)
src/voice.js        reading aloud: picks the device's best voice
src/stickers.js     the sticker book: pages, stickers, and which gift comes next
src/sticker-book.js how stickers and the sticker book are drawn
src/today.js        which 5 puzzles make up Today's set
src/sync.js         sync between devices: the code, and sending progress to the family's sync service
src/times.js        which times facts the multiplication puzzles use, by stage
src/rounds.js       nextRound: right moves on, the third miss shows the answer
sw.js               service worker: offline play, newest files when online
data/words/         curated word lists by level (JSON)
tests/              one test file per game, plus seed tests; helpers.js has
                    everyDay, which checks every day for two years
docs/decisions.md   decisions log
.github/workflows/  GitHub Actions: runs the tests on every pull request
```

## Preview locally

`python3 -m http.server 8000`, then open http://localhost:8000.
