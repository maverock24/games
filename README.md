# games

A collection of small browser games.

Each game is self-contained and runs in the browser. The hub page lists the
games and links to each one.

## Status

Empty. Games arrive later.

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
