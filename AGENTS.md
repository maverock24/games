# games

Guardrail facts for agents working in this repo (`maverock24/games`).

## Gate

- **Before committing:** run `npm run check` from the repo root. It runs
  `npm run typecheck` (`tsc --noEmit`), `npm run lint` (`eslint .`),
  `npm run format:check` (`prettier --check .`) and `npm run test:ci`, in that
  order, and stops at the first failure. Measured on 2026-12-19: 2.93 s wall
  total, 50 tests, 50 pass, 0 fail (typecheck 0.34 s, lint 0.75 s, format:check
  1.13 s, test:ci 0.60 s). Paste the counts your own run prints when they
  differ, because a gate line without a count is a claim nobody can check.
- **The test scope is `tileworks`:** `npm run test:ci` is
  `node --test "tileworks/**/*.test.mjs"`, run from the repo root. Never run
  bare `node --test`: it would also pick up tests under `.scratch/`.
- **Markdown is inside the format check:** Prettier checks `AGENTS.md`,
  `README.md` and every `.md` file the ignore list does not exclude. Run
  `npx prettier --write <file>` before committing a doc change.

## Browser check

- **Before any Playwright run:** install the browser once on this machine with
  `npx playwright install chromium` (chromium rev 1260 is cached under
  `~/.cache/ms-playwright`). `playwright.config.ts` sets
  `reuseExistingServer: false`, so a spec starts its own server on
  127.0.0.1:4173 and refuses a busy port.
- **The tileworks spec:** `npx playwright test e2e/tileworks.spec.ts --project=chromium --workers=1`
  plays a seeded game to game over and `1 passed` is the expected line.
- **No Python needed for the spec:** Playwright starts `node scripts/serve.mjs`
  itself. The server binds 127.0.0.1:4173, serves the repo root with
  `Cache-Control: no-store`, and answers 404 on read failure.

## Machine facts

- Node `v24.23.0`, npm `11.21.3`.
- ES modules are blocked on `file://` (CORS policy, origin `null`). Serve the
  folder over http instead: `node scripts/serve.mjs` from the repo root, then
  open `http://127.0.0.1:4173/`. `python3 -m http.server 8000` also works for a
  plain look at a page.
- Playwright is a repo devDependency (`npx playwright`), not a global
  install.

## Paths on GitHub Pages

Default branch is `master`. The GitHub Pages site root for this repo is
`/games/`, not `/`. Every link, stylesheet and script path must be relative
(`tileworks/`, `./style.css`, `../index.html`); no path may start with `/`.

## Commits

- Commit explicit paths only (`git add AGENTS.md README.md ...`). Never stage
  `.scratch/` or `.scratch/ACTIVE`; `.scratch/` is gitignored.
- **The pre-commit hook lives at `.githooks/pre-commit`** and is active here
  (`git config core.hooksPath .githooks`). It refuses a commit with new
  untracked source files, then runs `npm run check` when a source path is
  staged; a docs-only commit skips the gate. The output is in
  `/tmp/games-pre-commit.log`.
- **Bypass only for a genuine exception:** `SKIP_GATE=1 git commit ...` or
  `git commit --no-verify`. Say in the commit body why.
