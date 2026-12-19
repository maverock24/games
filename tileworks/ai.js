import { applyMove, evaluateMove, legalTargets, sources } from './rules.js';

/**
 * @param {import('./rules.js').Evaluation} evaluation
 * @returns {number}
 */
function scoreOf(evaluation) {
  return (
    evaluation.wallPoints - evaluation.floorPenalty - evaluation.wastedTiles
  );
}

/**
 * @param {import('./rules.js').State} state
 * @param {() => number} rng
 * @returns {import('./rules.js').Move}
 */
export function chooseMove(state, rng) {
  let best = null;
  /** @type {import('./rules.js').Move[]} */
  const tied = [];
  for (const source of sources(state)) {
    const colour = source.colour;
    for (const target of legalTargets(state, source, colour)) {
      /** @type {import('./rules.js').Move} */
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

/**
 * @param {import('./rules.js').State} state
 * @param {() => number} rng
 * @returns {import('./rules.js').State}
 */
export function aiTurn(state, rng) {
  return applyMove(state, chooseMove(state, rng));
}
