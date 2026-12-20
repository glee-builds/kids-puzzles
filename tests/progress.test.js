// Tests for src/progress.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyProgress, daysBetween, recordFinish, currentStreak, isFinished, addSticker, rate, recordResult, levelOf, trend, recordReview, dueItems, weekSummary, itemsThisWeek, RESULTS_KEPT, load, save, STORAGE_KEY, KEEP_DAYS, toBackup, fromBackup,
  recordOpen, recordFinishStats, recordMisses, picksMost, mostMissed, hardestLately,
} from '../src/progress.js';

// A stand-in for the browser's localStorage, so tests run in Node.
function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value); },
    data,
  };
}

test('daysBetween counts whole days, across months and years', () => {
  assert.equal(daysBetween('2026-11-08', '2026-11-09'), 1);
  assert.equal(daysBetween('2026-11-30', '2026-12-01'), 1);
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(daysBetween('2026-11-08', '2026-11-08'), 0);
});

test('the first finished puzzle starts a streak of 1', () => {
  const p = recordFinish(emptyProgress(), '2026-11-08', 'mystery-word');
  assert.equal(p.streak, 1);
  assert.equal(p.lastDay, '2026-11-08');
});

test('finishing again the same day does not count twice', () => {
  let p = recordFinish(emptyProgress(), '2026-11-08', 'mystery-word');
  p = recordFinish(p, '2026-11-08', 'mystery-word');
  p = recordFinish(p, '2026-11-08', 'another-game');
  assert.equal(p.streak, 1);
});

test('finishing on the next day adds one', () => {
  let p = recordFinish(emptyProgress(), '2026-11-08', 'mystery-word');
  p = recordFinish(p, '2026-11-09', 'mystery-word');
  p = recordFinish(p, '2026-11-10', 'mystery-word');
  assert.equal(p.streak, 3);
});

test('missing a day starts over at 1', () => {
  let p = recordFinish(emptyProgress(), '2026-11-08', 'mystery-word');
  p = recordFinish(p, '2026-11-09', 'mystery-word');
  p = recordFinish(p, '2026-11-11', 'mystery-word');
  assert.equal(p.streak, 1);
});

test('currentStreak still shows yesterday\'s streak before today is played', () => {
  let p = recordFinish(emptyProgress(), '2026-11-08', 'mystery-word');
  p = recordFinish(p, '2026-11-09', 'mystery-word');
  assert.equal(currentStreak(p, '2026-11-09'), 2);
  assert.equal(currentStreak(p, '2026-11-10'), 2);
  assert.equal(currentStreak(p, '2026-11-11'), 0);
  assert.equal(currentStreak(emptyProgress(), '2026-11-11'), 0);
});

test('isFinished knows which games are done on which day', () => {
  const p = recordFinish(emptyProgress(), '2026-11-08', 'mystery-word');
  assert.equal(isFinished(p, '2026-11-08', 'mystery-word'), true);
  assert.equal(isFinished(p, '2026-11-08', 'another-game'), false);
  assert.equal(isFinished(p, '2026-11-09', 'mystery-word'), false);
});

test('old days are dropped so saved data stays small', () => {
  let p = recordFinish(emptyProgress(), '2026-10-01', 'mystery-word');
  p = recordFinish(p, '2026-11-08', 'mystery-word');
  assert.deepEqual(Object.keys(p.finished), ['2026-11-08']);
});

test('save then load gives back the same progress', () => {
  const storage = fakeStorage();
  const p = recordFinish(emptyProgress(), '2026-11-08', 'mystery-word');
  save(p, storage);
  assert.deepEqual(load(storage), p);
});

test('load starts fresh when nothing is saved or the data is damaged', () => {
  assert.deepEqual(load(fakeStorage()), emptyProgress());
  assert.deepEqual(load(fakeStorage({ [STORAGE_KEY]: 'not json' })), emptyProgress());
  assert.deepEqual(load(fakeStorage({ [STORAGE_KEY]: '{"streak":"lots"}' })), emptyProgress());
});

test('save and load keep working when storage is blocked', () => {
  const blocked = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
  };
  assert.doesNotThrow(() => save(emptyProgress(), blocked));
  assert.deepEqual(load(blocked), emptyProgress());
});

// --- total days (the lily pads) ---

test('totalDays counts every puzzle day and never goes down', () => {
  let p = recordFinish(emptyProgress(), '2026-11-08', 'maze');
  p = recordFinish(p, '2026-11-08', 'maze-again');
  p = recordFinish(p, '2026-11-09', 'maze');
  p = recordFinish(p, '2026-11-20', 'maze'); // a gap: the streak starts over, totalDays doesn't
  assert.equal(p.totalDays, 3);
  assert.equal(p.streak, 1);
});

test('progress saved before totalDays starts from the days in its history', () => {
  const old = { streak: 2, lastDay: '2026-11-08', finished: { '2026-11-07': ['maze'], '2026-11-08': ['maze'] } };
  assert.equal(load(fakeStorage({ [STORAGE_KEY]: JSON.stringify(old) })).totalDays, 2);
});

// --- for the grown-up page ---

test('plays counts each game once per day, ever', () => {
  let p = recordFinish(emptyProgress(), '2026-11-08', 'maze');
  p = recordFinish(p, '2026-11-08', 'maze');         // same day again: no change
  p = recordFinish(p, '2026-11-08', 'word-search');
  p = recordFinish(p, '2026-11-09', 'maze');
  assert.deepEqual(p.plays, { maze: 2, 'word-search': 1 });
});

test('the history keeps the last 4 weeks', () => {
  assert.equal(KEEP_DAYS, 28);
  let p = recordFinish(emptyProgress(), '2026-10-12', 'maze'); // 27 days before Nov 8
  p = recordFinish(p, '2026-11-08', 'maze');
  assert.deepEqual(Object.keys(p.finished), ['2026-10-12', '2026-11-08']);
  assert.equal(p.plays.maze, 2);
});

test('progress saved before plays existed counts them from its history', () => {
  const old = { streak: 2, totalDays: 2, lastDay: '2026-11-08', finished: { '2026-11-07': ['maze'], '2026-11-08': ['maze', 'word-search'] } };
  const p = load(fakeStorage({ [STORAGE_KEY]: JSON.stringify(old) }));
  assert.deepEqual(p.plays, { maze: 2, 'word-search': 1 });
});

// --- catching up on yesterday's puzzles ---

test('catching up after today joins the days back into one run', () => {
  let p = recordFinish(emptyProgress(), '2026-11-06', 'maze');
  p = recordFinish(p, '2026-11-07', 'maze');
  // 2026-11-08 is missed.
  p = recordFinish(p, '2026-11-09', 'maze');
  assert.equal(p.streak, 1);
  p = recordFinish(p, '2026-11-08', 'maze'); // yesterday's puzzle, played on the 9th
  assert.equal(p.streak, 4);
  assert.equal(p.totalDays, 4);
  assert.equal(p.lastDay, '2026-11-09');
  assert.equal(currentStreak(p, '2026-11-09'), 4);
});

test('catching up before today, then playing today', () => {
  let p = recordFinish(emptyProgress(), '2026-11-06', 'maze');
  p = recordFinish(p, '2026-11-07', 'maze');
  p = recordFinish(p, '2026-11-08', 'maze'); // missed on the 8th, played on the 9th
  assert.equal(p.streak, 3);
  p = recordFinish(p, '2026-11-09', 'maze');
  assert.equal(p.streak, 4);
  assert.equal(p.totalDays, 4);
});

test('catching up with no run before it makes 2 days in a row', () => {
  let p = recordFinish(emptyProgress(), '2026-11-01', 'maze');
  p = recordFinish(p, '2026-11-09', 'maze');
  p = recordFinish(p, '2026-11-08', 'maze');
  assert.equal(p.streak, 2);
  assert.equal(p.totalDays, 3);
});

test('more of yesterday\'s puzzles do not count the day twice', () => {
  let p = recordFinish(emptyProgress(), '2026-11-09', 'maze');
  p = recordFinish(p, '2026-11-08', 'maze');
  p = recordFinish(p, '2026-11-08', 'word-search');
  p = recordFinish(p, '2026-11-08', 'maze');
  assert.equal(p.totalDays, 2);
  assert.equal(p.streak, 2);
  assert.deepEqual(p.finished['2026-11-08'], ['maze', 'word-search']);
  assert.equal(p.lastDay, '2026-11-09');
});

test('progress saved before catching up existed still loads', () => {
  const old = { streak: 3, totalDays: 5, lastDay: '2026-11-07', finished: { '2026-11-07': ['maze'] }, plays: { maze: 5 } };
  const storage = { getItem: () => JSON.stringify(old) };
  let p = load(storage);
  assert.equal(p.previous, null);
  p = recordFinish(p, '2026-11-09', 'maze');
  p = recordFinish(p, '2026-11-08', 'maze');
  assert.equal(p.streak, 5); // 3 days up to the 7th, then the 8th and 9th
});

// --- stickers ---

test('a sticker is added once and kept through later puzzles', () => {
  let p = addSticker(emptyProgress(), '0-0');
  p = addSticker(p, '0-0');
  p = addSticker(p, '1-3');
  assert.deepEqual(p.stickers, ['0-0', '1-3']);
  p = recordFinish(p, '2026-11-13', 'maze');
  assert.deepEqual(p.stickers, ['0-0', '1-3']);
});

test('shiny and rainbow copies are kept apart from the collection, once each', () => {
  let p = addSticker(emptyProgress(), '0-0');
  p = addSticker(p, '0-0', 'shiny');
  p = addSticker(p, '0-0', 'shiny');
  p = addSticker(p, '0-0', 'rainbow');
  assert.deepEqual(p.stickers, ['0-0']);
  assert.deepEqual(p.shiny, ['0-0']);
  assert.deepEqual(p.rainbow, ['0-0']);
});

test('progress saved before shiny stickers existed loads with none, and keeps its stickers', () => {
  const storage = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ streak: 1, finished: {}, stickers: ['0-0', '1-3'] }) });
  const p = load(storage);
  assert.deepEqual(p.stickers, ['0-0', '1-3']);
  assert.deepEqual(p.shiny, []);
  assert.deepEqual(p.rainbow, []);
});

test('progress saved before stickers existed loads with none', () => {
  const old = { streak: 1, totalDays: 1, lastDay: '2026-11-08', finished: { '2026-11-08': ['maze'] }, plays: { maze: 1 } };
  assert.deepEqual(load({ getItem: () => JSON.stringify(old) }).stickers, []);
});

// --- how puzzles went, and levels ---

test('rate: easy with no misses, hard with help or many misses', () => {
  assert.equal(rate({ misses: 0, helped: 0 }), 'easy');
  assert.equal(rate({ misses: 2, helped: 0 }), 'ok');
  assert.equal(rate({ misses: 4, helped: 0 }), 'hard');
  assert.equal(rate({ misses: 0, helped: 1 }), 'hard');
  assert.equal(rate(), 'easy');
});

const days = (p, game, scores, first = 1, options = { maxLevel: 3 }) => scores.reduce((progress, score, i) => {
  const result = { easy: { misses: 0 }, ok: { misses: 1 }, hard: { helped: 1 } }[score];
  return recordResult(progress, `2026-12-${String(first + i).padStart(2, '0')}`, game, result, options);
}, p);

test('three easy days in a row move a puzzle up a level, the next day', () => {
  let p = days(emptyProgress(), 'maze', ['easy', 'easy']);
  assert.equal(levelOf(p, 'maze', '2026-12-03'), 1);
  p = days(p, 'maze', ['easy'], 3);
  assert.equal(levelOf(p, 'maze', '2026-12-03'), 1); // not partway through the day
  assert.equal(levelOf(p, 'maze', '2026-12-04'), 2);
});

test('an ok day breaks the run, and the top level is the limit', () => {
  let p = days(emptyProgress(), 'maze', ['easy', 'easy', 'ok', 'easy', 'easy']);
  assert.equal(levelOf(p, 'maze', '2026-12-20'), 1);
  p = days(emptyProgress(), 'maze', Array(12).fill('easy'));
  assert.equal(levelOf(p, 'maze', '2026-12-20'), 3);
});

test('two hard days in a row move a puzzle down, but not below 1', () => {
  let p = days(emptyProgress(), 'maze', ['easy', 'easy', 'easy', 'hard', 'hard']);
  assert.equal(levelOf(p, 'maze', '2026-12-20'), 1);
  p = days(p, 'maze', ['hard', 'hard'], 6);
  assert.equal(levelOf(p, 'maze', '2026-12-20'), 1);
});

test('a puzzle starts from its start level and keeps the last 10 days', () => {
  let p = days(emptyProgress(), 'maze', ['hard', 'hard'], 1, { maxLevel: 3, startLevel: 3 });
  assert.equal(levelOf(p, 'maze', '2026-12-20', 3), 2);
  assert.equal(levelOf(emptyProgress(), 'maze', '2026-12-20', 2), 2);
  p = days(emptyProgress(), 'word-search', Array(14).fill('ok'));
  assert.equal(p.results['word-search'].length, RESULTS_KEPT);
  assert.equal(levelOf(p, 'word-search', '2026-12-20'), 1); // one level only
});

test('trend: going well, needs practice, or nothing to say yet', () => {
  assert.equal(trend(days(emptyProgress(), 'maze', ['easy']), 'maze'), null);
  assert.equal(trend(days(emptyProgress(), 'maze', ['easy', 'ok', 'easy']), 'maze'), 'well');
  assert.equal(trend(days(emptyProgress(), 'maze', ['hard', 'easy', 'hard']), 'maze'), 'practice');
  assert.equal(trend(days(emptyProgress(), 'maze', ['hard', 'easy', 'easy']), 'maze'), null);
  assert.equal(trend(emptyProgress(), 'maze'), null);
});

// --- missed things come back ---

test('a missed item comes back 2 days later, then 7 days after that, then is done', () => {
  let p = recordReview(emptyProgress(), 'spell-it', 100, { practiced: ['whale', 'train'], missed: ['whale'] });
  assert.deepEqual(dueItems(p, 'spell-it', 101), []);
  assert.deepEqual(dueItems(p, 'spell-it', 102), ['whale']);
  // Day 103: whale comes back and goes well.
  p = recordReview(p, 'spell-it', 103, { practiced: ['whale', 'shark'], missed: [] });
  assert.deepEqual(dueItems(p, 'spell-it', 109), []);
  assert.deepEqual(dueItems(p, 'spell-it', 110), ['whale']);
  // Day 110: goes well again, so it's finished.
  p = recordReview(p, 'spell-it', 110, { practiced: ['whale'], missed: [] });
  assert.deepEqual(p.review['spell-it'], []);
});

test('missing it again starts the wait over', () => {
  let p = recordReview(emptyProgress(), 'bug-groups', 100, { practiced: ['4x3'], missed: ['4x3'] });
  p = recordReview(p, 'bug-groups', 102, { practiced: ['4x3'], missed: ['4x3'] });
  assert.deepEqual(p.review['bug-groups'], [{ item: '4x3', step: 0, due: 104 }]);
});

test('an item seen by chance before it is due keeps its date', () => {
  let p = recordReview(emptyProgress(), 'spell-it', 100, { practiced: ['whale'], missed: ['whale'] });
  p = recordReview(p, 'spell-it', 101, { practiced: ['whale'], missed: [] });
  assert.deepEqual(dueItems(p, 'spell-it', 102), ['whale']);
});

test('weekSummary counts puzzles and days in the last 7 days only', () => {
  let p = recordFinish(emptyProgress(), '2026-11-01', 'maze');          // 8 days before: too old
  p = recordFinish(p, '2026-11-03', 'maze');                            // 6 days before: counts
  p = recordFinish(p, '2026-11-03', 'word-search');
  p = recordFinish(p, '2026-11-09', 'maze');                            // today
  assert.deepEqual(weekSummary(p, '2026-11-09'), { puzzles: 3, days: 2 });
  assert.deepEqual(weekSummary(emptyProgress(), '2026-11-09'), { puzzles: 0, days: 0 });
});

test('itemsThisWeek adds up the words or facts practiced in the last 7 days', () => {
  const played = (p, day, game, practiced) => recordResult(p, day, game, { misses: 0, practiced });
  let p = played(emptyProgress(), '2026-11-01', 'spell-it', ['a', 'b', 'c']);   // too old
  p = played(p, '2026-11-05', 'spell-it', ['d', 'e', 'f']);
  p = played(p, '2026-11-09', 'spell-it', ['g', 'h', 'i']);
  p = played(p, '2026-11-09', 'bug-groups', ['4x3', '2x5', '3x10']);
  p = recordResult(p, '2026-11-09', 'maze', { misses: 0 });                      // no items
  assert.equal(itemsThisWeek(p, '2026-11-09', ['spell-it']), 6);
  assert.equal(itemsThisWeek(p, '2026-11-09', ['bug-groups', 'garden-rows']), 3);
  assert.equal(itemsThisWeek(p, '2026-11-09', ['maze']), 0);
});

test('setLevel: a level picked by hand starts right away, and other puzzles keep theirs', async () => {
  const { setLevel: pick } = await import('../src/progress.js');
  const before = { levels: { 'graph-it': { now: 3, was: 2, since: '2026-11-14' } } };
  const after = pick(before, 'math-mix-ups', 2);
  assert.deepEqual(after.levels['math-mix-ups'], { now: 2, was: 2, since: null });
  assert.deepEqual(after.levels['graph-it'], before.levels['graph-it']);
  assert.equal(before.levels['math-mix-ups'], undefined);
});

test('a day from earlier in the week can be filled in: the frog hops, the streak stays', () => {
  let p = recordFinish(emptyProgress(), '2026-11-08', 'maze');
  p = recordFinish(p, '2026-11-09', 'maze');
  p = recordFinish(p, '2026-11-05', 'maze'); // 4 days before the last day played
  assert.equal(p.totalDays, 3);
  assert.equal(p.streak, 2);
  assert.equal(p.lastDay, '2026-11-09');
  assert.deepEqual(p.finished['2026-11-05'], ['maze']);
});

test('a backup code brings back the same progress, and a bad code brings back nothing', () => {
  let progress = recordFinish(emptyProgress(), '2026-11-20', 'maze');
  progress = { ...progress, stickers: [[0, 1], [3, 7]], levels: { 'word-search': { now: 2, was: 1, since: '2026-11-19' } } };
  const code = toBackup(progress);
  assert.match(code, /^lilypad2:[A-Za-z0-9+/=]+$/);
  assert.deepEqual(fromBackup(code), progress);
  assert.deepEqual(fromBackup(`  ${code}\n`), progress); // spaces around a pasted code are fine
  // A longer code from before the codes were shortened still works.
  assert.deepEqual(fromBackup(`lilypad:${btoa(encodeURIComponent(JSON.stringify(progress)))}`), progress);
  assert.equal(fromBackup('lilypad:nonsense'), null);
  assert.equal(fromBackup('lilypad2:nonsense'), null);
  assert.equal(fromBackup(''), null);
  assert.equal(fromBackup(toBackup({ hello: 1 })), null); // not progress
  // An older backup without the newer parts gets them filled in.
  assert.deepEqual(fromBackup(toBackup({ streak: 2, finished: {} })).rainbow, []);
});

// ---------- Counts for the grown-up page: favorites and misses ----------

test('recordOpen counts the first open each day, and whether it was chosen', () => {
  let p = recordOpen(emptyProgress(), '2026-11-29', 'maze', { chosen: true });
  p = recordOpen(p, '2026-11-29', 'maze', { chosen: true }); // opened again the same day
  p = recordOpen(p, '2026-11-30', 'maze'); // one of the day's 5
  assert.deepEqual(p.stats.maze, { opened: 2, chosen: 1, finished: 0, replays: 0, day: '2026-11-30' });
});

test('recordFinishStats counts the first finish, and later ones as replays', () => {
  let p = recordFinishStats(emptyProgress(), 'maze', { firstTime: true });
  p = recordFinishStats(p, 'maze', { firstTime: false });
  p = recordFinishStats(p, 'maze', { firstTime: false });
  assert.equal(p.stats.maze.finished, 1);
  assert.equal(p.stats.maze.replays, 2);
  assert.equal(p.stats.maze.opened, 0);
});

test('recordMisses counts each item once a day and keeps it after it goes well', () => {
  let p = recordMisses(emptyProgress(), 'spell-it', '2026-11-29', ['ship', 'ship', 'frog']);
  p = recordMisses(p, 'spell-it', '2026-12-01', ['ship']);
  p = recordReview(p, 'spell-it', 10, { practiced: ['ship'], missed: [] });
  assert.deepEqual(p.misses['spell-it'], { ship: { count: 2, last: '2026-12-01' }, frog: { count: 1, last: '2026-11-29' } });
  assert.equal(recordMisses(p, 'spell-it', '2026-12-02', []), p, 'nothing missed: nothing changes');
});

test('recordMisses keeps the 50 most-missed items of a game', () => {
  let p = recordMisses(emptyProgress(), 'bug-groups', '2026-11-29', ['3x4']);
  p = recordMisses(p, 'bug-groups', '2026-11-30', ['3x4']);
  p = recordMisses(p, 'bug-groups', '2026-12-01', Array.from({ length: 60 }, (_, i) => `item${i}`));
  const kept = p.misses['bug-groups'];
  assert.equal(Object.keys(kept).length, 50);
  assert.equal(kept['3x4'].count, 2, 'the most missed stays');
});

test('a save from before stats and misses loads with empty ones, and they survive a backup', () => {
  const old = { streak: 1, totalDays: 1, lastDay: '2026-11-28', finished: { '2026-11-28': ['maze'] } };
  const p = load(fakeStorage({ [STORAGE_KEY]: JSON.stringify(old) }));
  assert.deepEqual(p.stats, {});
  assert.deepEqual(p.misses, {});
  const q = recordMisses(recordOpen(p, '2026-11-29', 'maze', { chosen: true }), 'spell-it', '2026-11-29', ['ship']);
  assert.deepEqual(fromBackup(toBackup(q)).stats, q.stats);
  assert.deepEqual(fromBackup(toBackup(q)).misses, q.misses);
});

test('picksMost ranks replays first, then days chosen, and leaves out puzzles with neither', () => {
  let p = emptyProgress();
  p = recordOpen(p, '2026-12-01', 'maze', { chosen: true });
  p = recordOpen(p, '2026-12-02', 'maze', { chosen: true });
  p = recordOpen(p, '2026-12-01', 'spell-it');
  p = recordFinishStats(p, 'frog-dice', { firstTime: false });
  p = recordOpen(p, '2026-12-01', 'word-guess');
  assert.deepEqual(picksMost(p).map((r) => r.game), ['frog-dice', 'maze']);
  assert.deepEqual(picksMost(emptyProgress()), []);
});

test('mostMissed ranks across puzzles and says which are still being practiced', () => {
  let p = recordMisses(emptyProgress(), 'spell-it', '2026-12-01', ['ship', 'frog']);
  p = recordMisses(p, 'spell-it', '2026-12-03', ['ship']);
  p = recordMisses(p, 'bug-groups', '2026-12-04', ['3x4']);
  p = recordReview(p, 'bug-groups', 100, { practiced: ['3x4'], missed: ['3x4'] });
  const rows = mostMissed(p);
  assert.deepEqual(rows.map((r) => r.item), ['ship', '3x4', 'frog']);
  assert.equal(rows[0].count, 2);
  assert.equal(rows[1].practicing, true);
  assert.equal(rows[0].practicing, false);
  assert.equal(mostMissed(p, 1).length, 1);
});

test('hardestLately needs 3 days played and 2 hard ones, and tells too soon from nothing hard', () => {
  const day = (d, score) => ({ day: `2026-12-${String(d).padStart(2, '0')}`, score, level: 1 });
  assert.deepEqual(hardestLately(emptyProgress()), { played: 0, hard: [] });
  const p = {
    ...emptyProgress(),
    results: {
      'bug-groups': [day(1, 'hard'), day(2, 'hard'), day(3, 'ok')],
      'spell-it': [day(1, 'hard'), day(2, 'easy'), day(3, 'hard'), day(4, 'easy'), day(5, 'easy')],
      maze: [day(1, 'easy'), day(2, 'easy'), day(3, 'easy')],
      'word-guess': [day(1, 'hard'), day(2, 'hard')],
    },
  };
  const { played, hard } = hardestLately(p);
  assert.equal(played, 3);
  assert.deepEqual(hard.map((r) => [r.game, r.hard, r.days]), [['bug-groups', 2, 3], ['spell-it', 2, 5]]);
});
