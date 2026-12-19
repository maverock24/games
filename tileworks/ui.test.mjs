import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createGame } from './rules.js';
import { COLOURS, GLYPHS } from './tiles.js';
import { render, statusText, viewModel } from './ui.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const WORD = ['A', 'z', 'u', 'l'].join('');
const LOCAL = ['local', 'Storage'].join('');
const SESSION = ['session', 'Storage'].join('');
const BISCUIT = ['coo', 'kie'].join('');

/**
 * @param {string} name
 * @returns {string}
 */
function read(name) {
  return readFileSync(`${HERE}${name}`, 'utf8');
}

/**
 * @param {string} dir
 * @returns {string[]}
 */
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

  /** @type {any} */
  const line0 = vm.targets.find((t) => t.kind === 'pattern' && t.line === 0);
  /** @type {any} */
  const line1 = vm.targets.find((t) => t.kind === 'pattern' && t.line === 1);
  /** @type {any} */
  const line2 = vm.targets.find((t) => t.kind === 'pattern' && t.line === 2);
  /** @type {any} */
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
      source.kind === 'factory'
        ? `factory ${/** @type {number} */ (source.index) + 1}`
        : 'centre';
    assert.equal(
      source.ariaLabel,
      `${source.colour} ${GLYPHS[source.colour]} at ${position}, ${source.count} ${source.count === 1 ? 'tile' : 'tiles'}`,
    );
    seen.add(source.colour);
  }
  assert.deepEqual([...seen].sort(), [
    'black',
    'blue',
    'red',
    'white',
    'yellow',
  ]);

  const positions = [];
  for (const target of vm.targets) {
    const position =
      target.kind === 'floor'
        ? 'floor'
        : `line ${/** @type {number} */ (target.line) + 1}`;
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

/**
 * @returns {{ doc: any, root: any }}
 */
function makeFakeDocument() {
  /** @type {any} */
  const doc = {};
  /**
   * @param {any} tag
   * @returns {any}
   */
  function makeElement(tag) {
    /** @type {any} */
    const el = {
      tagName: tag.toUpperCase(),
      ownerDocument: doc,
      children: [],
      dataset: {},
      attributes: new Map(),
      listeners: new Map(),
      className: '',
      type: '',
      disabled: false,
      parentNode: null,
      _text: '',
      /**
       * @param {string} name
       * @param {any} value
       */
      setAttribute(name, value) {
        this.attributes.set(name, String(value));
        if (name.startsWith('data-')) {
          const prop = name
            .slice(5)
            .replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
          this.dataset[prop] = String(value);
        }
      },
      /**
       * @param {string} name
       * @returns {any}
       */
      getAttribute(name) {
        return this.attributes.has(name) ? this.attributes.get(name) : null;
      },
      /**
       * @param {any} child
       * @returns {any}
       */
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      /**
       * @param {string} type
       * @param {any} fn
       */
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) {
          this.listeners.set(type, []);
        }
        this.listeners.get(type).push(fn);
      },
      focus() {
        doc.activeElement = this;
      },
      /**
       * @param {any} node
       * @returns {boolean}
       */
      contains(node) {
        let current = node;
        while (current) {
          if (current === this) {
            return true;
          }
          current = current.parentNode;
        }
        return false;
      },
      /**
       * @param {string} selector
       * @returns {any}
       */
      querySelector(selector) {
        if (!selector.startsWith('#')) {
          return null;
        }
        const id = selector.slice(1);
        /**
         * @param {any} node
         * @returns {any}
         */
        const walk = (node) => {
          for (const child of node.children) {
            if (child.attributes.get('id') === id) {
              return child;
            }
            const found = walk(child);
            if (found) {
              return found;
            }
          }
          return null;
        };
        return walk(this);
      },
    };
    Object.defineProperty(el, 'textContent', {
      get() {
        return el._text;
      },
      set(value) {
        el._text = String(value);
        if (value === '') {
          el.children = [];
        }
      },
    });
    return el;
  }
  doc.createElement = makeElement;
  doc.body = makeElement('body');
  doc.documentElement = makeElement('html');
  doc.activeElement = doc.body;
  const root = makeElement('main');
  for (const id of ['status', 'factories', 'centre', 'boards']) {
    const section = makeElement('section');
    section.setAttribute('id', id);
    root.appendChild(section);
  }
  doc.body.appendChild(root);
  return { doc, root };
}

/**
 * @param {any} root
 * @param {string} attribute
 * @returns {any}
 */
function findControl(root, attribute) {
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.shift();
    if (node.dataset && node.dataset[attribute]) {
      return node;
    }
    stack.push(...(node.children || []));
  }
  return null;
}

/**
 * @param {string} key
 * @returns {any}
 */
function sourceSelection(key) {
  const parts = key.split(':');
  if (parts[0] === 'centre') {
    return { source: { kind: 'centre' }, colour: parts[1] };
  }
  return {
    source: { kind: 'factory', index: Number(parts[1]) },
    colour: parts[2],
  };
}

test('render keeps keyboard focus on the equivalent control across a repaint', () => {
  const { doc, root } = makeFakeDocument();
  const state = createGame(1);
  const idle = viewModel(state, null);
  render(root, idle, {});
  const firstSource = findControl(root, 'source');
  assert.notEqual(firstSource, null);
  assert.equal(firstSource.disabled, false);

  doc.activeElement = firstSource;
  const selected = viewModel(
    state,
    sourceSelection(firstSource.dataset.source),
  );
  render(root, selected, {});
  assert.notEqual(doc.activeElement, doc.body);
  assert.equal(doc.activeElement.dataset.source, firstSource.dataset.source);
  assert.equal(doc.activeElement.getAttribute('aria-pressed'), 'true');

  const targetButton = findControl(root, 'target');
  assert.notEqual(targetButton, null);
  assert.equal(targetButton.disabled, false);
  doc.activeElement = targetButton;
  render(root, idle, {});
  assert.notEqual(doc.activeElement, doc.body);
  assert.equal(doc.activeElement.disabled, false);
  assert.equal(
    doc.activeElement.dataset.source,
    findControl(root, 'source').dataset.source,
  );
});

test('labelled tile spans carry a role and source buttons name their count', () => {
  const { root } = makeFakeDocument();
  const state = createGame(1);
  state.players[0].wall[0][2] = 'white';
  state.players[0].floor.push({ kind: 'token' });
  const vm = viewModel(state, null);
  render(root, vm, {});

  const labelled = [];
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.shift();
    if (node.tagName === 'SPAN' && node.getAttribute('aria-label') !== null) {
      labelled.push(node);
    }
    stack.push(...(node.children || []));
  }
  assert.equal(labelled.length > 0, true);
  for (const span of labelled) {
    assert.equal(span.getAttribute('role'), 'img');
  }
  const wallTile = labelled.find(
    (span) => span.parentNode.className === 'wall',
  );
  assert.notEqual(wallTile, undefined);
  assert.equal(
    wallTile.getAttribute('aria-label'),
    `white ${GLYPHS.white} at wall row 1 column 3`,
  );
  const token = labelled.find((span) => span.textContent === '\u2605');
  assert.notEqual(token, undefined);
  assert.equal(token.getAttribute('aria-label'), 'start token');

  const button = findControl(root, 'source');
  /** @type {any} */
  const source = vm.sources.find((s) => s.key === button.dataset.source);
  assert.notEqual(source, undefined);
  assert.equal(button.getAttribute('aria-label'), source.ariaLabel);
  assert.equal(source.ariaLabel.includes(`${source.count} `), true);
});

test('white and black tiles have distinct glyphs and distinct hex fills in style.css', () => {
  assert.equal(GLYPHS.white, '○');
  assert.equal(GLYPHS.black, '■');
  assert.notEqual(GLYPHS.white, GLYPHS.black);

  const css = read('style.css');
  /** @type {Record<string, string>} */
  const fills = {};
  for (const colour of COLOURS) {
    /** @type {any} */
    const block = css.match(new RegExp(`\\.tile-${colour}\\s*\\{([^}]*)\\}`));
    assert.notEqual(block, null, `missing .tile-${colour} block`);
    /** @type {any} */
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
  assert.equal(
    html.includes('<a href="../index.html">Back to games</a>'),
    true,
  );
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
  /** @type {any} */
  const media = css.match(
    /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{([\s\S]*?)\}/,
  );
  assert.notEqual(media, null);
  assert.equal(/transition\s*:\s*none/.test(media[1]), true);
});
