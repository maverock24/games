import { applyMove, evaluateMove, legalTargets, sources } from './rules.js';

function scoreOf(evaluation) {
  return evaluation.wallPoints - evaluation.floorPenalty - evaluation.wastedTiles;
}

export function chooseMove(state, rng) {
  let best = null;
  const tied = [];
  for (const source of sources(state)) {
    const colour = source.colour;
    for (const target of legalTargets(state, source, colour)) {
      const move = {
        source:
          source.kind === 'factory'
            ? { kind: 'factory', index: source.index }
            : { kind: 'centre' },
        colour,
        target,
      };
      const score = scoreOf(evaluateMove(state, move));
      if (best === null || score > best) {
        best = score;
        tied.length = 0;
        tied.push(move);
      } else if (score === best) {
        tied.push(move);
      }
    }
  }
  if (tied.length === 0) {
    throw new Error('no legal moves');
  }
  const index = Math.floor(rng() * tied.length);
  return tied[index];
}

export function aiTurn(state, rng) {
  return applyMove(state, chooseMove(state, rng));
}
