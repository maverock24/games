# AGENTS.md

Guardrail facts for agents working in this repo.

## Gate

Run from the repo root (`/home/maverock24/gitrepos/games`, which is the GitHub
repo `maverock24/games`):

```
cd tileworks && npm test
```

`npm test` runs `node --test`. Test files are `tileworks/*.test.mjs`; run them
with `timeout 120`. The browser smoke check is
`NODE_PATH=/home/maverock24/gitrepos/Quizzy/node_modules timeout 180 node
tileworks/scripts/smoke.mjs` (exit 2 means Playwright was not reachable).

## Machine facts

- Node: `v24.23.0` at `/home/maverock24/.nvm/versions/node/v24.23.0/bin/node`.
- npm: `11.21.3`.
- `node --test` runs ES-module `.mjs` test files with no `package.json` and no bundler. Do not add a `package.json` with `"type": "commonjs"` above `tileworks/`.
- Playwright is not repo-local or global. The only copy is Quizzy's 1.58.0 at `/home/maverock24/gitrepos/Quizzy/node_modules`, reachable by setting `NODE_PATH=/home/maverock24/gitrepos/Quizzy/node_modules`; browsers are cached at `~/.cache/ms-playwright`.
- `file://` does not run ES modules (blocked by CORS policy on origin `null`). Serve the folder over http: `python3 -m http.server 8000` from the repo root.

## Paths on GitHub Pages

Default branch is `master`. The GitHub Pages site root for this repo is `/games/`, not `/`. Every link, stylesheet and script path must be relative (`tileworks/`, `./style.css`, `../index.html`); no path may start with `/`.

## Commits and dependencies

- Commit explicit paths only (`git add AGENTS.md ...`). Never stage `.scratch/` or `.scratch/ACTIVE`; `.scratch/` is gitignored.
- Never install dependencies, add lockfiles, or call the GitHub Pages API (`gh api`) from this repo.
