import test from 'node:test';
import assert from 'node:assert/strict';

import { createGame, sources, legalTargets } from './rules.js';

/**
 * @param {any} [overrides]
 * @returns {import('./rules.js').State}
 */
function stateWith(overrides = {}) {
  const state = createGame(1);
  if (overrides.factories) {
    state.factories = overrides.factories;
  }
  if (overrides.centre) {
    state.centre = overrides.centre;
  }
  if (overrides.active !== undefined) {
    state.active = overrides.active;
  }
  if (overrides.patternLines) {
    for (const [line, tiles] of Object.entries(overrides.patternLines)) {
      state.players[state.active].patternLines[Number(line)].tiles = tiles;
    }
  }
  if (overrides.wall) {
    for (const [line, colour] of Object.entries(overrides.wall)) {
      const row = state.players[state.active].wall[Number(line)];
      const column = WALL_INDEX(colour, Number(line));
      row[column] = colour;
    }
  }
  return state;
}

/**
 * @param {import('./tiles.js').Colour} colour
 * @param {number} line
 * @returns {number}
 */
function WALL_INDEX(colour, line) {
  const rows = [
    ['blue', 'yellow', 'red', 'black', 'white'],
    ['white', 'blue', 'yellow', 'red', 'black'],
    ['black', 'white', 'blue', 'yellow', 'red'],
    ['red', 'black', 'white', 'blue', 'yellow'],
    ['yellow', 'red', 'black', 'white', 'blue'],
  ];
  return rows[line].indexOf(colour);
}

/**
 * @param {any[]} targets
 * @param {string} kind
 * @param {number} [line]
 * @returns {boolean}
 */
function hasTarget(targets, kind, line) {
  if (kind === 'floor') {
    return targets.some((target) => target.kind === 'floor');
  }
  return targets.some(
    (target) => target.kind === 'pattern' && target.line === line,
  );
}

test('factory sources are one per distinct colour with the full count', () => {
  const state = stateWith({
    factories: [
      ['blue', 'blue', 'red', 'red'],
      [],
      ['yellow', 'yellow', 'yellow', 'blue'],
      ['red', 'blue', 'red', 'blue'],
      ['white', 'black', 'black', 'white'],
    ],
    centre: ['blue', 'blue', 'red'],
  });
  const list = sources(state);
  assert.deepEqual(list, [
    { kind: 'factory', index: 0, colour: 'blue', count: 2 },
    { kind: 'factory', index: 0, colour: 'red', count: 2 },
    { kind: 'factory', index: 2, colour: 'yellow', count: 3 },
    { kind: 'factory', index: 2, colour: 'blue', count: 1 },
    { kind: 'factory', index: 3, colour: 'red', count: 2 },
    { kind: 'factory', index: 3, colour: 'blue', count: 2 },
    { kind: 'factory', index: 4, colour: 'white', count: 2 },
    { kind: 'factory', index: 4, colour: 'black', count: 2 },
    { kind: 'centre', colour: 'blue', count: 2 },
    { kind: 'centre', colour: 'red', count: 1 },
  ]);
  assert.equal(list.length, 10);
});

test('pattern target rejected when line holds another colour', () => {
  const state = stateWith({
    factories: [['blue', 'blue', 'red', 'yellow']],
    patternLines: { 1: ['red'] },
  });
  const blueTargets = legalTargets(
    state,
    { kind: 'factory', index: 0 },
    'blue',
  );
  assert.equal(hasTarget(blueTargets, 'pattern', 1), false);
  assert.equal(hasTarget(blueTargets, 'pattern', 0), true);
  assert.equal(hasTarget(blueTargets, 'pattern', 2), true);
  assert.equal(hasTarget(blueTargets, 'pattern', 3), true);
  assert.equal(hasTarget(blueTargets, 'pattern', 4), true);
  assert.equal(hasTarget(blueTargets, 'floor'), true);
  assert.equal(blueTargets.length, 5);

  const redTargets = legalTargets(state, { kind: 'factory', index: 0 }, 'red');
  assert.equal(hasTarget(redTargets, 'pattern', 1), true);
  assert.equal(redTargets.length, 6);
});

test('pattern target rejected when the matching wall row already holds that colour', () => {
  const state = stateWith({
    factories: [['blue', 'blue', 'red', 'yellow']],
    wall: { 0: 'blue' },
  });
  const blueTargets = legalTargets(
    state,
    { kind: 'factory', index: 0 },
    'blue',
  );
  assert.equal(hasTarget(blueTargets, 'pattern', 0), false);
  assert.equal(hasTarget(blueTargets, 'pattern', 1), true);
  assert.equal(hasTarget(blueTargets, 'floor'), true);
  assert.equal(blueTargets.length, 5);

  const redTargets = legalTargets(state, { kind: 'factory', index: 0 }, 'red');
  assert.equal(hasTarget(redTargets, 'pattern', 0), true);
  assert.equal(redTargets.length, 6);
});

test('pattern target rejected when line is full', () => {
  const state = stateWith({
    factories: [['blue', 'blue', 'red', 'yellow']],
    patternLines: { 0: ['blue'], 1: ['blue', 'blue'] },
  });
  const targets = legalTargets(state, { kind: 'factory', index: 0 }, 'blue');
  assert.equal(hasTarget(targets, 'pattern', 0), false);
  assert.equal(hasTarget(targets, 'pattern', 1), false);
  assert.equal(hasTarget(targets, 'pattern', 2), true);
  assert.equal(hasTarget(targets, 'pattern', 3), true);
  assert.equal(hasTarget(targets, 'pattern', 4), true);
  assert.equal(hasTarget(targets, 'floor'), true);
  assert.equal(targets.length, 4);
});

test('floor target always legal; centre with one tile still yields a legal move (no minimum-one-tile rule)', () => {
  const state = stateWith({
    factories: [['blue', 'blue', 'blue', 'blue'], [], [], [], []],
    centre: ['red'],
  });
  const list = sources(state);
  const centreSources = list.filter((source) => source.kind === 'centre');
  assert.deepEqual(centreSources, [
    { kind: 'centre', colour: 'red', count: 1 },
  ]);

  const targets = legalTargets(state, centreSources[0], 'red');
  assert.equal(hasTarget(targets, 'floor'), true);
  assert.equal(hasTarget(targets, 'pattern', 0), true);
  assert.equal(targets.length, 6);

  const fullFloorState = stateWith({
    factories: [['blue', 'blue', 'blue', 'blue'], [], [], [], []],
    centre: ['red'],
    patternLines: {
      0: ['blue'],
      1: ['blue', 'blue'],
      2: ['blue', 'blue', 'blue'],
      3: ['blue', 'blue', 'blue', 'blue'],
      4: ['blue', 'blue', 'blue', 'blue', 'blue'],
    },
  });
  const floorOnly = legalTargets(fullFloorState, { kind: 'centre' }, 'red');
  assert.deepEqual(floorOnly, [{ kind: 'floor' }]);
});

test('empty factory yields no source and no pass when tiles remain', () => {
  const state = stateWith({
    factories: [[], [], [], [], []],
    centre: ['blue', 'blue'],
  });
  const list = sources(state);
  assert.deepEqual(list, [{ kind: 'centre', colour: 'blue', count: 2 }]);
  assert.equal(list.length, 1);

  const mixed = stateWith({
    factories: [[], ['yellow', 'yellow'], [], [], []],
    centre: [],
  });
  const mixedSources = sources(mixed);
  assert.deepEqual(mixedSources, [
    { kind: 'factory', index: 1, colour: 'yellow', count: 2 },
  ]);
  assert.equal(mixedSources.length, 1);
  assert.equal(
    mixedSources.some((source) => source.index === 0),
    false,
  );
});
