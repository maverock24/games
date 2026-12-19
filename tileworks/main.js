import { applyMove, createGame, scoreRound, sources as listSources } from './rules.js';
import { makeRng } from './rng.js';
import { aiTurn } from './ai.js';
import { render, viewModel } from './ui.js';

const HUMAN = 0;

function readSeed() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('seed');
  if (raw !== null && /^\d+$/.test(raw)) {
    return Number(raw) >>> 0;
  }
  return Date.now() >>> 0;
}

const root = document.getElementById('app');

if (root) {
  let seed = readSeed();
  let rng = makeRng(seed);
  let state = createGame(seed);
  let selection = null;
  let aiTimer = null;

  function humanTurn() {
    return (
      !state.gameOver && state.phase === 'draft' && state.active === HUMAN
    );
  }

  function paint() {
    render(root, viewModel(state, selection), {
      onSource(source) {
        if (!humanTurn() || source.disabled) {
          return;
        }
        const same =
          selection &&
          selection.colour === source.colour &&
          selection.source.kind === source.kind &&
          (source.kind === 'centre' ||
            selection.source.index === source.index);
        if (same) {
          selection = null;
        } else {
          selection = {
            source:
              source.kind === 'factory'
                ? { kind: 'factory', index: source.index }
                : { kind: 'centre' },
            colour: source.colour,
          };
        }
        paint();
      },
      onTarget(target) {
        if (!humanTurn() || target.disabled || !selection) {
          return;
        }
        const move = {
          source: selection.source,
          colour: selection.colour,
          target:
            target.kind === 'floor'
              ? { kind: 'floor' }
              : { kind: 'pattern', line: target.line },
        };
        state = applyMove(state, move);
        selection = null;
        settle();
      },
    });
  }

  function settle() {
    if (state.phase === 'roundEnd') {
      state = scoreRound(state);
    }
    paint();
    if (!state.gameOver && state.phase === 'draft' && state.active !== HUMAN) {
      scheduleAi();
    }
  }

  function scheduleAi() {
    if (aiTimer !== null) {
      return;
    }
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (
        state.gameOver ||
        state.phase !== 'draft' ||
        state.active === HUMAN ||
        listSources(state).length === 0
      ) {
        paint();
        return;
      }
      state = aiTurn(state, rng);
      selection = null;
      settle();
    }, 400);
  }

  function startNewGame() {
    if (aiTimer !== null) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    seed = readSeed();
    rng = makeRng(seed);
    state = createGame(seed);
    selection = null;
    paint();
    if (!state.gameOver && state.phase === 'draft' && state.active !== HUMAN) {
      scheduleAi();
    }
  }

  const newGameButton = root.querySelector('[data-action="new-game"]');
  if (newGameButton) {
    newGameButton.addEventListener('click', startNewGame);
  }

  paint();
}
