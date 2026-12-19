import { GLYPHS } from './tiles.js';
import { legalTargets, sources as listSources } from './rules.js';

/** @typedef {import('./rules.js').Colour} Colour */
/** @typedef {import('./rules.js').Player} Player */
/** @typedef {import('./rules.js').Source} Source */
/** @typedef {import('./rules.js').State} State */

/**
 * @typedef {object} Selection
 * @property {Source} source
 * @property {Colour} colour
 */

/**
 * @typedef {object} SourceView
 * @property {'factory' | 'centre'} kind
 * @property {number | undefined} index
 * @property {Colour} colour
 * @property {number} count
 * @property {string} position
 * @property {string} key
 * @property {string} ariaLabel
 * @property {boolean} selected
 * @property {boolean} disabled
 */

/**
 * @typedef {object} TargetView
 * @property {'pattern' | 'floor'} kind
 * @property {number} [line]
 * @property {number} [size]
 * @property {string} position
 * @property {string} key
 * @property {string} ariaLabel
 * @property {boolean} disabled
 */

/**
 * @typedef {object} ViewModel
 * @property {SourceView[]} sources
 * @property {TargetView[]} targets
 * @property {string} status
 * @property {State} state
 * @property {Selection | null} selection
 * @property {boolean} humanTurn
 * @property {boolean} gameOver
 */

/** @typedef {{ targets: any[] }} RowViewModel */

/**
 * @typedef {object} Handlers
 * @property {(source: any) => void} [onSource]
 * @property {(target: any) => void} [onTarget]
 */

const HUMAN = 0;

/**
 * @param {{ kind: 'factory', index: number } | { kind: 'centre' } | { kind: 'pattern', line: number } | { kind: 'floor' }} entry
 * @returns {string}
 */
function positionOf(entry) {
  if (entry.kind === 'factory') {
    return `factory ${entry.index + 1}`;
  }
  if (entry.kind === 'centre') {
    return 'centre';
  }
  if (entry.kind === 'pattern') {
    return `line ${entry.line + 1}`;
  }
  return 'floor';
}

/**
 * @param {Colour} colour
 * @param {string} position
 * @returns {string}
 */
function tileLabel(colour, position) {
  return `${colour} ${GLYPHS[colour]} at ${position}`;
}

/**
 * @param {Colour} colour
 * @param {string} position
 * @param {number} count
 * @returns {string}
 */
function sourceLabel(colour, position, count) {
  return `${tileLabel(colour, position)}, ${count} ${count === 1 ? 'tile' : 'tiles'}`;
}

/**
 * @param {any} element
 * @returns {string | null}
 */
function controlKey(element) {
  if (!element || !element.dataset) {
    return null;
  }
  if (element.dataset.source) {
    return `source:${element.dataset.source}`;
  }
  if (element.dataset.target) {
    return `target:${element.dataset.target}`;
  }
  return null;
}

/**
 * @param {any} node
 * @param {any[]} [out]
 * @returns {any[]}
 */
function collectControls(node, out = []) {
  if (!node) {
    return out;
  }
  if (controlKey(node)) {
    out.push({ key: controlKey(node), element: node });
  }
  const children = node.children || [];
  for (const child of children) {
    collectControls(child, out);
  }
  return out;
}

/**
 * @param {any} root
 * @param {string} preferredKey
 * @param {string[]} oldOrder
 */
function focusEquivalent(root, preferredKey, oldOrder) {
  const controls = collectControls(root);
  const byKey = new Map(controls.map((entry) => [entry.key, entry.element]));
  const preferred = byKey.get(preferredKey);
  if (preferred && !preferred.disabled) {
    preferred.focus();
    return;
  }
  const start = oldOrder.indexOf(preferredKey);
  for (let step = 1; step <= oldOrder.length; step += 1) {
    const key = oldOrder[(start + step + oldOrder.length) % oldOrder.length];
    const candidate = byKey.get(key);
    if (candidate && !candidate.disabled) {
      candidate.focus();
      return;
    }
  }
  for (const entry of controls) {
    if (!entry.element.disabled) {
      entry.element.focus();
      return;
    }
  }
}

const lastFocusKey = new WeakMap();

/**
 * @param {{ kind: string, index?: number } | null} a
 * @param {{ kind: string, index?: number } | null} b
 * @returns {boolean}
 */
function sameSource(a, b) {
  if (!a || !b) {
    return false;
  }
  if (a.kind !== b.kind) {
    return false;
  }
  if (a.kind === 'factory') {
    return a.index === b.index;
  }
  return true;
}

/**
 * @param {State} state
 * @returns {string}
 */
function lastRoundText(state) {
  if (!state.lastRound) {
    return 'No completed lines yet.';
  }
  const [first, second] = state.lastRound;
  return [
    `Last round: player 1 wall points ${first.wallPoints}, floor penalty ${first.floorPenalty};`,
    `player 2 wall points ${second.wallPoints}, floor penalty ${second.floorPenalty}.`,
  ].join(' ');
}

/**
 * @param {State} state
 * @returns {string}
 */
export function statusText(state) {
  if (state.gameOver) {
    let outcome = '';
    if (state.winner && state.winner.kind === 'player') {
      outcome = ` Player ${state.winner.index + 1} wins.`;
    } else if (state.winner && state.winner.kind === 'draw') {
      outcome = ' Draw.';
    }
    const scores = `Player 1 score ${state.players[0].score}, player 2 score ${state.players[1].score}.`;
    return `Game over. ${scores}${outcome} ${lastRoundText(state)}`;
  }
  const turn =
    state.active === HUMAN ? 'Player 1 turn.' : 'Player 2 (AI) turn.';
  const scores = `Scores: player 1 ${state.players[0].score}, player 2 ${state.players[1].score}.`;
  return `Round ${state.round}. ${turn} ${scores} ${lastRoundText(state)}`;
}

/**
 * @param {State} state
 * @param {Selection | null} selection
 * @returns {ViewModel}
 */
export function viewModel(state, selection) {
  const humanTurn =
    !state.gameOver && state.phase === 'draft' && state.active === HUMAN;
  const resolved =
    selection && selection.source && selection.colour
      ? { source: selection.source, colour: selection.colour }
      : null;

  const sources = listSources(state).map((source) => {
    const position = positionOf(source);
    return {
      kind: source.kind,
      index: source.index,
      colour: source.colour,
      count: source.count,
      position,
      key:
        source.kind === 'centre'
          ? `centre:${source.colour}`
          : `factory:${source.index}:${source.colour}`,
      ariaLabel: sourceLabel(source.colour, position, source.count),
      selected: Boolean(
        resolved &&
        resolved.colour === source.colour &&
        sameSource(resolved.source, source),
      ),
      disabled: !humanTurn,
    };
  });

  const legal =
    resolved && humanTurn
      ? legalTargets(state, resolved.source, resolved.colour)
      : [];
  const player = state.players[HUMAN];
  /** @type {TargetView[]} */
  const targets = [];
  for (let line = 0; line < player.patternLines.length; line += 1) {
    const position = `line ${line + 1}`;
    targets.push({
      kind: 'pattern',
      line,
      size: player.patternLines[line].size,
      position,
      key: `pattern:${line}`,
      ariaLabel: resolved ? tileLabel(resolved.colour, position) : position,
      disabled: !legal.some(
        (option) => option.kind === 'pattern' && option.line === line,
      ),
    });
  }
  targets.push({
    kind: 'floor',
    position: 'floor',
    key: 'floor',
    ariaLabel: resolved ? tileLabel(resolved.colour, 'floor') : 'floor',
    disabled: !legal.some((option) => option.kind === 'floor'),
  });

  return {
    sources,
    targets,
    status: statusText(state),
    state,
    selection: resolved,
    humanTurn,
    gameOver: state.gameOver,
  };
}

/**
 * @param {any} doc
 * @param {Colour} colour
 * @param {string} [label]
 * @returns {any}
 */
function makeTile(doc, colour, label) {
  const tile = doc.createElement('span');
  tile.className = `tile tile-${colour}`;
  if (label) {
    tile.setAttribute('role', 'img');
    tile.setAttribute('aria-label', label);
  }
  const glyph = doc.createElement('span');
  glyph.className = 'tile-glyph';
  glyph.setAttribute('aria-hidden', 'true');
  glyph.textContent = GLYPHS[colour];
  tile.appendChild(glyph);
  return tile;
}

/**
 * @param {any} doc
 * @param {SourceView} source
 * @param {Handlers} [handlers]
 * @returns {any}
 */
function sourceButton(doc, source, handlers) {
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = `tile tile-${source.colour}`;
  button.dataset.source = source.key;
  button.setAttribute('aria-label', source.ariaLabel);
  button.setAttribute('aria-pressed', source.selected ? 'true' : 'false');
  button.disabled = source.disabled;
  const glyph = doc.createElement('span');
  glyph.className = 'tile-glyph';
  glyph.setAttribute('aria-hidden', 'true');
  glyph.textContent = GLYPHS[source.colour];
  button.appendChild(glyph);
  const count = doc.createElement('span');
  count.className = 'count';
  count.setAttribute('aria-hidden', 'true');
  count.textContent = String(source.count);
  button.appendChild(count);
  button.addEventListener('click', () => {
    if (handlers && typeof handlers.onSource === 'function') {
      handlers.onSource(source);
    }
  });
  return button;
}

/**
 * @param {any} doc
 * @param {Player} player
 * @returns {any}
 */
function wallElement(doc, player) {
  const wall = doc.createElement('div');
  wall.className = 'wall';
  for (let row = 0; row < player.wall.length; row += 1) {
    for (let col = 0; col < player.wall[row].length; col += 1) {
      const colour = player.wall[row][col];
      if (colour) {
        wall.appendChild(
          makeTile(
            doc,
            colour,
            `${colour} ${GLYPHS[colour]} at wall row ${row + 1} column ${col + 1}`,
          ),
        );
      } else {
        const empty = doc.createElement('span');
        empty.className = 'wall-empty';
        wall.appendChild(empty);
      }
    }
  }
  return wall;
}

/**
 * @param {any} doc
 * @param {RowViewModel} vm
 * @param {Player} player
 * @param {number} line
 * @param {boolean} isHuman
 * @param {Handlers} [handlers]
 * @returns {any}
 */
function patternRow(doc, vm, player, line, isHuman, handlers) {
  const pattern = player.patternLines[line];
  const row = doc.createElement('div');
  row.className = 'board-row';
  const label = doc.createElement('span');
  label.className = 'row-label';
  label.textContent = `Line ${line + 1}`;
  row.appendChild(label);

  const control = doc.createElement(isHuman ? 'button' : 'div');
  control.className = 'pattern-line';
  if (isHuman) {
    const target = vm.targets.find(
      (option) => option.kind === 'pattern' && option.line === line,
    );
    control.type = 'button';
    control.dataset.target = target.key;
    control.setAttribute('aria-label', target.ariaLabel);
    control.disabled = target.disabled;
    control.addEventListener('click', () => {
      if (handlers && typeof handlers.onTarget === 'function') {
        handlers.onTarget(target);
      }
    });
  }
  for (const colour of pattern.tiles) {
    control.appendChild(
      makeTile(doc, colour, `${colour} ${GLYPHS[colour]} at line ${line + 1}`),
    );
  }
  for (let i = pattern.tiles.length; i < pattern.size; i += 1) {
    const empty = doc.createElement('span');
    empty.className = 'slot-empty';
    control.appendChild(empty);
  }
  row.appendChild(control);
  return row;
}

/**
 * @param {any} doc
 * @param {RowViewModel} vm
 * @param {Player} player
 * @param {boolean} isHuman
 * @param {Handlers} [handlers]
 * @returns {any}
 */
function floorRow(doc, vm, player, isHuman, handlers) {
  const row = doc.createElement('div');
  row.className = 'board-row';
  const label = doc.createElement('span');
  label.className = 'row-label';
  label.textContent = 'Floor';
  row.appendChild(label);

  const control = doc.createElement(isHuman ? 'button' : 'div');
  control.className = 'floor-line';
  if (isHuman) {
    const target = vm.targets.find((option) => option.kind === 'floor');
    control.type = 'button';
    control.dataset.target = target.key;
    control.setAttribute('aria-label', target.ariaLabel);
    control.disabled = target.disabled;
    control.addEventListener('click', () => {
      if (handlers && typeof handlers.onTarget === 'function') {
        handlers.onTarget(target);
      }
    });
  }
  for (let i = 0; i < player.floor.length; i += 1) {
    const slot = player.floor[i];
    if (slot === null) {
      const empty = doc.createElement('span');
      empty.className = 'slot-empty';
      control.appendChild(empty);
    } else if (slot.kind === 'token') {
      const token = doc.createElement('span');
      token.className = 'token';
      token.textContent = '★';
      token.setAttribute('role', 'img');
      token.setAttribute('aria-label', 'start token');
      control.appendChild(token);
    } else {
      control.appendChild(
        makeTile(
          doc,
          slot.colour,
          `${slot.colour} ${GLYPHS[slot.colour]} on floor slot ${i + 1}`,
        ),
      );
    }
  }
  row.appendChild(control);
  return row;
}

/**
 * @param {any} doc
 * @param {RowViewModel} vm
 * @param {Player} player
 * @param {number} index
 * @param {Handlers} [handlers]
 * @returns {any}
 */
function boardElement(doc, vm, player, index, handlers) {
  const isHuman = index === HUMAN;
  const board = doc.createElement('div');
  board.className = 'board';
  board.dataset.player = String(index);
  const heading = doc.createElement('h2');
  heading.textContent = `Player ${index + 1}${isHuman ? '' : ' (AI)'} score ${player.score}`;
  board.appendChild(heading);
  for (let line = 0; line < player.patternLines.length; line += 1) {
    board.appendChild(patternRow(doc, vm, player, line, isHuman, handlers));
  }
  board.appendChild(wallElement(doc, player));
  board.appendChild(floorRow(doc, vm, player, isHuman, handlers));
  return board;
}

/**
 * @param {any} root
 * @param {ViewModel} vm
 * @param {Handlers} [handlers]
 */
export function render(root, vm, handlers) {
  const doc = root.ownerDocument;
  const active = doc.activeElement;
  const activeKey = controlKey(active);
  let focusKey = activeKey;
  if (activeKey) {
    lastFocusKey.set(root, activeKey);
  } else if (
    active &&
    active !== doc.body &&
    active !== doc.documentElement &&
    root.contains(active)
  ) {
    lastFocusKey.delete(root);
  } else {
    focusKey = lastFocusKey.get(root) || null;
  }
  const oldOrder = focusKey
    ? collectControls(root).map((entry) => entry.key)
    : [];
  root.dataset.over = vm.gameOver ? 'true' : 'false';

  const statusEl = root.querySelector('#status');
  if (statusEl) {
    statusEl.textContent = vm.status;
  }

  const factoriesEl = root.querySelector('#factories');
  if (factoriesEl) {
    factoriesEl.textContent = '';
    const byFactory = new Map();
    for (const source of vm.sources) {
      if (source.kind !== 'factory') {
        continue;
      }
      if (!byFactory.has(source.index)) {
        byFactory.set(source.index, []);
      }
      byFactory.get(source.index).push(source);
    }
    vm.state.factories.forEach((_, index) => {
      const box = doc.createElement('div');
      box.className = 'factory';
      const heading = doc.createElement('h2');
      heading.textContent = `Factory ${index + 1}`;
      box.appendChild(heading);
      const row = doc.createElement('div');
      row.className = 'factory-tiles';
      for (const source of byFactory.get(index) || []) {
        row.appendChild(sourceButton(doc, source, handlers));
      }
      box.appendChild(row);
      factoriesEl.appendChild(box);
    });
  }

  const centreEl = root.querySelector('#centre');
  if (centreEl) {
    centreEl.textContent = '';
    const box = doc.createElement('div');
    box.className = 'centre';
    const heading = doc.createElement('h2');
    heading.textContent = vm.state.tokenInCentre
      ? 'Centre (start token)'
      : 'Centre';
    box.appendChild(heading);
    const row = doc.createElement('div');
    row.className = 'centre-tiles';
    const centreSources = vm.sources.filter(
      (source) => source.kind === 'centre',
    );
    for (const source of centreSources) {
      row.appendChild(sourceButton(doc, source, handlers));
    }
    if (centreSources.length === 0) {
      const empty = doc.createElement('p');
      empty.className = 'row-label';
      empty.textContent = 'Empty';
      row.appendChild(empty);
    }
    box.appendChild(row);
    centreEl.appendChild(box);
  }

  const boardsEl = root.querySelector('#boards');
  if (boardsEl) {
    boardsEl.textContent = '';
    vm.state.players.forEach((player, index) => {
      boardsEl.appendChild(boardElement(doc, vm, player, index, handlers));
    });
  }

  if (focusKey) {
    focusEquivalent(root, focusKey, oldOrder);
  }
}
