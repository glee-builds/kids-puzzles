// coin-shop.js: Coin Shop, money in two parts (Coin Count and Shop Change
// were merged into it on 2026-12-20).
//
// First count 2 handfuls of coins (Coin Count's first 2 rounds), then serve
// a shop customer and give the change (Shop Change's first 2 rounds: one
// customer at levels 1 and 3, two at level 2). Both parts use the puzzle's
// one level, 1 to 3, the way they did on their own. See src/parts.js.

import * as coins from './coin-count.js';
import * as shop from './shop-change.js';
import { playParts, only } from '../parts.js';

export const COIN_ROUNDS = [0, 1];
export const SHOP_ROUNDS = [0, 1];

/** Make today's puzzle: both parts whole (each is checked by its own verify), from one seed. */
export function generate(seed, level = 1) {
  return { level, coins: coins.generate(seed, level), shop: shop.generate(seed + 1, level) };
}

/** Confirm both parts are valid. Returns { ok, problems }. */
export function verify(puzzle) {
  const problems = [
    ...coins.verify(puzzle.coins).problems.map((p) => `coins: ${p}`),
    ...shop.verify(puzzle.shop).problems.map((p) => `shop: ${p}`),
  ];
  return { ok: problems.length === 0, problems };
}

/** Draw both parts in turn. Calls onDone({ status, misses, helped }) once at the end. */
export function render(container, puzzle, onDone, session = {}) {
  playParts(container, [
    { render: coins.render, puzzle: only(puzzle.coins, COIN_ROUNDS), next: 'Next: the shop →' },
    { render: shop.render, puzzle: only(puzzle.shop, SHOP_ROUNDS) },
  ], onDone, session);
}
