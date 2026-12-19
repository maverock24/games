import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createGame,
  applyMove,
  scoreRound,
  endBonuses,
  winner,
} from './rules.js';

const TILE = { kind: 'tile', colour: 'red' };

/** @type {import('./tiles.js').Colour[][]} */
const FULL_ROWS = [
  ['blue', 'yellow', 'red', 'black', 'white'],
  ['white', 'blue', 'yellow', 'red', 'black'],
  ['black', 'white', 'blue', 'yellow', 'red'],
  ['red', 'black', 'white', 'blue', 'yellow'],
  ['yellow', 'red', 'black', 'white', 'blue'],
];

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
 * @param {import('./rules.js').Player} player
 * @param {any[]} rows
 */
function setFullRows(player, rows) {
  for (const row of rows) {
    player.wall[row] = FULL_ROWS[row].slice();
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
      if (patch.fullRows) {
        setFullRows(player, patch.fullRows);
      }
    }
  }
  return state;
}

test('no horizontal row of 5 after wall tiling -> next round prepared, no bonuses', () => {
  const state = makeState({
    factories: [[], [], [], [], []],
    centre: [],
    phase: 'roundEnd',
    tokenHolder: 0,
    players: {
      0: {
        score: 10,
        patternLines: { 1: ['blue', 'blue'] },
        wall: [
          [0, 0, 'blue'],
          [0, 1, 'yellow'],
          [0, 2, 'red'],
          [0, 3, 'black'],
        ],
      },
    },
  });
  const next = scoreRound(state);
  assert.equal(next.players[0].score, 12);
  assert.equal(next.players[1].score, 0);
  assert.equal(next.gameOver, false);
  assert.equal(next.winner, null);
  assert.equal(next.phase, 'draft');
  assert.equal(next.round, 2);
  assert.equal(next.active, 0);
  assert.deepEqual(next.lastRound, [
    { wallPoints: 2, floorPenalty: 0 },
    { wallPoints: 0, floorPenalty: 0 },
  ]);
  for (const factory of next.factories) {
    assert.equal(factory.length, 4);
  }
});

test('completed horizontal row of 5 ends the game after wall tiling and skips refill', () => {
  const state = makeState({
    factories: [['red'], ['blue', 'blue'], [], [], []],
    centre: ['yellow'],
    bag: [],
    lid: ['black', 'blue', 'yellow', 'red', 'blue'],
    tokenInCentre: false,
    tokenHolder: 1,
    active: 0,
    starter: 0,
    round: 1,
    phase: 'roundEnd',
    players: {
      0: {
        score: 10,
        floor: [TILE, null, null, null, null, null, null],
        patternLines: { 0: ['white'] },
        wall: [
          [0, 0, 'blue'],
          [0, 1, 'yellow'],
          [0, 2, 'red'],
          [0, 3, 'black'],
        ],
      },
    },
  });
  /** @type {any} */
  const next = scoreRound(state);
  assert.equal(next.players[0].wall[0][4], 'white');
  assert.equal(next.players[0].score, 16);
  assert.equal(next.gameOver, true);
  assert.equal(next.phase, 'over');
  assert.deepEqual(next.winner, { kind: 'player', index: 0 });
  assert.deepEqual(next.lastRound[0], { wallPoints: 5, floorPenalty: 1 });
  assert.deepEqual(next.players[0].floor, [
    null,
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  assert.deepEqual(next.factories, [['red'], ['blue', 'blue'], [], [], []]);
  assert.deepEqual(next.centre, ['yellow']);
  assert.deepEqual(next.bag, []);
  assert.deepEqual(next.lid, ['black', 'blue', 'yellow', 'red', 'blue', 'red']);
  assert.equal(next.round, 1);
  assert.equal(next.active, 0);
  assert.equal(next.tokenHolder, 1);
  assert.equal(next.tokenInCentre, false);
});

test('mid-draft state never sets gameOver before wall tiling', () => {
  const state = makeState({
    factories: [
      ['red', 'red'],
      ['yellow', 'yellow', 'yellow', 'yellow'],
      [],
      [],
      [],
    ],
    centre: [],
    active: 0,
    tokenInCentre: true,
    phase: 'draft',
    players: {
      0: {
        patternLines: { 0: ['white'] },
        wall: [
          [0, 0, 'blue'],
          [0, 1, 'yellow'],
          [0, 2, 'red'],
          [0, 3, 'black'],
        ],
      },
    },
  });
  const drafted = applyMove(state, {
    source: { kind: 'factory', index: 0 },
    colour: 'red',
    target: { kind: 'pattern', line: 1 },
  });
  assert.equal(drafted.phase, 'draft');
  assert.equal(drafted.gameOver, false);
  assert.equal(drafted.winner, null);
  assert.equal(drafted.players[0].wall[0][4], null);
  assert.deepEqual(drafted.players[0].patternLines[1].tiles, ['red', 'red']);

  const tiled = scoreRound(drafted);
  assert.equal(tiled.players[0].wall[0][4], 'white');
  assert.equal(tiled.gameOver, true);
  assert.equal(tiled.phase, 'over');
  assert.equal(tiled.players[0].score, 9);
  assert.deepEqual(tiled.winner, { kind: 'player', index: 0 });
});

test('end bonuses are +2 per row, +7 per column, +10 per colour (full wall adds 95)', () => {
  const rowOnly = makeState({
    players: { 0: { fullRows: [0] } },
  });
  assert.deepEqual(endBonuses(rowOnly), [2, 0]);

  const colOnly = makeState({
    players: {
      0: {
        wall: [
          [0, 0, 'blue'],
          [1, 0, 'white'],
          [2, 0, 'black'],
          [3, 0, 'red'],
          [4, 0, 'yellow'],
        ],
      },
    },
  });
  assert.deepEqual(endBonuses(colOnly), [7, 0]);

  const colourOnly = makeState({
    players: {
      0: {
        wall: [
          [0, 0, 'blue'],
          [1, 1, 'blue'],
          [2, 2, 'blue'],
          [3, 3, 'blue'],
          [4, 4, 'blue'],
        ],
      },
    },
  });
  assert.deepEqual(endBonuses(colourOnly), [10, 0]);

  const rowAndCol = makeState({
    players: {
      0: {
        wall: [
          [0, 0, 'blue'],
          [0, 1, 'yellow'],
          [0, 2, 'red'],
          [0, 3, 'black'],
          [0, 4, 'white'],
          [1, 0, 'white'],
          [2, 0, 'black'],
          [3, 0, 'red'],
          [4, 0, 'yellow'],
        ],
      },
    },
  });
  assert.deepEqual(endBonuses(rowAndCol), [9, 0]);

  const full = makeState({
    players: { 0: { fullRows: [0, 1, 2, 3, 4] } },
  });
  assert.deepEqual(endBonuses(full), [95, 0]);
});

test('tie on points breaks on more completed horizontal rows', () => {
  const twoRows = makeState({
    players: {
      0: { score: 12, fullRows: [0, 1] },
      1: { score: 12, fullRows: [0] },
    },
  });
  assert.deepEqual(winner(twoRows), { kind: 'player', index: 0 });

  const otherTwoRows = makeState({
    players: {
      0: { score: 12, fullRows: [0] },
      1: { score: 12, fullRows: [0, 1] },
    },
  });
  assert.deepEqual(winner(otherTwoRows), { kind: 'player', index: 1 });

  const morePoints = makeState({
    players: {
      0: { score: 15, fullRows: [0] },
      1: { score: 12, fullRows: [0, 1] },
    },
  });
  assert.deepEqual(winner(morePoints), { kind: 'player', index: 0 });
});

test('tie on points and rows is a draw', () => {
  const tiedRows = makeState({
    players: {
      0: { score: 12, fullRows: [0] },
      1: { score: 12, fullRows: [0] },
    },
  });
  assert.deepEqual(winner(tiedRows), { kind: 'draw' });

  const tiedEmpty = makeState({
    players: {
      0: { score: 5 },
      1: { score: 5 },
    },
  });
  assert.deepEqual(winner(tiedEmpty), { kind: 'draw' });

  const mutualFinish = makeState({
    phase: 'roundEnd',
    tokenHolder: 0,
    players: {
      0: {
        patternLines: { 0: ['white'] },
        wall: [
          [0, 0, 'blue'],
          [0, 1, 'yellow'],
          [0, 2, 'red'],
          [0, 3, 'black'],
        ],
      },
      1: {
        patternLines: { 0: ['white'] },
        wall: [
          [0, 0, 'blue'],
          [0, 1, 'yellow'],
          [0, 2, 'red'],
          [0, 3, 'black'],
        ],
      },
    },
  });
  const ended = scoreRound(mutualFinish);
  assert.equal(ended.gameOver, true);
  assert.equal(ended.phase, 'over');
  assert.equal(ended.players[0].score, 7);
  assert.equal(ended.players[1].score, 7);
  assert.deepEqual(ended.winner, { kind: 'draw' });
});
