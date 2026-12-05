// merge.test.js: putting two devices' progress together (mergeProgress in src/progress.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyProgress, recordFinish, recordResult, addSticker, mergeProgress, addDays, currentStreak, recordReview, markSeen, recordOpen, recordMisses } from '../src/progress.js';

/** Progress after finishing `game` on each of `days`. */
function played(days, game = 'spell-it', start = emptyProgress()) {
  return days.reduce((p, day) => recordFinish(p, day, game), start);
}

const run = (from, count) => Array.from({ length: count }, (_, i) => addDays(from, i));

test('addDays crosses months and years', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('merging with an empty copy changes nothing', () => {
  let p = played(run('2026-11-01', 5));
  p = addSticker(p, '0-1');
  p = recordResult(p, '2026-11-05', 'spell-it', { misses: 0 }, { maxLevel: 3 });
  assert.deepEqual(mergeProgress(p, emptyProgress()), p);
  assert.deepEqual(mergeProgress(emptyProgress(), p), p);
});

test('merging is the same both ways and again', () => {
  const shared = played(run('2026-11-01', 4));
  const phone = played(['2026-11-05', '2026-11-06'], 'maze', shared);
  const ipad = addSticker(played(['2026-11-05'], 'word-search', shared), '2-3');
  const once = mergeProgress(phone, ipad);
  const other = mergeProgress(ipad, phone);
  const sorted = (finished) => Object.fromEntries(Object.entries(finished).sort().map(([d, g]) => [d, [...g].sort()]));
  assert.deepEqual(sorted(once.finished), sorted(other.finished));
  for (const key of ['streak', 'totalDays', 'lastDay', 'previous', 'plays', 'stickers', 'levels']) assert.deepEqual(once[key], other[key], key);
  assert.deepEqual(mergeProgress(once, ipad), once);
  assert.deepEqual(mergeProgress(once, phone), once);
});

test('two devices playing different days join into one streak, counted once', () => {
  const shared = played(run('2026-11-01', 3)); // 3 days, then each device goes offline
  const phone = played(['2026-11-04'], 'spell-it', shared);
  const ipad = played(['2026-11-05'], 'maze', shared);
  const both = mergeProgress(phone, ipad);
  assert.equal(both.lastDay, '2026-11-05');
  assert.equal(both.streak, 5);
  assert.equal(both.totalDays, 5);
  assert.deepEqual(both.finished['2026-11-04'], ['spell-it']);
  assert.deepEqual(both.finished['2026-11-05'], ['maze']);
  assert.equal(both.plays['spell-it'], 4);
  assert.equal(both.plays['maze'], 1);
});

test('the same day played on both devices counts once', () => {
  const shared = played(run('2026-11-01', 2));
  const phone = played(['2026-11-03'], 'spell-it', shared);
  const ipad = played(['2026-11-03'], 'maze', shared);
  const both = mergeProgress(phone, ipad);
  assert.equal(both.totalDays, 3);
  assert.equal(both.streak, 3);
  assert.deepEqual(both.finished['2026-11-03'].sort(), ['maze', 'spell-it']);
  assert.equal(both.plays['spell-it'], 3);
});

test('a long streak older than the kept history carries on', () => {
  const long = played(run('2026-09-01', 60)); // 60 days in a row: only 28 are kept
  assert.equal(long.streak, 60);
  const newPhone = played([addDays(long.lastDay, 1)], 'maze'); // a fresh device plays the next day
  const both = mergeProgress(newPhone, long);
  assert.equal(both.streak, 61);
  assert.equal(both.totalDays, 61);
  assert.equal(currentStreak(both, both.lastDay), 61);
});

test('a gap breaks the streak, and totalDays never goes down', () => {
  const old = played(run('2026-11-01', 10));
  const later = played(['2026-11-20'], 'spell-it', emptyProgress());
  const both = mergeProgress(old, later);
  assert.equal(both.streak, 1);
  assert.equal(both.totalDays, 11);
  assert.equal(both.lastDay, '2026-11-20');
  assert.deepEqual(both.previous, { day: '2026-11-10', streak: 10 });
});

test('a fresh device with a big total keeps its count, without counting shared days twice', () => {
  const a = { ...played(run('2026-11-01', 5)), totalDays: 100 }; // most days are older than the history
  const b = played(run('2026-11-03', 5));
  const both = mergeProgress(a, b);
  assert.equal(both.totalDays, 102); // 100, plus 11-06 and 11-07 that only b has
});

test('stickers from both are kept, each once', () => {
  const a = addSticker(addSticker(emptyProgress(), '0-1'), '0-2');
  const b = addSticker(addSticker(addSticker(emptyProgress(), '0-2'), '3-4'), '1-1', 'shiny');
  const both = mergeProgress(a, b);
  assert.deepEqual(both.stickers, ['0-1', '0-2', '3-4']);
  assert.deepEqual(both.shiny, ['1-1']);
});

test('results join by day, and the level comes from the copy that played last', () => {
  let a = emptyProgress();
  for (const day of run('2026-11-01', 3)) a = recordResult(a, day, 'spell-it', { misses: 0 }, { maxLevel: 3 });
  assert.equal(a.levels['spell-it'].now, 2);
  let b = emptyProgress();
  for (const day of run('2026-11-04', 2)) b = recordResult(b, day, 'spell-it', { misses: 0 }, { maxLevel: 3 });
  const both = mergeProgress(a, b);
  assert.equal(both.results['spell-it'].length, 5);
  assert.deepEqual(both.levels['spell-it'], b.levels['spell-it']); // b played on 11-05, after a
});

test('a damaged or old-form copy does not throw', () => {
  assert.doesNotThrow(() => mergeProgress({ streak: 2, finished: { '2026-11-01': ['x'] }, lastDay: '2026-11-01' }, {}));
  assert.doesNotThrow(() => mergeProgress(undefined, undefined));
});

test('words to practice again, read cards, and the grown-up counts are kept from both', () => {
  let a = recordReview(emptyProgress(), 'spell-it', 10, { practiced: ['cat', 'dog'], missed: ['cat'] });
  a = markSeen(recordOpen(a, '2026-11-01', 'spell-it'), 'spell-it');
  a = recordMisses(a, 'spell-it', '2026-11-01', ['cat']);
  let b = recordReview(emptyProgress(), 'spell-it', 11, { practiced: ['cat', 'sun'], missed: ['cat', 'sun'] });
  b = markSeen(b, 'maze');
  b = recordOpen(recordOpen(b, '2026-11-02', 'spell-it'), '2026-11-03', 'spell-it');
  b = recordMisses(recordMisses(b, 'spell-it', '2026-11-02', ['cat', 'sun']), 'spell-it', '2026-11-03', ['cat']);
  const both = mergeProgress(a, b);
  assert.deepEqual(both.review['spell-it'].map((e) => [e.item, e.due]), [['cat', 12], ['sun', 13]]);
  assert.deepEqual(both.seen, ['spell-it', 'maze']);
  assert.equal(both.stats['spell-it'].opened, 2);
  assert.equal(both.stats['spell-it'].day, '2026-11-03');
  assert.deepEqual(both.misses['spell-it'].cat, { count: 2, last: '2026-11-03' });
  assert.deepEqual(both.misses['spell-it'].sun, { count: 1, last: '2026-11-02' });
  assert.deepEqual(mergeProgress(both, b), both);
});
