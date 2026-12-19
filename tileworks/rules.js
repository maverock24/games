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

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function placeInFloor(next, active, tiles) {
  const player = next.players[active];
  for (const colour of tiles) {
    const slot = player.floor.indexOf(null);
    if (slot === -1) {
      next.lid.push(colour);
    } else {
      player.floor[slot] = { kind: 'tile', colour };
    }
  }
}

function takeToken(next, active) {
  if (!next.tokenInCentre) {
    return;
  }
  const player = next.players[active];
  const slot = player.floor.indexOf(null);
  if (slot !== -1) {
    player.floor[slot] = { kind: 'token' };
  }
  next.tokenHolder = active;
  next.tokenInCentre = false;
}

export function applyMove(state, move) {
  const source = move && move.source;
  const colour = move && move.colour;
  const target = move && move.target;
  if (!source || !colour || !target) {
    throw new Error('invalid move');
  }
  let picked;
  if (source.kind === 'factory') {
    const factory = state.factories[source.index];
    if (!Array.isArray(factory)) {
      throw new Error('no such factory');
    }
    picked = factory.filter((tile) => tile === colour).length;
  } else if (source.kind === 'centre') {
    picked = state.centre.filter((tile) => tile === colour).length;
  } else {
    throw new Error('unknown source kind');
  }
  if (picked === 0) {
    throw new Error('colour not in source');
  }
  const legal = legalTargets(state, source, colour).some((option) => {
    if (option.kind !== target.kind) {
      return false;
    }
    return target.kind === 'floor' || option.line === target.line;
  });
  if (!legal) {
    throw new Error('illegal target');
  }

  const next = cloneState(state);
  const active = next.active;
  if (source.kind === 'factory') {
    const factory = next.factories[source.index];
    next.centre.push(...factory.filter((tile) => tile !== colour));
    next.factories[source.index] = [];
  } else {
    next.centre = next.centre.filter((tile) => tile !== colour);
  }
  const pickedTiles = new Array(picked).fill(colour);

  if (source.kind === 'centre') {
    takeToken(next, active);
  }

  let toFloor = pickedTiles;
  if (target.kind === 'pattern') {
    const line = next.players[active].patternLines[target.line];
    const room = line.size - line.tiles.length;
    const placed = Math.min(room, pickedTiles.length);
    for (let i = 0; i < placed; i += 1) {
      line.tiles.push(colour);
    }
    toFloor = pickedTiles.slice(placed);
  }
  placeInFloor(next, active, toFloor);

  next.active = 1 - active;
  const factoriesEmpty = next.factories.every((factory) => factory.length === 0);
  if (next.centre.length === 0 && factoriesEmpty) {
    next.phase = 'roundEnd';
  }
  return next;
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
