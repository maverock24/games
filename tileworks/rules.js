import { COLOURS, SETUP } from './tiles.js';
import { makeRng, shuffle } from './rng.js';

export function newBag() {
  const bag = [];
  for (const colour of COLOURS) {
    for (let i = 0; i < SETUP.perColour; i += 1) {
      bag.push(colour);
    }
  }
  return bag;
}

export function newPlayer() {
  const patternLines = [];
  for (let size = 1; size <= 5; size += 1) {
    patternLines.push({ size, tiles: [] });
  }
  const wall = [];
  for (let r = 0; r < 5; r += 1) {
    const row = [];
    for (let c = 0; c < 5; c += 1) {
      row.push(null);
    }
    wall.push(row);
  }
  return {
    score: 0,
    patternLines,
    wall,
    floor: [null, null, null, null, null, null, null],
  };
}

function distinctCounts(tiles) {
  const order = [];
  const counts = new Map();
  for (const tile of tiles) {
    if (!counts.has(tile)) {
      order.push(tile);
      counts.set(tile, 0);
    }
    counts.set(tile, counts.get(tile) + 1);
  }
  return order.map((colour) => ({ colour, count: counts.get(colour) }));
}

export function sources(state) {
  const out = [];
  for (let index = 0; index < state.factories.length; index += 1) {
    const factory = state.factories[index];
    for (const { colour, count } of distinctCounts(factory)) {
      out.push({ kind: 'factory', index, colour, count });
    }
  }
  for (const { colour, count } of distinctCounts(state.centre)) {
    out.push({ kind: 'centre', colour, count });
  }
  return out;
}

export function legalTargets(state, source, colour) {
  const player = state.players[state.active];
  const out = [];
  for (let line = 0; line < player.patternLines.length; line += 1) {
    const pattern = player.patternLines[line];
    const tiles = pattern.tiles;
    const sameColour = tiles.every((tile) => tile === colour);
    const wallHasColour = player.wall[line].includes(colour);
    if (sameColour && tiles.length < pattern.size && !wallHasColour) {
      out.push({ kind: 'pattern', line });
    }
  }
  out.push({ kind: 'floor' });
  return out;
}

export function createGame(seed) {
  const rng = makeRng(seed);
  const bag = shuffle(newBag(), rng);
  const factories = [];
  for (let f = 0; f < SETUP.factories; f += 1) {
    factories.push(bag.splice(0, SETUP.tilesPerFactory));
  }
  return {
    bag,
    lid: [],
    factories,
    centre: [],
    tokenInCentre: true,
    players: [newPlayer(), newPlayer()],
    active: 0,
    starter: 0,
    tokenHolder: null,
    round: 1,
    phase: 'draft',
    gameOver: false,
    winner: null,
    lastRound: null,
  };
}
