import { test, expect } from '@playwright/test';

const SEED = 7;
const MAX_MOVES = 400;
const WAIT_TIMEOUT_MS = 60000;

test('hub links to tileworks and a seeded game plays to game over', async ({
  page,
}) => {
  let consoleErrors = '';
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors += `console: ${message.text()}\n`;
    }
  });
  page.on('pageerror', (err) => {
    consoleErrors += `pageerror: ${err.message}\n`;
  });

  await page.goto('./');
  await expect(page.locator('a[href="tileworks/"]')).toBeVisible();

  const waitForTurnOrGameOver = async () => {
    await page.waitForFunction(
      () => {
        const app = document.getElementById('app');
        if (app && app.dataset.over === 'true') {
          return true;
        }
        const status = document.getElementById('status');
        if (status && status.textContent?.trim().startsWith('Game over')) {
          return true;
        }
        return document.querySelector('[data-source]:not([disabled])') !== null;
      },
      null,
      { timeout: WAIT_TIMEOUT_MS },
    );
  };

  await page.goto(`./tileworks/?seed=${SEED}`, { waitUntil: 'load' });
  await waitForTurnOrGameOver();

  let moves = 0;
  for (;;) {
    const over = await page.evaluate(() => {
      const app = document.getElementById('app');
      const status = document.getElementById('status');
      return Boolean(
        (app && app.dataset.over === 'true') ||
        (status && status.textContent?.trim().startsWith('Game over')),
      );
    });
    if (over) {
      break;
    }
    if (moves >= MAX_MOVES) {
      throw new Error(`no final score after ${MAX_MOVES} human moves`);
    }
    await page.locator('[data-source]:not([disabled])').first().click();
    await page
      .locator('[data-target]:not([disabled])')
      .first()
      .click({ timeout: WAIT_TIMEOUT_MS });
    moves += 1;
    await waitForTurnOrGameOver();
  }

  await expect(page.locator('#app')).toHaveAttribute('data-over', 'true');
  const status = ((await page.locator('#status').textContent()) || '').trim();
  expect(status).toMatch(/Game over/);
  const scores = status.match(/Player 1 score (\d+), player 2 score (\d+)\./);
  expect(scores, 'status does not show both scores as numbers').not.toBeNull();
  if (scores !== null) {
    expect(
      Number.isFinite(Number(scores[1])),
      'parsed player 1 score is not a number',
    ).toBe(true);
    expect(
      Number.isFinite(Number(scores[2])),
      'parsed player 2 score is not a number',
    ).toBe(true);
  }
  expect(consoleErrors, `console errors: ${consoleErrors}`).toBe('');
});
