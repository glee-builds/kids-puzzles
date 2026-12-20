// More half-done checks for tests/screens.mjs (see RESUMES there).
// Each entry: a puzzle's name, with `play` (JavaScript that plays part of
// it) and `check` (a JavaScript expression that is true if, after the page
// is loaded again, the puzzle picked up where it left off).

import { fillBlanks } from './play-setups.mjs';

export default {
  'magic-square': { play: fillBlanks('magic-square', 2), check: `G.querySelectorAll('.np-found').length === 2 && G.querySelectorAll('.np-selected').length === 1` },
};
