# Tidehollow — castaway survival

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/OxSugX/best-survival-game-01/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/OxSugX/best-survival-game-01/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A castaway survival game built for the [Make.fun "best survival game" bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

You wash ashore on Tidehollow with one lantern. Gather wood, stone, fiber,
berries and fish by day. Craft a campfire, a spear, a shelter, a torch,
bandages and cooked meals. When night falls, Shade wolves hunt — stay near
the firelight, or freeze in the dark. A storm can roll in: rain weakens your
fire but makes the fishing better. Survive as many nights as you can.

## Play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

- **WASD / arrows** — move
- **E** — gather (chop trees, mine rocks, pick berries, fish at the shore)
- **Space** — dodge-roll
- **F / click** — attack with a spear
- **Q** — eat (cooked fish, then berries, then raw fish — raw fish can make you sick)
- **B** — use a bandage
- **1–6** — craft: campfire, spear, shelter, torch, bandage, cooked fish
- **R** — restart after game over

## How it is built

Plain canvas 2D, no engine, no assets, no network. All art is drawn
procedurally in code; all sound is synthesized with WebAudio. The island,
its trees, rocks and creatures are generated from a seed, so every game is
the same island per seed and different across seeds.

- `game/src/config.js` — tuning: day length, recipes, spawn rates
- `game/src/random.js` — seeded RNG
- `game/src/world.js` — seeded island generation
- `game/src/player.js` — movement, dodge-roll, gathering, eating
- `game/src/creatures.js` — wolf AI (night hunters) and ambient deer/rabbits
- `game/src/crafting.js` — the six recipes
- `game/src/render.js` — canvas drawing, day/night lighting, weather, HUD
- `game/src/audio.js` — WebAudio synth effects
- `game/src/shots.js` — deterministic screenshot states
- `game/src/main.js` — game loop and state machine

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to
`/output` and writes `dossier.json` with the vendored make.fun library.

## License

MIT — see `LICENSE`.
