// parts.js: play two (or more) puzzles one after the other, as one puzzle.
//
// Times Garden is Bug Groups then Garden Rows, and Coin Shop is Coin Count
// then Shop Change. Each part is drawn by its own game's render, with only
// some of its rounds (`rounds`: which ones). When a part is done, a Next
// button starts the next part; when the last part is done, onDone gets
// everything added up: misses, helped, and the facts practiced and missed.
//
// What is saved for a half-done puzzle: { part, saved, carry }: which part
// is being played, that part's own snapshot, and the counts so far.

import { button } from './ui.js';

/** A puzzle with only some of its rounds: only(puzzle, [0, 1]). */
export const only = (puzzle, rounds) => ({ ...puzzle, rounds: rounds.map((i) => puzzle.rounds[i]) });

/**
 * Play `parts` in turn inside `container`. Each part is
 * { render, puzzle, next } where `next` is the Next button's words.
 */
export function playParts(container, parts, onDone, session = {}) {
  const saved = session.saved || {};
  const baseClass = container.className;
  const empty = { misses: 0, helped: 0, practiced: [], missed: [] };
  let carry = { ...empty, ...saved.carry };

  const addUp = (result) => ({
    misses: carry.misses + (result.misses || 0),
    helped: carry.helped + (result.helped || 0),
    practiced: [...carry.practiced, ...(result.practiced || [])],
    missed: [...carry.missed, ...(result.missed || [])],
  });

  function play(i, partSaved) {
    container.className = baseClass; // each part adds its own classes
    const { render, puzzle, next } = parts[i];
    const last = i === parts.length - 1;
    render(container, puzzle, (result) => {
      const total = addUp(result);
      if (last) {
        const { practiced, missed, ...counts } = total;
        onDone({ status: result.status, ...counts, ...(practiced.length && { practiced, missed }) });
        return;
      }
      carry = total;
      session.save?.({ part: i + 1, saved: null, carry });
      container.classList.remove('finished');
      for (const old of container.querySelectorAll('.next-button')) old.hidden = true;
      container.append(button('button next-button', next, () => play(i + 1, null)));
    }, { ...session, saved: partSaved || undefined, save: (snapshot) => session.save?.({ part: i, saved: snapshot, carry }) });
  }

  const part = Number.isInteger(saved.part) && saved.part < parts.length ? saved.part : 0;
  play(part, saved.saved);
}
