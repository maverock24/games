import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createGame } from './rules.js';
import { COLOURS, GLYPHS } from './tiles.js';
import { statusText, viewModel } from './ui.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const WORD = ['A', 'z', 'u', 'l'].join('');
const LOCAL = ['local', 'Storage'].join('');
const SESSION = ['session', 'Storage'].join('');
const BISCUIT = ['coo', 'kie'].join('');

function read(name) {
  return readFileSync(`${HERE}${name}`, 'utf8');
}

function allFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}${entry.name}`;
    if (entry.isDirectory()) {
      out.push(...allFiles(`${full}/`));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

test('viewModel disables illegal pattern targets for the selected colour and keeps floor enabled', () => {
  const state = createGame(1);
  const player = state.players[0];
  player.patternLines[0].tiles = ['blue'];
  player.patternLines[1].tiles = ['red'];

  const vm = viewModel(state, {
    source: { kind: 'factory', index: 0 },
    colour: 'blue',
  });
  assert.equal(vm.sources.length, 16);
  assert.equal(vm.targets.length, 6);

  const line0 = vm.targets.find((t) => t.kind === 'pattern' && t.line === 0);
  const line1 = vm.targets.find((t) => t.kind === 'pattern' && t.line === 1);
  const line2 = vm.targets.find((t) => t.kind === 'pattern' && t.line === 2);
  const floor = vm.targets.find((t) => t.kind === 'floor');
  assert.equal(line0.disabled, true);
  assert.equal(line1.disabled, true);
  assert.equal(line2.disabled, false);
  assert.equal(floor.disabled, false);

  const idle = viewModel(state, null);
  for (const target of idle.targets) {
    assert.equal(target.disabled, true);
  }

  const opening = vm.status;
  assert.equal(opening.includes('Round 1'), true);
  assert.equal(/turn/i.test(opening), true);

  state.lastRound = [
    { wallPoints: 5, floorPenalty: 4 },
    { wallPoints: 3, floorPenalty: 2 },
  ];
  const withRound = statusText(state);
  assert.equal(withRound.includes('wall points 5'), true);
  assert.equal(withRound.includes('floor penalty 4'), true);
  assert.equal(withRound.includes('wall points 3'), true);
  assert.equal(withRound.includes('floor penalty 2'), true);

  state.gameOver = true;
  state.phase = 'over';
  state.players[0].score = 42;
  state.players[1].score = 17;
  state.winner = { kind: 'player', index: 0 };
  const finished = statusText(state);
  assert.equal(finished.startsWith('Game over'), true);
  assert.equal(finished.includes('42'), true);
  assert.equal(finished.includes('17'), true);
});

test('five colours have five distinct glyphs and aria labels name colour and position', () => {
  const glyphs = COLOURS.map((colour) => GLYPHS[colour]);
  assert.equal(new Set(glyphs).size, 5);
  for (const glyph of glyphs) {
    assert.equal(typeof glyph, 'string');
    assert.equal(glyph.length > 0, true);
  }

  const state = createGame(1);
  const vm = viewModel(state, {
    source: { kind: 'factory', index: 4 },
    colour: 'red',
  });

  const seen = new Set();
  for (const source of vm.sources) {
    const position =
      source.kind === 'factory' ? `factory ${source.index + 1}` : 'centre';
    assert.equal(
      source.ariaLabel,
      `${source.colour} ${GLYPHS[source.colour]} at ${position}`,
    );
    seen.add(source.colour);
  }
  assert.deepEqual(
    [...seen].sort(),
    ['black', 'blue', 'red', 'white', 'yellow'],
  );

  const positions = [];
  for (const target of vm.targets) {
    const position = target.kind === 'floor' ? 'floor' : `line ${target.line + 1}`;
    assert.equal(target.ariaLabel, `red ${GLYPHS.red} at ${position}`);
    positions.push(position);
  }
  assert.deepEqual(positions, [
    'line 1',
    'line 2',
    'line 3',
    'line 4',
    'line 5',
    'floor',
  ]);
});

test('white and black tiles have distinct glyphs and distinct hex fills in style.css', () => {
  assert.equal(GLYPHS.white, '○');
  assert.equal(GLYPHS.black, '■');
  assert.notEqual(GLYPHS.white, GLYPHS.black);

  const css = read('style.css');
  const fills = {};
  for (const colour of COLOURS) {
    const block = css.match(new RegExp(`\\.tile-${colour}\\s*\\{([^}]*)\\}`));
    assert.notEqual(block, null, `missing .tile-${colour} block`);
    const hex = block[1].match(/#[0-9a-fA-F]{3,8}/);
    assert.notEqual(hex, null, `missing hex fill for ${colour}`);
    fills[colour] = hex[0].toLowerCase();
  }
  assert.notEqual(fills.white, fills.black);
  assert.equal(new Set(Object.values(fills)).size, 5);
});

test('index.html uses only relative links, has New game, aria-live status and Back to games link', () => {
  const html = read('index.html');
  const links = [...html.matchAll(/(?:href|src)\s*=\s*"([^"]+)"/g)].map(
    (match) => match[1],
  );
  assert.equal(links.length > 0, true);
  for (const link of links) {
    assert.equal(link.startsWith('/'), false, `root-absolute path ${link}`);
    assert.equal(/^[a-z]+:\/\//i.test(link), false, `absolute url ${link}`);
    assert.equal(
      link.startsWith('./') || link.startsWith('../'),
      true,
      `non-relative path ${link}`,
    );
  }
  assert.equal(html.includes('href="./style.css"'), true);
  assert.equal(html.includes('src="./main.js"'), true);
  assert.equal(html.includes('<a href="../index.html">Back to games</a>'), true);
  assert.equal(html.includes('data-action="new-game"'), true);
  assert.equal(html.includes('New game'), true);
  assert.equal((html.match(/aria-live=/g) || []).length, 1);
  assert.equal(html.includes('aria-live="polite"'), true);
  assert.equal(html.includes('id="factories"'), true);
  assert.equal(html.includes('id="centre"'), true);
  assert.equal(html.includes('id="boards"'), true);
});

test(`the word ${WORD} appears once, only in the credit line in index.html, and nowhere in source`, () => {
  const pattern = new RegExp(`\\b${WORD}\\b`, 'gi');
  const creditLine = `based on the tile-drafting game ${WORD} (2017)`;

  const html = read('index.html');
  const occurrences = html.match(pattern) || [];
  assert.equal(occurrences.length, 1);

  const wordTest = new RegExp(`\\b${WORD}\\b`, 'i');
  const paragraphs = [...html.matchAll(/<p[^>]*>([^<]*)<\/p>/g)].map((match) =>
    match[1].trim(),
  );
  const credits = paragraphs.filter((text) => wordTest.test(text));
  assert.equal(credits.length, 1);
  assert.equal(credits[0], creditLine);

  for (const file of allFiles(HERE)) {
    const contents = readFileSync(file, 'utf8');
    const hits = contents.match(new RegExp(`\\b${WORD}\\b`, 'gi')) || [];
    if (file === `${HERE}index.html`) {
      assert.equal(hits.length, 1);
    } else {
      assert.equal(hits.length, 0, `${file} mentions the reserved word`);
    }
  }
});

test(`no ${LOCAL}, ${SESSION} or ${BISCUIT} anywhere in games/tileworks`, () => {
  const banned = new RegExp(`${LOCAL}|${SESSION}|${BISCUIT}`, 'i');
  for (const file of allFiles(HERE)) {
    const contents = readFileSync(file, 'utf8');
    assert.equal(banned.test(contents), false, `${file} uses storage`);
  }
});

test('main.js delays the AI move by 400 ms and style.css drops transitions under prefers-reduced-motion', () => {
  const main = read('main.js');
  assert.equal(/setTimeout\([\s\S]*?,\s*400\s*\)/.test(main), true);

  const css = read('style.css');
  assert.equal(/transition\s*:/.test(css), true);
  const media = css.match(
    /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{([\s\S]*?)\}/,
  );
  assert.notEqual(media, null);
  assert.equal(/transition\s*:\s*none/.test(media[1]), true);
});
