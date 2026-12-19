import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // A retried flake is a hidden failure: fail the run rather than report green.
  failOnFlakyTests: !!process.env.CI,
  // Bounded on purpose: an unbounded browser job once broke on a runner image change with no commit
  // involved, and a job that can hang is a job nobody trusts.
  globalTimeout: 20 * 60 * 1000,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'html' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'node scripts/serve.mjs',
    url: 'http://127.0.0.1:4173',
    // Never reuse a server. A developer's own server may be serving another
    // checkout, and a spec that passes against it says nothing about this tree.
    // Stop your own server first; `ss -ltnp | grep 4173` names it.
    reuseExistingServer: false,
    stdout: 'ignore',
    stderr: 'pipe',
    timeout: 120 * 1000,
  },
});
