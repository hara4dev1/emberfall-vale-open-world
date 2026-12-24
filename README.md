# Emberfall Vale

An open-world browser game built for the make.fun bounty
[Make the best open world game](https://make.fun/bounty/best-open-world-game-20261224-0000).

![Emberfall Vale cover](screenshots/1-cover.jpg)

The Ember Festival begins at dusk, and six errands stand between the village of
Bramblewick and the lighting of the great beacon. Cross the whole vale — on foot
along the old roads, or by wind-cart — from Gullspire Light on the coast to the
Emberkeep Ruin, gathering sunpetals and coins along the way.

## Play

```sh
node serve.ts   # then open http://localhost:8080
```

No build step and no network: `game/index.html` and its ES modules are the whole game.

- **W A S D** walk · **Shift** sprint · **Space** jump
- **E** ride / leave the wind-cart · drag the mouse to look around
- **M** big map · **P** pause · **R** restart

Roads are faster than fields, the coast road is safe but long, and the forest
cut is short but full of ember-thorns — choosing your route is the game.

## Layout

- `game/index.html` — page, HUD and overlays
- `game/src/world.js` — landmarks, road network, terrain, scatter
- `game/src/render.js` — third-person perspective painter
- `game/src/quests.js` — the six festival errands
- `game/src/hud.js` — live HUD, minimap and big map
- `game/src/audio.js` — synthesized chimes
- `game/src/main.js` — state, input, movement, frame loop
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — 1-cover, 2-wind-cart, 3-map, 4-beacon-lit (see `shots.json`)

## License

MIT — see `LICENSE`. `vendor/makefun-game.ts` is the make.fun kit library, unchanged.
