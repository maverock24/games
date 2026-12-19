import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createGame, newBag } from './rules.js';
import { makeRng, shuffle } from './rng.js';
import {
  COLOURS,
  GLYPHS,
  WALL,
  FLOOR_PENALTIES,
  FLOOR_CAP,
  BONUS_ROW,
  BONUS_COL,
  BONUS_COLOUR,
  SETUP,
} from './tiles.js';

/**
 * @param {any[]} tiles
 * @returns {Record<string, number>}
 */
function tileCounts(tiles) {
  /** @type {Record<string, number>} */
  const counts = {};
  for (const colour of COLOURS) {
    counts[colour] = 0;
  }
  for (const tile of tiles) {
    counts[tile] += 1;
  }
  return counts;
}

test('initial state has 5 factories of 4 tiles, bag 80, two players at 0', () => {
  const state = createGame(1);
  assert.equal(state.factories.length, 5);
  for (const factory of state.factories) {
    assert.equal(factory.length, 4);
  }
  assert.equal(state.bag.length, 80);
  assert.equal(state.centre.length, 0);
  assert.equal(state.tokenInCentre, true);
  assert.equal(state.players.length, 2);
  for (const player of state.players) {
    assert.equal(player.score, 0);
    assert.equal(player.patternLines.length, 5);
    assert.deepEqual(
      player.patternLines.map((line) => line.size),
      [1, 2, 3, 4, 5],
    );
    assert.equal(player.floor.length, 7);
    assert.equal(player.wall.length, 5);
    for (const row of player.wall) {
      assert.deepEqual(row, [null, null, null, null, null]);
    }
  }
  assert.equal(state.active, 0);
  assert.equal(state.starter, 0);
  assert.equal(state.tokenHolder, null);
  assert.equal(state.round, 1);
  assert.equal(state.phase, 'draft');
  assert.equal(state.gameOver, false);
  assert.equal(state.winner, null);
  assert.equal(state.lastRound, null);
  assert.equal(state.lid.length, 0);
  assert.deepEqual(SETUP, {
    factories: 5,
    tilesPerFactory: 4,
    bagSize: 100,
    perColour: 20,
  });
});

test('newBag holds 100 tiles, 20 of each of the 5 colours', () => {
  const bag = newBag();
  assert.equal(bag.length, 100);
  assert.deepEqual(COLOURS, ['blue', 'yellow', 'red', 'black', 'white']);
  assert.equal(COLOURS.length, 5);
  assert.deepEqual(tileCounts(bag), {
    blue: 20,
    yellow: 20,
    red: 20,
    black: 20,
    white: 20,
  });
  assert.deepEqual(GLYPHS, {
    blue: '●',
    yellow: '▲',
    red: '◆',
    black: '■',
    white: '○',
  });
});

test('wall Latin square is the pinned 5x5 grid with each colour once per row and column', () => {
  assert.deepEqual(WALL, [
    ['blue', 'yellow', 'red', 'black', 'white'],
    ['white', 'blue', 'yellow', 'red', 'black'],
    ['black', 'white', 'blue', 'yellow', 'red'],
    ['red', 'black', 'white', 'blue', 'yellow'],
    ['yellow', 'red', 'black', 'white', 'blue'],
  ]);
  assert.equal(WALL.length, 5);
  for (const row of WALL) {
    assert.equal(row.length, 5);
    assert.deepEqual([...row].sort(), [
      'black',
      'blue',
      'red',
      'white',
      'yellow',
    ]);
  }
  for (let c = 0; c < 5; c += 1) {
    const column = WALL.map((row) => row[c]);
    assert.deepEqual([...column].sort(), [
      'black',
      'blue',
      'red',
      'white',
      'yellow',
    ]);
  }
});

test('floor penalties are 1/1/2/2/2/3/3 capped at 14', () => {
  assert.deepEqual(FLOOR_PENALTIES, [1, 1, 2, 2, 2, 3, 3]);
  assert.equal(FLOOR_PENALTIES.length, 7);
  assert.equal(
    FLOOR_PENALTIES.reduce((sum, n) => sum + n, 0),
    14,
  );
  assert.equal(FLOOR_CAP, 14);
});

test('end bonuses are 2 per row, 7 per column, 10 per colour', () => {
  assert.equal(BONUS_ROW, 2);
  assert.equal(BONUS_COL, 7);
  assert.equal(BONUS_COLOUR, 10);
  assert.equal(5 * BONUS_ROW + 5 * BONUS_COL + 5 * BONUS_COLOUR, 95);
});

test('createGame(seed) deals the same factories for the same seed and conserves 100 tiles', () => {
  const a = createGame(7);
  const b = createGame(7);
  assert.equal(a.factories.length, 5);
  for (let f = 0; f < 5; f += 1) {
    assert.equal(a.factories[f].length, 4);
    assert.deepEqual(a.factories[f], b.factories[f]);
  }
  assert.deepEqual(a.bag, b.bag);

  const c = createGame(8);
  assert.notDeepEqual(a.factories, c.factories);

  const all = [...a.bag, ...a.factories.flat(), ...a.centre];
  assert.equal(all.length, 100);
  assert.deepEqual(tileCounts(all), {
    blue: 20,
    yellow: 20,
    red: 20,
    black: 20,
    white: 20,
  });
  assert.equal(a.bag.length, 80);
  assert.equal(a.factories.flat().length, 20);
});

test('pure modules contain no document, window, Math.random or Date', () => {
  assert.equal(typeof makeRng(1), 'function');
  assert.equal(makeRng(1)() >= 0 && makeRng(1)() < 1, true);
  const list = [1, 2, 3, 4, 5];
  const shuffled = shuffle(list, makeRng(3));
  assert.deepEqual([...shuffled].sort(), [1, 2, 3, 4, 5]);
  assert.deepEqual(list, [1, 2, 3, 4, 5]);

  const here = fileURLToPath(new URL('.', import.meta.url));
  const files = ['rules.js', 'tiles.js', 'rng.js'];
  if (existsSync(`${here}ai.js`)) {
    files.push('ai.js');
  }
  for (const file of files) {
    const source = readFileSync(`${here}${file}`, 'utf8');
    assert.equal(
      /\bdocument\b/.test(source),
      false,
      `${file} mentions document`,
    );
    assert.equal(/\bwindow\b/.test(source), false, `${file} mentions window`);
    assert.equal(
      /Math\.random/.test(source),
      false,
      `${file} uses Math.random`,
    );
    assert.equal(/\bDate\b/.test(source), false, `${file} mentions Date`);
  }
});
