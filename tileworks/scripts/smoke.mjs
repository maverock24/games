import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const GAMES_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);
const MAX_MOVES = 400;
const SEED = 7;
const WAIT_TIMEOUT_MS = 60000;

const MIME = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
]);

function startServer() {
  const server = http.createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(
        new URL(req.url, 'http://127.0.0.1').pathname,
      );
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('bad request');
      return;
    }
    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    const relative = pathname.replace(/^\/+/, '');
    let filePath = path.resolve(GAMES_ROOT, relative);
    if (
      filePath !== GAMES_ROOT &&
      !filePath.startsWith(GAMES_ROOT + path.sep)
    ) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('forbidden');
      return;
    }
    if (relative === '' || pathname.endsWith('/')) {
      filePath = path.join(filePath, 'index.html');
    }
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('not found');
        return;
      }
      const type =
        MIME.get(path.extname(filePath)) || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function waitForTurnOrGameOver(page) {
  await page.waitForFunction(
    () => {
      const app = document.getElementById('app');
      if (app && app.dataset.over === 'true') {
        return true;
      }
      const status = document.getElementById('status');
      if (status && status.textContent.trim().startsWith('Game over')) {
        return true;
      }
      return document.querySelector('[data-source]:not([disabled])') !== null;
    },
    null,
    { timeout: WAIT_TIMEOUT_MS },
  );
}

async function main() {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (err) {
    console.error('smoke: Playwright is not available.');
    console.error(
      'smoke: run with NODE_PATH=/home/maverock24/gitrepos/Quizzy/node_modules',
    );
    console.error(`smoke: ${err.message}`);
    return 2;
  }

  const server = await startServer();
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  let browser = null;
  const consoleErrors = [];

  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(message.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(`pageerror: ${err.message}`);
    });

    await page.goto(`${base}/tileworks/?seed=${SEED}`, {
      waitUntil: 'load',
    });
    await waitForTurnOrGameOver(page);

    let moves = 0;
    for (;;) {
      const over = await page.evaluate(() => {
        const app = document.getElementById('app');
        const status = document.getElementById('status');
        return Boolean(
          (app && app.dataset.over === 'true') ||
            (status && status.textContent.trim().startsWith('Game over')),
        );
      });
      if (over) {
        break;
      }
      if (moves >= MAX_MOVES) {
        console.error(`smoke: no final score after ${MAX_MOVES} human moves`);
        return 1;
      }
      await page.locator('[data-source]:not([disabled])').first().click();
      await page
        .locator('[data-target]:not([disabled])')
        .first()
        .click({ timeout: WAIT_TIMEOUT_MS });
      moves += 1;
      await waitForTurnOrGameOver(page);
    }

    const dataOver = await page.getAttribute('#app', 'data-over');
    const status = ((await page.textContent('#status')) || '').trim();
    const problems = [];
    if (dataOver !== 'true') {
      problems.push(`#app data-over is ${JSON.stringify(dataOver)}`);
    }
    if (!/Game over/.test(status)) {
      problems.push('status does not say Game over');
    }
    const scores = status.match(
      /Player 1 score (\d+), player 2 score (\d+)\./,
    );
    if (!scores) {
      problems.push('status does not show both scores as numbers');
    } else if (!Number.isFinite(Number(scores[1])) || !Number.isFinite(Number(scores[2]))) {
      problems.push('parsed scores are not numbers');
    }
    if (consoleErrors.length > 0) {
      problems.push(`console errors: ${consoleErrors.join(' | ')}`);
    }
    if (problems.length > 0) {
      for (const problem of problems) {
        console.error(`smoke: ${problem}`);
      }
      console.error(`smoke: final status: ${status}`);
      return 1;
    }

    console.log(`smoke: played ${moves} human moves through real clicks`);
    console.log(`smoke: final status: ${status}`);
    return 0;
  } finally {
    if (browser !== null) {
      await browser.close().catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    console.error(`smoke: ${err && err.stack ? err.stack : err}`);
    process.exitCode = 1;
  },
);
