import test from 'node:test';
import assert from 'node:assert/strict';

import { createGame, applyMove } from './rules.js';

/**
 * @param {any} [overrides]
 * @returns {import('./rules.js').State}
 */
function makeState(overrides = {}) {
  const state = createGame(1);
  if (overrides.factories) {
    state.factories = overrides.factories;
  }
  if (overrides.centre) {
    state.centre = overrides.centre;
  }
  if (overrides.tokenInCentre !== undefined) {
    state.tokenInCentre = overrides.tokenInCentre;
  }
  if (overrides.active !== undefined) {
    state.active = overrides.active;
  }
  if (overrides.floor) {
    state.players[state.active].floor = overrides.floor;
  }
  if (overrides.patternLines) {
    for (const [line, tiles] of Object.entries(overrides.patternLines)) {
      state.players[state.active].patternLines[Number(line)].tiles = tiles;
    }
  }
  if (overrides.wall) {
    for (const [line, colour] of Object.entries(overrides.wall)) {
      const row = state.players[state.active].wall[Number(line)];
      row[WALL_INDEX(colour, Number(line))] = colour;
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

test('factory pick removes that colour and moves leftovers to the centre', () => {
  const state = makeState({
    factories: [['blue', 'red', 'blue', 'yellow'], [], [], [], []],
    centre: [],
  });
  const before = JSON.parse(JSON.stringify(state));
  const next = applyMove(state, {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'pattern', line: 1 },
  });
  assert.deepEqual(next.factories[0], []);
  assert.deepEqual(next.centre, ['red', 'yellow']);
  assert.deepEqual(next.players[0].patternLines[1].tiles, ['blue', 'blue']);
  assert.equal(next.tokenInCentre, true);
  assert.deepEqual(next.players[0].floor, [
    null,
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  assert.deepEqual(state, before);
});

test('pick from centre puts the start token in the leftmost free floor space', () => {
  const occupied = { kind: 'tile', colour: 'yellow' };
  const state = makeState({
    factories: [[], [], [], [], []],
    centre: ['blue', 'blue', 'red'],
    floor: [occupied, null, null, null, null, null, null],
  });
  const next = applyMove(state, {
    source: { kind: 'centre' },
    colour: 'blue',
    target: { kind: 'pattern', line: 4 },
  });
  assert.deepEqual(next.players[0].floor, [
    { kind: 'tile', colour: 'yellow' },
    { kind: 'token' },
    null,
    null,
    null,
    null,
    null,
  ]);
  assert.equal(next.tokenHolder, 0);
  assert.equal(next.tokenInCentre, false);
  assert.deepEqual(next.centre, ['red']);
  assert.deepEqual(next.players[0].patternLines[4].tiles, ['blue', 'blue']);
  assert.equal(next.phase, 'draft');
});

test('overflow beyond the pattern line size goes to the floor line left to right', () => {
  const state = makeState({
    factories: [['blue', 'blue', 'blue', 'red'], [], [], [], []],
    centre: [],
  });
  const next = applyMove(state, {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'pattern', line: 0 },
  });
  assert.equal(next.players[0].patternLines[0].size, 1);
  assert.deepEqual(next.players[0].patternLines[0].tiles, ['blue']);
  assert.deepEqual(next.players[0].floor, [
    { kind: 'tile', colour: 'blue' },
    { kind: 'tile', colour: 'blue' },
    null,
    null,
    null,
    null,
    null,
  ]);
  assert.deepEqual(next.factories[0], []);
  assert.deepEqual(next.centre, ['red']);
  assert.deepEqual(next.lid, []);
});

test('floor fills left to right and caps at 7, extras go to lid', () => {
  const filled = { kind: 'tile', colour: 'yellow' };
  const state = makeState({
    factories: [['blue', 'blue', 'blue', 'blue'], [], [], [], []],
    centre: [],
    floor: [filled, filled, filled, filled, filled, null, null],
  });
  const next = applyMove(state, {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'floor' },
  });
  assert.equal(next.players[0].floor.length, 7);
  assert.deepEqual(next.players[0].floor, [
    { kind: 'tile', colour: 'yellow' },
    { kind: 'tile', colour: 'yellow' },
    { kind: 'tile', colour: 'yellow' },
    { kind: 'tile', colour: 'yellow' },
    { kind: 'tile', colour: 'yellow' },
    { kind: 'tile', colour: 'blue' },
    { kind: 'tile', colour: 'blue' },
  ]);
  assert.deepEqual(next.lid, ['blue', 'blue']);
  assert.equal(next.lid.length, 2);
});

test('choosing the floor target sends every picked tile to the floor', () => {
  const state = makeState({
    factories: [['blue', 'blue', 'blue', 'blue'], [], [], [], []],
    centre: [],
  });
  const next = applyMove(state, {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'floor' },
  });
  assert.deepEqual(next.players[0].floor, [
    { kind: 'tile', colour: 'blue' },
    { kind: 'tile', colour: 'blue' },
    { kind: 'tile', colour: 'blue' },
    { kind: 'tile', colour: 'blue' },
    null,
    null,
    null,
  ]);
  assert.deepEqual(
    next.players[0].patternLines.map((line) => line.tiles),
    [[], [], [], [], []],
  );
  assert.deepEqual(next.lid, []);
});

test('turn alternates and last pick leaves draft phase with phase roundEnd', () => {
  const state = makeState({
    factories: [['blue', 'yellow'], [], [], [], []],
    centre: [],
  });
  assert.equal(state.active, 0);
  const first = applyMove(state, {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'floor' },
  });
  assert.equal(first.active, 1);
  assert.equal(first.phase, 'draft');
  assert.deepEqual(first.centre, ['yellow']);

  const second = applyMove(first, {
    source: { kind: 'centre' },
    colour: 'yellow',
    target: { kind: 'floor' },
  });
  assert.equal(second.active, 0);
  assert.equal(second.phase, 'roundEnd');
  assert.equal(second.tokenHolder, 1);
  assert.equal(second.tokenInCentre, false);
  assert.deepEqual(second.centre, []);
  for (const factory of second.factories) {
    assert.deepEqual(factory, []);
  }
});

test('taking the only tile in the centre is legal and takes the token', () => {
  const state = makeState({
    factories: [[], ['blue', 'blue', 'blue', 'blue'], [], [], []],
    centre: ['red'],
  });
  const next = applyMove(state, {
    source: { kind: 'centre' },
    colour: 'red',
    target: { kind: 'floor' },
  });
  assert.deepEqual(next.centre, []);
  assert.equal(next.tokenHolder, 0);
  assert.equal(next.tokenInCentre, false);
  assert.deepEqual(next.players[0].floor, [
    { kind: 'token' },
    { kind: 'tile', colour: 'red' },
    null,
    null,
    null,
    null,
    null,
  ]);
  assert.equal(next.phase, 'draft');
});

test('applyMove rejects an illegal target', () => {
  const state = makeState({
    factories: [['blue', 'blue', 'red', 'yellow'], [], [], [], []],
    centre: [],
    patternLines: { 1: ['red'] },
  });
  assert.throws(
    () =>
      applyMove(state, {
        source: { kind: 'factory', index: 0 },
        colour: 'blue',
        target: { kind: 'pattern', line: 1 },
      }),
    Error,
  );
  assert.throws(
    () =>
      applyMove(
        state,
        /** @type {any} */ ({
          source: { kind: 'factory', index: 0 },
          colour: 'green',
          target: { kind: 'floor' },
        }),
      ),
    Error,
  );
  const fullLine = makeState({
    factories: [['blue', 'blue', 'red', 'yellow'], [], [], [], []],
    centre: [],
    patternLines: { 0: ['blue'] },
  });
  assert.throws(
    () =>
      applyMove(fullLine, {
        source: { kind: 'factory', index: 0 },
        colour: 'blue',
        target: { kind: 'pattern', line: 0 },
      }),
    Error,
  );
  const wallBlocked = makeState({
    factories: [['blue', 'blue', 'red', 'yellow'], [], [], [], []],
    centre: [],
    wall: { 0: 'blue' },
  });
  assert.throws(
    () =>
      applyMove(wallBlocked, {
        source: { kind: 'factory', index: 0 },
        colour: 'blue',
        target: { kind: 'pattern', line: 0 },
      }),
    Error,
  );
});
