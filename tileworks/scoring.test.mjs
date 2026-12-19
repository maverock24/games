import test from 'node:test';
import assert from 'node:assert/strict';

import { createGame, applyMove, scoreRound, evaluateMove } from './rules.js';

/** @type {import('./rules.js').FloorSlot} */
const TILE = { kind: 'tile', colour: 'red' };
/** @type {import('./rules.js').FloorSlot} */
const TOKEN = { kind: 'token' };

/**
 * @param {import('./rules.js').Player} player
 * @param {any[]} cells
 */
function setWall(player, cells) {
  for (const [row, col, colour] of cells) {
    player.wall[row][col] = colour;
  }
}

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
  if (overrides.bag) {
    state.bag = overrides.bag;
  }
  if (overrides.lid) {
    state.lid = overrides.lid;
  }
  if (overrides.tokenInCentre !== undefined) {
    state.tokenInCentre = overrides.tokenInCentre;
  }
  if (overrides.tokenHolder !== undefined) {
    state.tokenHolder = overrides.tokenHolder;
  }
  if (overrides.active !== undefined) {
    state.active = overrides.active;
  }
  if (overrides.starter !== undefined) {
    state.starter = overrides.starter;
  }
  if (overrides.phase) {
    state.phase = overrides.phase;
  }
  if (overrides.round !== undefined) {
    state.round = overrides.round;
  }
  if (overrides.players) {
    for (const [index, patch] of Object.entries(overrides.players)) {
      const player = state.players[Number(index)];
      if (patch.score !== undefined) {
        player.score = patch.score;
      }
      if (patch.floor) {
        player.floor = patch.floor;
      }
      if (patch.patternLines) {
        for (const [line, tiles] of Object.entries(patch.patternLines)) {
          player.patternLines[Number(line)].tiles = tiles;
        }
      }
      if (patch.wall) {
        setWall(player, patch.wall);
      }
    }
  }
  return state;
}

test('complete lines move rightmost tile to the matching wall cell top to bottom and leftovers go to lid', () => {
  const state = makeState({
    factories: [[], [], [], [], []],
    centre: [],
    phase: 'roundEnd',
    tokenHolder: 0,
    players: {
      0: {
        patternLines: { 0: ['yellow'], 1: ['blue', 'blue'] },
        wall: [
          [1, 0, 'white'],
          [1, 2, 'yellow'],
        ],
      },
    },
  });
  const before = JSON.parse(JSON.stringify(state));
  const next = scoreRound(state);
  assert.equal(next.players[0].wall[0][1], 'yellow');
  assert.equal(next.players[0].wall[1][1], 'blue');
  assert.deepEqual(next.players[0].patternLines[0].tiles, []);
  assert.deepEqual(next.players[0].patternLines[1].tiles, []);
  assert.equal(next.players[0].score, 6);
  assert.deepEqual(next.lid, ['blue']);
  assert.deepEqual(next.lastRound, [
    { wallPoints: 6, floorPenalty: 0 },
    { wallPoints: 0, floorPenalty: 0 },
  ]);
  assert.deepEqual(state, before);
});

test('incomplete pattern lines persist across the round', () => {
  const state = makeState({
    phase: 'roundEnd',
    tokenHolder: 0,
    players: {
      0: { patternLines: { 2: ['red', 'red'], 4: ['black'] } },
    },
  });
  const next = scoreRound(state);
  assert.deepEqual(next.players[0].patternLines[2].tiles, ['red', 'red']);
  assert.deepEqual(next.players[0].patternLines[4].tiles, ['black']);
  assert.equal(next.players[0].score, 0);
  assert.deepEqual(next.players[0].wall[2], [null, null, null, null, null]);
  assert.equal(next.round, 2);
  assert.equal(next.phase, 'draft');
  assert.deepEqual(next.centre, []);
  for (const factory of next.factories) {
    assert.equal(factory.length, 4);
  }
});

test('isolated wall tile scores 1', () => {
  const state = makeState({
    phase: 'roundEnd',
    tokenHolder: 0,
    players: {
      0: { patternLines: { 0: ['blue'] } },
    },
  });
  const before = JSON.parse(JSON.stringify(state));
  /** @type {any} */
  const next = scoreRound(state);
  assert.deepEqual(next.players[0].wall[0], ['blue', null, null, null, null]);
  assert.equal(next.players[0].score, 1);
  assert.equal(next.lastRound[0].wallPoints, 1);
  assert.deepEqual(state, before);
});

test('horizontal link of 4 plus vertical link of 3 scores 7 (tile counted twice)', () => {
  const state = makeState({
    phase: 'roundEnd',
    tokenHolder: 0,
    players: {
      0: {
        patternLines: { 2: ['blue', 'blue', 'blue'] },
        wall: [
          [2, 0, 'black'],
          [2, 1, 'white'],
          [2, 3, 'yellow'],
          [1, 2, 'yellow'],
          [3, 2, 'white'],
        ],
      },
    },
  });
  /** @type {any} */
  const next = scoreRound(state);
  assert.equal(next.players[0].wall[2][2], 'blue');
  assert.equal(next.players[0].score, 7);
  assert.equal(next.lastRound[0].wallPoints, 7);
  assert.deepEqual(next.lid, ['blue', 'blue']);
});

test('floor penalty is the sum of the pinned table, 4 tiles plus token costs 8', () => {
  const state = makeState({
    phase: 'roundEnd',
    tokenHolder: 0,
    players: {
      0: {
        score: 10,
        floor: [TOKEN, TILE, TILE, TILE, TILE, null, null],
      },
    },
  });
  /** @type {any} */
  const next = scoreRound(state);
  assert.equal(next.players[0].score, 2);
  assert.equal(next.lastRound[0].floorPenalty, 8);
  assert.deepEqual(next.players[0].floor, [
    null,
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  assert.deepEqual(next.lid, ['red', 'red', 'red', 'red']);
  assert.equal(next.tokenHolder, 0);
});

test('seven occupied spaces cost 14, an eighth tile costs nothing, score floor is 0', () => {
  const full = [TOKEN, TILE, TILE, TILE, TILE, TILE, TILE];
  const broke = makeState({
    phase: 'roundEnd',
    tokenHolder: 0,
    players: { 0: { score: 1, floor: full } },
  });
  /** @type {any} */
  const afterBroke = scoreRound(broke);
  assert.equal(afterBroke.players[0].score, 0);
  assert.equal(afterBroke.lastRound[0].floorPenalty, 14);

  const solvent = makeState({
    phase: 'roundEnd',
    tokenHolder: 0,
    players: { 0: { score: 20, floor: full } },
  });
  const afterSolvent = scoreRound(solvent);
  assert.equal(afterSolvent.players[0].score, 6);

  const overflow = makeState({
    factories: [['blue', 'blue', 'blue', 'blue'], [], [], [], []],
    centre: [],
    active: 0,
    tokenHolder: 1,
    players: { 0: { score: 30, floor: full } },
  });
  const moved = applyMove(overflow, {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'floor' },
  });
  assert.equal(moved.players[0].floor.length, 7);
  assert.deepEqual(moved.lid, ['blue', 'blue', 'blue', 'blue']);
  /** @type {any} */
  const afterOverflow = scoreRound(moved);
  assert.equal(afterOverflow.lastRound[0].floorPenalty, 14);
  assert.equal(afterOverflow.players[0].score, 16);
});

test('marker returns to holder who starts the next round and factories refill 4 per factory, bag recycled from lid', () => {
  const lid = new Array(27).fill('red');
  const state = makeState({
    phase: 'roundEnd',
    tokenHolder: 1,
    tokenInCentre: false,
    active: 0,
    starter: 0,
    bag: [],
    lid,
    centre: ['yellow'],
    factories: [[], [], [], [], []],
    players: { 1: { floor: [TOKEN, null, null, null, null, null, null] } },
  });
  const next = scoreRound(state);
  assert.equal(next.active, 1);
  assert.equal(next.starter, 1);
  assert.equal(next.tokenHolder, 1);
  assert.equal(next.round, 2);
  assert.equal(next.phase, 'draft');
  assert.equal(next.tokenInCentre, true);
  assert.deepEqual(next.centre, []);
  assert.equal(next.lid.length, 0);
  assert.equal(next.bag.length, 7);
  for (const factory of next.factories) {
    assert.equal(factory.length, 4);
  }

  const short = makeState({
    phase: 'roundEnd',
    tokenHolder: 1,
    tokenInCentre: false,
    active: 0,
    starter: 0,
    bag: [],
    lid: ['red', 'blue', 'yellow', 'red', 'blue', 'yellow', 'red'],
    centre: [],
    factories: [[], [], [], [], []],
  });
  const afterShort = scoreRound(short);
  assert.equal(afterShort.round, 2);
  assert.equal(afterShort.phase, 'draft');
  assert.equal(afterShort.active, 1);
  assert.equal(afterShort.factories[0].length, 4);
  assert.equal(afterShort.factories[1].length, 3);
  assert.equal(afterShort.factories[2].length, 0);
  assert.equal(afterShort.factories[3].length, 0);
  assert.equal(afterShort.factories[4].length, 0);
  assert.equal(afterShort.bag.length, 0);
  assert.equal(afterShort.lid.length, 0);
});

test('evaluateMove returns wallPoints, floorPenalty and wastedTiles on a pinned state', () => {
  const state = makeState({
    factories: [['blue', 'blue', 'blue', 'blue'], [], [], [], []],
    centre: [],
    active: 0,
    tokenHolder: 0,
    players: {
      0: {
        patternLines: { 1: ['blue'] },
        wall: [[1, 0, 'white']],
      },
    },
  });
  const before = JSON.parse(JSON.stringify(state));
  const result = evaluateMove(state, {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'pattern', line: 1 },
  });
  assert.deepEqual(result, { wallPoints: 2, floorPenalty: 4, wastedTiles: 3 });
  assert.deepEqual(state, before);
});
