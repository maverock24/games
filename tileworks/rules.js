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
