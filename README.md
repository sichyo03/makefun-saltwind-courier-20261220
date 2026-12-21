# KESTREL LINE

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/sichyo03/makefun-saltwind-courier-20261220/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/sichyo03/makefun-saltwind-courier-20261220/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Fly a mail plane over a dusk coast: 12 sorties, 58 gold rings, 3 aircraft — every ring is +6 fuel, clean rings at 90–140 kt pay double, and landing banks your score (or push for bonus rings and risk it all).

## How it plays

You fly the evening mail line from a lit coastal strip: thread glowing rings over the surf, the lighthouse, the village rooftops, a canyon and snow peaks. Sorties change the job each time — ring threading, parachute cargo drops on an orange flare, a low rescue pass, a canyon run, a night landing on runway lights and PAPI, a storm crosswind final, and a grand dusk tour. The flight model is honest about energy: climbing bleeds speed, diving buys it back, bank turns the aircraft, crosswind drifts it, throttle burns fuel, and below stall speed the nose drops on its own. Finish the goal and the decision appears — **LAND TO BANK** your score, or **PUSH** for +150 bonus rings while fuel burns, knowing a crash loses everything unbanked. Landings are graded S/A/B/C from touchdown fpm, centreline offset and fuel left, and the sortie board tracks stars and best scores across all 12 sorties. Three aircraft trade speed, tank and agility: the balanced K-2 Kestrel, the fast thirsty S-9 Swift, and the slow stable H-4 Hauler.

The world is a true perspective 3D heightfield rendered on Canvas2D: shaded terrain facets, a wandering coastline, sun-glitter water, snow-capped mountains, pine forest, village lights, a rotating lighthouse beam, soft clouds and dusk fog. Chase view keeps the shaded mail plane small in frame with spinning prop and nav lights; cockpit view gives a glareshield, lit gauges (airspeed with green arc, attitude, altimeter, heading card, fuel, VSI), a moving yoke and a throttle quadrant. The HUD stays slim: compass strip, ALT/SPD/HDG chips, thin fuel/hull bars, one-line mission banner. Engine, wind and chimes are synthesized with WebAudio — no audio files.

## Controls

- **A/D or ←/→** — roll (bank to turn)
- **↑/↓** — climb / descend
- **W/S** (or Shift/Ctrl) — throttle
- **F** — flaps · **C** — chase ⇄ cockpit camera · **Space** — drop cargo
- **Enter** — fly / next sortie · **Esc** — sortie board · **P** — pause · **H** — help
- On the board: **←/→** choose sortie, **↑/↓** choose aircraft, **Enter** to fly

## Structure

- `game/index.html` — canvas shell, loads the split source files
- `game/src/world-terrain.js` — coastline, heightfield, peaks, runway, forest, village, lighthouse
- `game/src/renderer-3d.js` — perspective renderer: sky, terrain mesh, water, runway lights/PAPI, rings, clouds
- `game/src/aircraft-model.js` — shaded 3D mail plane and lit cockpit with gauges and yoke
- `game/src/missions-sorties.js` — 12 sorties, 58 rings, 3 aircraft, landing grades and stars
- `game/src/flight-model.js` — energy model: stall, bank turn, crosswind, fuel, hull, touchdown
- `game/src/hud-instruments.js` — slim HUD, compass, sortie board, debrief, help
- `game/src/audio-synth.js` — synthesized engine/wind/chime audio
- `game/src/input-controls.js` — keyboard controls
- `game/src/main-game.js` — game loop, ring/drop/rescue logic, bank-vs-push decision, cameras
- `screenshots/` — staged scenes via `?scene=1..4`
