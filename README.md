# games

A collection of small browser games.

Each game is self-contained and runs in the browser. The hub page lists the
games and links to each one.

## Games

- [tileworks](tileworks/) - a two-player tile-drafting game against a greedy AI,
  based on the tile-drafting game Azul (2017)

## Layout (planned)

```
games/
  index.html      hub page listing every game
  <game-name>/    one folder per game, with its own entry page
```

## Run locally

Open `index.html` in a browser, or serve the folder:

```
python3 -m http.server 8000
```

## Checks

```
npm ci
npm run check
npx playwright test e2e/tileworks.spec.ts --project=chromium --workers=1
```

`npm run check` runs the typecheck, the lint, the Prettier check and the Node
test suite in that order. The Playwright run installs chromium once with
`npx playwright install chromium` and starts its own server via
`node scripts/serve.mjs`.
