import {
  BONUS_COL,
  BONUS_COLOUR,
  BONUS_ROW,
  COLOURS,
  FLOOR_PENALTIES,
  SETUP,
  WALL,
} from './tiles.js';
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

function horizontalRun(wall, row, col) {
  let count = 1;
  for (let c = col - 1; c >= 0 && wall[row][c] !== null; c -= 1) {
    count += 1;
  }
  for (let c = col + 1; c < 5 && wall[row][c] !== null; c += 1) {
    count += 1;
  }
  return count;
}

function verticalRun(wall, row, col) {
  let count = 1;
  for (let r = row - 1; r >= 0 && wall[r][col] !== null; r -= 1) {
    count += 1;
  }
  for (let r = row + 1; r < 5 && wall[r][col] !== null; r += 1) {
    count += 1;
  }
  return count;
}

function scorePlacement(wall, row, col) {
  const linkedH =
    (col > 0 && wall[row][col - 1] !== null) ||
    (col < 4 && wall[row][col + 1] !== null);
  const linkedV =
    (row > 0 && wall[row - 1][col] !== null) ||
    (row < 4 && wall[row + 1][col] !== null);
  if (!linkedH && !linkedV) {
    return 1;
  }
  let points = 0;
  if (linkedH) {
    points += horizontalRun(wall, row, col);
  }
  if (linkedV) {
    points += verticalRun(wall, row, col);
  }
  return points;
}

function tilePlayer(player, lid) {
  let points = 0;
  for (let row = 0; row < 5; row += 1) {
    const line = player.patternLines[row];
    if (line.tiles.length !== line.size) {
      continue;
    }
    const colour = line.tiles[line.tiles.length - 1];
    const col = WALL[row].indexOf(colour);
    player.wall[row][col] = colour;
    points += scorePlacement(player.wall, row, col);
    for (let i = 0; i < line.tiles.length - 1; i += 1) {
      lid.push(line.tiles[i]);
    }
    line.tiles = [];
  }
  return points;
}

function floorPenaltyOf(floor) {
  let penalty = 0;
  for (let i = 0; i < floor.length; i += 1) {
    if (floor[i] !== null) {
      penalty += FLOOR_PENALTIES[i];
    }
  }
  return penalty;
}

function clearFloor(player, lid) {
  for (let i = 0; i < player.floor.length; i += 1) {
    const slot = player.floor[i];
    if (slot !== null && slot.kind === 'tile') {
      lid.push(slot.colour);
    }
    player.floor[i] = null;
  }
}

function hasCompleteRow(player) {
  return player.wall.some((row) => row.every((cell) => cell !== null));
}

function refill(next) {
  for (let f = 0; f < next.factories.length; f += 1) {
    next.factories[f] = [];
    while (next.factories[f].length < SETUP.tilesPerFactory) {
      if (next.bag.length === 0) {
        if (next.lid.length === 0) {
          break;
        }
        next.bag.push(...next.lid);
        next.lid = [];
      }
      next.factories[f].push(next.bag.shift());
    }
  }
  next.centre = [];
  next.active = next.tokenHolder === null ? next.starter : next.tokenHolder;
  next.starter = next.active;
  next.round += 1;
  next.tokenInCentre = true;
  next.phase = 'draft';
}

export function scoreRound(state) {
  const next = cloneState(state);
  const wallPoints = [];
  const floorPenalties = [];
  for (let p = 0; p < next.players.length; p += 1) {
    const player = next.players[p];
    const points = tilePlayer(player, next.lid);
    wallPoints.push(points);
    player.score += points;
  }
  for (let p = 0; p < next.players.length; p += 1) {
    const player = next.players[p];
    const penalty = floorPenaltyOf(player.floor);
    floorPenalties.push(penalty);
    player.score = Math.max(0, player.score - penalty);
    clearFloor(player, next.lid);
  }
  next.lastRound = next.players.map((_, p) => ({
    wallPoints: wallPoints[p],
    floorPenalty: floorPenalties[p],
  }));
  if (next.players.some(hasCompleteRow)) {
    const bonuses = endBonuses(next);
    for (let p = 0; p < next.players.length; p += 1) {
      next.players[p].score += bonuses[p];
    }
    next.gameOver = true;
    next.phase = 'over';
    next.winner = winner(next);
    return next;
  }
  refill(next);
  return next;
}

function countPicked(state, source, colour) {
  if (source.kind === 'factory') {
    return state.factories[source.index].filter((tile) => tile === colour).length;
  }
  return state.centre.filter((tile) => tile === colour).length;
}

function placedInPattern(state, move, picked) {
  if (move.target.kind !== 'pattern') {
    return 0;
  }
  const line = state.players[state.active].patternLines[move.target.line];
  const room = line.size - line.tiles.length;
  return Math.min(room, picked);
}

export function evaluateMove(state, move) {
  const mover = state.active;
  const next = applyMove(state, move);
  const picked = countPicked(state, move.source, move.colour);
  const placed = placedInPattern(state, move, picked);
  const player = next.players[mover];
  const wallPoints = tilePlayer(player, next.lid);
  const floorPenalty = floorPenaltyOf(player.floor);
  return { wallPoints, floorPenalty, wastedTiles: picked - placed };
}

export function endBonuses(state) {
  return state.players.map((player) => {
    let bonus = 0;
    for (let row = 0; row < 5; row += 1) {
      if (player.wall[row].every((cell) => cell !== null)) {
        bonus += BONUS_ROW;
      }
    }
    for (let col = 0; col < 5; col += 1) {
      let complete = true;
      for (let row = 0; row < 5; row += 1) {
        if (player.wall[row][col] === null) {
          complete = false;
        }
      }
      if (complete) {
        bonus += BONUS_COL;
      }
    }
    for (const colour of COLOURS) {
      let count = 0;
      for (let row = 0; row < 5; row += 1) {
        for (let col = 0; col < 5; col += 1) {
          if (player.wall[row][col] === colour) {
            count += 1;
          }
        }
      }
      if (count === 5) {
        bonus += BONUS_COLOUR;
      }
    }
    return bonus;
  });
}

function completeRowCount(player) {
  return player.wall.filter((row) => row.every((cell) => cell !== null))
    .length;
}

export function winner(state) {
  const [first, second] = state.players;
  if (first.score !== second.score) {
    return { kind: 'player', index: first.score > second.score ? 0 : 1 };
  }
  const firstRows = completeRowCount(first);
  const secondRows = completeRowCount(second);
  if (firstRows !== secondRows) {
    return { kind: 'player', index: firstRows > secondRows ? 0 : 1 };
  }
  return { kind: 'draw' };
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
