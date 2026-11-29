# emberfall

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/nicemuse/emberfall/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/nicemuse/emberfall/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# EMBERFALL — a living ecosystem sandbox: 29 elements, a full water cycle, and 4 spells — lightning, black hole, gale and fire rain

An entry in the make.fun bounty [Make the best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

A falling-sand physics sandbox as plain static files — a living ecosystem (water cycling through ice, liquid and steam, lava, acid, growing plants, structural gravity so buildings stand and fall as one body) plus four spell tools: Lightning, Black Hole, Gale and Fire Rain. No libraries, no assets, no network requests — serve the `game/` folder with any static server (or open `game/index.html`) in a desktop browser, online or offline.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # builds the hand-in (out/dossier.json) exactly as the grader does
# and serve game/ with any static file server, then open index.html to play
```

## Files (one job each)
- `game/index.html` — page, header controls, toolbar markup; loads the scripts below in order
- `game/style.css` — layout, toolbar, chips and the 29-element legend
- `game/src/elements.js` — the element roster: 29 definitions, density table, movement-class sets
- `game/src/engine.js` — the simulation core: grid state, movement, reaction table, phase transitions, explosions
- `game/src/render.js` — ImageData renderer (normal + heat view) and the particle counter
- `game/src/scenes.js` — builders (house, tree, volcano) and the 5 preset scenes, emitters, eruption & fireworks
- `game/src/main.js` — UI wiring, brush/tools, save/load, PNG snapshot, fixed-timestep loop, boot

## Play
Open `index.html`. The game starts already alive: a waterfall pours into a pond, a volcano oozes lava, a wooden house stands between them, and fireworks burst overhead.

- **Mouse**: paint with the selected element · **Right-click**: erase
- **Toolbar** (bottom): 6 category tabs — Solids / Powders / Liquids / Gases / Special / Tools — with 29 placeable elements & tools
- **Keys**: Space = pause, F = fireworks, E = erupt, H = heat tool, C = cool tool
- **Buttons**: 4 preset scenes, ERUPT!, Launch Fireworks, Pause/Step, Clear, Heat View, Save PNG, Save/Load (localStorage), speed and brush size/shape controls

## The 29 elements
Wall, Wood, Metal, Glass, Ice, Brick · Sand, Dirt, Salt, Gunpowder, Snow · Water, Oil, Acid, Lava, Salt Water · Steam, Smoke, Fire · Firework, Bomb, Plant, Stone, Spark · Heat, Cool, Wind, Eraser

## Simulation
- 480×270 cellular-automaton grid (129,600 cells), TypedArray state (type / temperature / life), density-based powder & liquid displacement, gas rise
- **Water in 3 states**: Ice ⇄ Water ⇄ Steam via a temperature model with heat conduction (metal conducts fastest)
- **Reactions**: lava + water → stone + steam · acid dissolves metal (violently, with sparks) / wood / stone / dirt → bubbles + smoke · acid + water → diluted to water · acid + gunpowder → detonation · acid + oil → ignition · salt + water → salt water · salt melts ice · plants grow through water · oil floats on water and burns · gunpowder chain-explodes (domino) · bombs blast · superheated steam boxed in by solids bursts out (steam explosion) · glass melts at 900°C · fireworks rise and burst into coloured sparks (firework sparks are cool enough not to ignite anything — celebrations are safe around gunpowder)
- The default scene is built as a living showcase: a boiler (lava → metal plate → water → steam plume), a glass acid tank, an ice ledge melting into the lava pool (ice → water → steam, continuously), plus the waterfall, pond, house and volcano
- **Liquids each flow differently**: movement probability (lava 1 frame in 4, oil 1 in 2, acid 3 in 4, water every frame) × per-liquid dispersion × cohesion. A 150-cell drop takes water 147 steps, acid 195, oil 293, lava 585; lava piles 25 high where water sheets flat
- **Lava cools**: lava buried in a lava mass stays molten; surface and isolated lava loses heat and crusts into stone below 650 °C
- **Fireworks are ballistic**: three concentric rings of sparks with real velocities fly outward, arc under gravity, then rain down
- **Terrain grounding is verified, not eyeballed**: one `groundHeight(x)` function grounds every builder — 0 floating cells and 0 isolated rocks across all 5 presets (program-checked)
- **Explosions queue**: past the per-step cap they fire on the following steps instead of vanishing, so chain detonations always complete
- Engine notes: fixed 60 Hz timestep (display-refresh independent), bottom-up scan with alternating left/right order per row, heat conduction throttled to every 3rd frame per cell and air does not conduct (ice/snow persist until warmed), per-step explosion cap, single bulk ImageData render. An always-visible legend strip under the toolbar lists all 29 elements

## Preset scenes
1. **Default** — waterfall + pond + house + volcano + fireworks (starts on load)
2. **Volcano Village** — central volcano between two houses
3. **Great Falls & Forest** — twin waterfalls and a tree line
4. **Snowy Town** — snow, ice pond and three houses
5. **Demolition Castle** — sand pyramids and a bridge wired with gunpowder and bombs, built to be collapsed

Screenshots are in `screenshots/`: `1-cover-default.png` (the living default scene), `2-demolition-collapse.png` (the castle mid-collapse, bridge falling), `3-volcano-eruption.png`, `4-great-falls.png`. All are unedited renders of the game in Chrome, 1280 px on the long side and under 256 KiB each.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
