import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createGame,
  applyMove,
  scoreRound,
  evaluateMove,
  sources,
  legalTargets,
} from './rules.js';
import { makeRng } from './rng.js';
import { chooseMove, aiTurn } from './ai.js';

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
  if (overrides.active !== undefined) {
    state.active = overrides.active;
  }
  if (overrides.tokenInCentre !== undefined) {
    state.tokenInCentre = overrides.tokenInCentre;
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

/**
 * @param {any[]} list
 * @param {import('./rules.js').Move} move
 * @returns {any}
 */
function findSource(list, move) {
  return list.find(
    (source) =>
      source.kind === move.source.kind &&
      source.colour === move.colour &&
      (source.kind === 'centre' || source.index === move.source.index),
  );
}

test('picks the move with the highest wallPoints when no penalty or waste', () => {
  const state = makeState({
    factories: [
      ['blue', 'blue', 'yellow', 'white'],
      ['red', 'red', 'red', 'red'],
      [],
      [],
      [],
    ],
    centre: [],
    players: {
      0: {
        wall: [[1, 0, 'white']],
      },
    },
  });
  const before = JSON.parse(JSON.stringify(state));
  const move = chooseMove(state, makeRng(1));
  assert.deepEqual(move, {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'pattern', line: 1 },
  });
  assert.deepEqual(
    evaluateMove(state, {
      source: { kind: 'factory', index: 0 },
      colour: 'yellow',
      target: { kind: 'pattern', line: 0 },
    }),
    { wallPoints: 1, floorPenalty: 0, wastedTiles: 0 },
  );
  assert.deepEqual(state, before);
});

test('avoids floor penalty even when another move scores more wall points', () => {
  const state = makeState({
    factories: [['blue', 'blue', 'blue', 'yellow'], [], [], [], []],
    centre: [],
    players: {
      0: {
        wall: [
          [0, 2, 'red'],
          [1, 0, 'white'],
          [2, 0, 'black'],
          [3, 0, 'red'],
          [4, 0, 'yellow'],
        ],
      },
    },
  });
  /** @type {import('./rules.js').Move} */
  const greedyWall = {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'pattern', line: 0 },
  };
  /** @type {import('./rules.js').Move} */
  const avoiding = {
    source: { kind: 'factory', index: 0 },
    colour: 'yellow',
    target: { kind: 'pattern', line: 0 },
  };
  assert.deepEqual(evaluateMove(state, greedyWall), {
    wallPoints: 5,
    floorPenalty: 2,
    wastedTiles: 2,
  });
  assert.deepEqual(evaluateMove(state, avoiding), {
    wallPoints: 2,
    floorPenalty: 0,
    wastedTiles: 0,
  });
  assert.deepEqual(chooseMove(state, makeRng(1)), avoiding);
});

test('prefers the move with fewer wasted tiles when wall points and penalty tie', () => {
  const occupied = { kind: 'tile', colour: 'red' };
  const state = makeState({
    factories: [['blue', 'blue', 'blue'], [], [], [], []],
    centre: [],
    players: {
      0: {
        floor: [
          occupied,
          occupied,
          occupied,
          occupied,
          occupied,
          occupied,
          occupied,
        ],
      },
    },
  });
  /** @type {import('./rules.js').Move} */
  const wasteful = {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'pattern', line: 1 },
  };
  /** @type {import('./rules.js').Move} */
  const tidy = {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'pattern', line: 2 },
  };
  assert.deepEqual(evaluateMove(state, wasteful), {
    wallPoints: 1,
    floorPenalty: 14,
    wastedTiles: 1,
  });
  assert.deepEqual(evaluateMove(state, tidy), {
    wallPoints: 1,
    floorPenalty: 14,
    wastedTiles: 0,
  });
  assert.deepEqual(chooseMove(state, makeRng(1)), tidy);
});

test('equal-scoring moves break deterministically from the seeded rng', () => {
  const state = makeState({
    factories: [['blue', 'yellow'], [], [], [], []],
    centre: [],
  });
  /** @type {import('./rules.js').Move} */
  const blue = {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
    target: { kind: 'pattern', line: 0 },
  };
  /** @type {import('./rules.js').Move} */
  const yellow = {
    source: { kind: 'factory', index: 0 },
    colour: 'yellow',
    target: { kind: 'pattern', line: 0 },
  };
  assert.equal(evaluateMove(state, blue).wallPoints, 1);
  assert.equal(evaluateMove(state, yellow).wallPoints, 1);

  assert.deepEqual(chooseMove(state, makeRng(7)), blue);
  assert.deepEqual(chooseMove(state, makeRng(7)), blue);
  assert.deepEqual(chooseMove(state, makeRng(1)), yellow);
  assert.deepEqual(chooseMove(state, makeRng(1)), yellow);
});

test('chooseMove always returns a move listed by sources and legalTargets', () => {
  let state = createGame(3);
  const rng = makeRng(17);
  let moves = 0;
  while (!state.gameOver) {
    if (state.phase === 'roundEnd') {
      state = scoreRound(state);
      continue;
    }
    const before = JSON.parse(JSON.stringify(state));
    const move = chooseMove(state, rng);
    assert.deepEqual(state, before);
    const listedSources = sources(state);
    const source = findSource(listedSources, move);
    assert.notEqual(source, undefined);
    const targets = legalTargets(state, source, move.colour);
    const listed = targets.some(
      (target) =>
        target.kind === move.target.kind &&
        (target.kind === 'floor' || target.line === move.target.line),
    );
    assert.equal(listed, true);
    const next = applyMove(state, move);
    assert.equal(next.phase === 'draft' || next.phase === 'roundEnd', true);
    state = next;
    moves += 1;
    assert.equal(moves < 400, true);
  }
  assert.equal(moves, 54);
  assert.equal(state.gameOver, true);
});

test('seeded AI vs AI game reaches gameOver with all moves legal and score floor 0', () => {
  let state = createGame(11);
  const rng = makeRng(99);
  let moves = 0;
  let minScore = Infinity;
  while (!state.gameOver) {
    if (state.phase === 'roundEnd') {
      state = scoreRound(state);
      continue;
    }
    state = aiTurn(state, rng);
    moves += 1;
    for (const player of state.players) {
      assert.equal(player.score >= 0, true);
      minScore = Math.min(minScore, player.score);
    }
    assert.equal(moves < 400, true);
  }
  assert.equal(state.gameOver, true);
  assert.equal(state.phase, 'over');
  assert.equal(moves, 50);
  assert.equal(state.round, 5);
  assert.equal(minScore, 0);
  assert.deepEqual(
    state.players.map((player) => player.score),
    [44, 44],
  );
  assert.deepEqual(state.winner, { kind: 'player', index: 0 });
  assert.deepEqual(state.lastRound, [
    { wallPoints: 22, floorPenalty: 1 },
    { wallPoints: 16, floorPenalty: 2 },
  ]);
});
