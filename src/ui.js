// ui.js: small screen helpers the games share.
//
// Each game draws its own screen; these are the pieces several games need
// the same way: making elements and drawing shapes, a message line, the "not quite" wiggle,
// progress dots, the frame for rounds, the number pad, the fill-in-the-blanks screen, the letter keyboard, finger tracing on a
// grid, and drag-or-tap.

/** A new element, e.g. make('p', 'ws-message', 'Hello'). */
export function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A piece of a drawing (SVG), e.g. shape('circle', { r: 46 }), with optional text inside. */
export function shape(tag, attributes, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A button that calls `onClick` when pressed. */
export function button(className, text, onClick) {
  const node = make('button', className, text);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

/** A message line (styled by .message) that screen readers announce when it changes. */
export function liveMessage(className, text) {
  const node = make('p', `message ${className}`, text);
  node.setAttribute('aria-live', 'polite');
  return node;
}

/** Mark a choice as the right one (a teal ring and a check mark) and turn off every choice in its row. */
export function markRight(choice) {
  choice.classList.add('grp-right');
  for (const other of choice.parentElement.children) other.disabled = true;
}

/** Play the "not quite" wiggle on `node`, even if it just played. */
export function wiggle(node) {
  node.classList.remove('np-wiggle');
  void node.offsetWidth; // makes the browser notice the class was removed
  node.classList.add('np-wiggle');
}

/**
 * A row of dots, one per part of the day's puzzle (stories, ladders).
 * Call update(isDone, now): isDone(i) says if part i is finished, and
 * `now` is the part on screen.
 */
export function progressDots(count) {
  const node = make('div', 'so-dots');
  const dots = Array.from({ length: count }, () => node.appendChild(make('span', 'so-dot')));
  function update(isDone, now) {
    dots.forEach((dot, i) => {
      dot.className = 'so-dot' + (isDone(i) ? ' so-dot-done' : i === now ? ' so-dot-now' : '');
    });
  }
  return { node, update };
}

/**
 * Call `onKey(event)` for computer-keyboard presses, but only while
 * `container` is on screen. (Handy for testing on a laptop; phones use the
 * on-screen keys.) Returns a function that stops listening.
 */
function onKeys(container, onKey) {
  const listener = (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (container.closest('[hidden]')) return;
    onKey(event);
  };
  document.addEventListener('keydown', listener);
  return () => document.removeEventListener('keydown', listener);
}

/**
 * The number pad: 1 to 9, erase, 0, and Check. A computer keyboard's
 * digits, Backspace, and Enter work too while `container` is on screen.
 * It keeps the number being typed (up to `maxDigits`, only while canType()
 * says yes) and calls onType(typed) after each change.
 * Returns { node, stop, typed, set }; call stop() when the game is finished.
 */
export function numberPad(container, { onType, onCheck, canType = () => true, maxDigits = 3 }, extraClass = '') {
  let typed = '';
  const onDigit = (digit) => {
    if (!canType() || typed.length >= maxDigits) return;
    typed = typed === '0' ? digit : typed + digit;
    onType(typed);
  };
  const onErase = () => {
    if (!canType()) return;
    typed = typed.slice(0, -1);
    onType(typed);
  };
  const node = make('div', `np-pad ${extraClass}`.trim());
  for (const label of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'Check']) {
    const key = button('np-key', label);
    if (label === 'Check') {
      key.classList.add('np-key-check');
      key.addEventListener('click', onCheck);
    } else if (label === '⌫') {
      key.setAttribute('aria-label', 'Erase a digit');
      key.addEventListener('click', onErase);
    } else {
      key.addEventListener('click', () => onDigit(label));
    }
    node.append(key);
  }
  const stop = onKeys(container, (event) => {
    if (/^[0-9]$/.test(event.key)) onDigit(event.key);
    else if (event.key === 'Backspace') onErase();
    else if (event.key === 'Enter') onCheck();
  });
  return {
    node,
    stop,
    get typed() { return typed; }, // the number typed so far, as text ('' for none)
    set(text) { typed = text; }, // e.g. set('') to clear it after a check
  };
}

/**
 * The screen Magic Square and Number Pyramid share: a board of cells, a
 * message line, and the number pad. Tap a ? cell, type its number, press
 * Check. Calls onDone({ status, misses, helped }) once when finished: how
 * many wrong answers, and how many answers were shown.
 *   game      the game's own rules: start, check, workable, hint, answerFor,
 *             and hintLine if a miss lights up the line to use
 *   prefix    for the class names: 'ms' gives ms-message, ms-hint-line
 *   board     board(select) builds the board, with a button per cell that
 *             calls select(id). Returns { nodes, cells: { id: button } }
 *   cellClass every cell button's own class ('ms-cell')
 *   word      what a cell is called ('square', 'brick')
 *   finished  the message when every blank is filled
 */
export function fillIn(container, puzzle, onDone, session, game, { prefix, board, cellClass, word, finished }) {
  const CHEERS = ['Yes!', 'Great adding!', 'You got it!', 'Nice work!', 'Correct!'];
  let state = game.start(puzzle);
  // Picking up a half-done puzzle: put back the numbers found and the misses so far.
  if (session.saved) state = { ...state, ...session.saved };
  const keep = () => session.save?.({ entries: state.entries, tries: state.tries, revealed: state.revealed });
  let selected = null;
  let highlight = []; // cells in the hinted line
  let cheerCount = 0;

  container.replaceChildren();
  container.classList.add(prefix);
  const { nodes, cells } = board(select);
  const message = liveMessage(`${prefix}-message`, `Tap a ? ${word} and type its number.`);
  const pad = numberPad(container, { onType: draw, onCheck: submit, canType: () => state.status === 'playing' && selected });
  container.append(...nodes, message, pad.node);

  function select(id) {
    if (state.status !== 'playing' || !puzzle.hidden.includes(id) || id in state.entries) return;
    if (!game.workable(state).includes(id)) {
      // Not ready yet: say so, and keep the current cell selected.
      message.textContent = game.hint(state, id);
      return;
    }
    selected = id;
    pad.set('');
    highlight = [];
    draw();
  }

  function selectNext() {
    selected = game.workable(state)[0] || null;
    highlight = [];
  }

  function submit() {
    if (state.status !== 'playing') return;
    if (!selected) {
      message.textContent = `Tap a blank ${word} first.`;
      return;
    }
    if (pad.typed === '') {
      message.textContent = 'Type a number, then press Check.';
      return;
    }
    const cell = selected;
    state = game.check(state, { cell, value: Number(pad.typed) });
    pad.set('');
    if (state.status === 'playing') keep();

    if (state.last.correct) {
      message.textContent = CHEERS[cheerCount++ % CHEERS.length];
      selectNext();
    } else if (state.last.revealed) {
      message.textContent = `It's ${game.answerFor(puzzle, cell)}. On to the next one!`;
      selectNext();
    } else {
      message.textContent = `Not quite. ${game.hint(state, cell)}`;
      highlight = game.hintLine?.(state, cell) || [];
      wiggle(cells[cell]);
    }
    draw();

    if (state.status === 'won') {
      message.textContent = finished;
      pad.stop();
      container.classList.add('finished');
      // Every wrong answer is in state.tries; every answer shown is in state.revealed.
      const misses = Object.values(state.tries).reduce((sum, n) => sum + n, 0);
      onDone({ status: state.status, misses, helped: state.revealed.length });
    }
  }

  function draw() {
    for (const [id, cell] of Object.entries(cells)) {
      const hidden = puzzle.hidden.includes(id);
      let text;
      let className = cellClass;
      let label;
      if (!hidden) {
        text = String(game.answerFor(puzzle, id));
        className += ' np-given';
        label = text;
      } else if (id in state.entries) {
        text = String(state.entries[id]);
        const shown = state.revealed.includes(id);
        className += shown ? ' np-shown' : ' np-found';
        label = shown ? `${text}, shown` : `${text}, correct`;
      } else if (id === selected) {
        text = pad.typed || '?';
        className += ' np-blank np-selected';
        label = pad.typed ? `typing ${pad.typed}` : `selected blank ${word}`;
      } else {
        text = '?';
        className += ' np-blank';
        label = `blank ${word}`;
      }
      if (highlight.includes(id)) className += ` ${prefix}-hint-line`;
      cell.textContent = text;
      cell.className = className + (cell.classList.contains('np-wiggle') ? ' np-wiggle' : '');
      cell.setAttribute('aria-label', label);
      cell.disabled = !hidden || id in state.entries;
    }
  }

  selectNext();
  draw();
}

/**
 * The frame that puzzles with several rounds share: progress dots, a
 * question, a play area, a message line, and a Next button.
 *   count   how many rounds
 *   prefix  for the class names: `${prefix}-question`, -stage, -message
 *           (the play area is also `round-stage`: a centered column, in styles.css)
 *   draw    draw(round) fills in the question and play area for a round
 *   finishLabel  (optional) after the last round, wait for a button with this
 *           label before calling onDone, so the last round's message can be
 *           read before the celebration card covers it. Once tapped, the
 *           button leads back to the puzzles.
 * Returns { question, stage, message, begin, finish }:
 *   begin(round)                    clear the frame and draw that round
 *   finish(text, nextRound, onDone) show `text`; then the Next button goes
 *                                   on to nextRound, or, after the last
 *                                   round, onDone() is called
 */
export function roundFrame(container, { count, prefix, draw, finishLabel }) {
  const dots = progressDots(count);
  const question = make('div', `${prefix}-question`);
  const stage = make('div', `round-stage ${prefix}-stage`);
  const message = liveMessage(`${prefix}-message`, '');
  let upNext = 0;
  let whenDone = null;
  const nextButton = button('button next-button', 'Next', () => {
    if (upNext < count) return begin(upNext);
    if (!whenDone) return void (location.hash = ''); // finished: back to the puzzles
    const done = whenDone;
    whenDone = null;
    nextButton.textContent = '← Back to puzzles';
    container.classList.add('finished');
    done();
  });
  nextButton.hidden = true;
  container.append(dots.node, question, stage, message, nextButton);

  function begin(round) {
    nextButton.hidden = true;
    message.textContent = '';
    stage.replaceChildren();
    question.replaceChildren();
    dots.update((i) => i < round, round);
    draw(round);
  }

  function finish(text, nextRound, onDone) {
    message.textContent = text;
    upNext = nextRound;
    dots.update((i) => i < nextRound, nextRound);
    if (nextRound >= count && finishLabel) {
      whenDone = onDone;
      nextButton.textContent = finishLabel;
      nextButton.hidden = false;
    } else if (nextRound >= count) {
      container.classList.add('finished');
      onDone();
    } else {
      nextButton.hidden = false;
    }
  }

  return { question, stage, message, begin, finish };
}

// QWERTY rows, like a phone or computer keyboard.
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/**
 * The on-screen letter keyboard. With onGo and onErase, the bottom row also
 * has Go (left) and Erase (right). A computer keyboard's letters (and
 * Backspace and Enter) work too while `container` is on screen.
 * Returns { node, keys, stop }: keys[letter] is each letter's button, and
 * stop() ends the computer-keyboard listening.
 */
export function letterKeyboard(container, { onLetter, onErase, onGo }, extraClass = '') {
  const node = make('div', `wg-keyboard ${extraClass}`.trim());
  const keys = {};
  KEY_ROWS.forEach((letters, index) => {
    const row = make('div', 'wg-key-row' + (index === 1 ? ' wg-key-row-middle' : ''));
    const isBottom = index === KEY_ROWS.length - 1;
    if (isBottom && onGo) {
      const goKey = row.appendChild(button('wg-key wg-key-wide wg-key-go', 'Go', onGo));
      goKey.setAttribute('aria-label', 'Check my word');
    }
    for (const letter of letters) keys[letter] = row.appendChild(button('wg-key', letter, () => onLetter(letter)));
    if (isBottom && onErase) {
      const eraseKey = row.appendChild(button('wg-key wg-key-wide', '⌫', onErase));
      eraseKey.setAttribute('aria-label', 'Erase a letter');
    }
    node.append(row);
  });
  const stop = onKeys(container, (event) => {
    if (/^[a-z]$/i.test(event.key)) onLetter(event.key.toLowerCase());
    else if (event.key === 'Backspace') onErase?.();
    else if (event.key === 'Enter') onGo?.();
  });
  return { node, keys, stop };
}

/**
 * Finger (or mouse) tracing over a grid whose squares have data-r and
 * data-c. Calls:
 *   onStart(square)  when a finger goes down on a square; return true to
 *                    start tracing
 *   onMove(square)   each time the traced finger is over a square
 *   onEnd()          when the finger lifts
 * A square is [row, column].
 */
export function trace(grid, { onStart, onMove, onEnd = () => {} }) {
  let tracing = false;

  function squareAt(event) {
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-r]');
    return cell && grid.contains(cell) ? [Number(cell.dataset.r), Number(cell.dataset.c)] : null;
  }

  grid.addEventListener('pointerdown', (event) => {
    const square = squareAt(event);
    if (!square || !onStart(square)) return;
    event.preventDefault();
    tracing = true;
    // Keep getting finger moves even if the finger slides off the grid.
    try { grid.setPointerCapture(event.pointerId); } catch { /* fine without it */ }
    onMove(square);
  });
  grid.addEventListener('pointermove', (event) => {
    const square = tracing && squareAt(event);
    if (square) onMove(square);
  });
  const stop = () => {
    if (!tracing) return;
    tracing = false;
    onEnd();
  };
  grid.addEventListener('pointerup', stop);
  grid.addEventListener('pointercancel', stop);
  return { stop };
}

const DRAG_START = 8; // px a finger moves before a tap becomes a drag

/**
 * Let `tile` be dragged onto one of the target boxes, or tapped.
 *   canStart()      true if the tile can move now
 *   targets()       the boxes it can be dropped on
 *   onDrop(index)   dropped on targets()[index]
 *   onTap()         tapped (or pressed with a keyboard)
 *   classes         { ghost, lifted }: extra classes for the copy that
 *                   follows the finger (.drag-ghost), and for the tile
 *                   while it's away. A box under the finger gets .drop-over.
 */
export function dragOrTap(tile, { canStart, targets, onDrop, onTap, classes }) {
  let drag = null;

  const targetAt = (event) => {
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    return targets().findIndex((box) => box.contains(hit));
  };

  function stop() {
    if (!drag) return;
    drag.ghost?.remove();
    tile.classList.remove(classes.lifted);
    for (const box of targets()) box.classList.remove('drop-over');
    drag = null;
  }

  tile.addEventListener('pointerdown', (event) => {
    if (!canStart()) return;
    event.preventDefault();
    drag = { x: event.clientX, y: event.clientY, id: event.pointerId, ghost: null };
    try { tile.setPointerCapture(event.pointerId); } catch { /* fine without it */ }
  });

  tile.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_START) return;
      drag.ghost = document.body.appendChild(make('div', `drag-ghost ${classes.ghost}`, tile.textContent));
      tile.classList.add(classes.lifted);
    }
    drag.ghost.style.left = `${event.clientX}px`;
    drag.ghost.style.top = `${event.clientY}px`;
    const over = targetAt(event);
    targets().forEach((box, k) => box.classList.toggle('drop-over', k === over));
  });

  tile.addEventListener('pointerup', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dragged = drag.ghost !== null;
    const over = targetAt(event);
    stop();
    if (!dragged) onTap();
    else if (over !== -1) onDrop(over);
  });

  tile.addEventListener('pointercancel', stop);
  // A keyboard press (no pointer) counts as a tap.
  tile.addEventListener('click', (event) => { if (event.detail === 0) onTap(); });
}
