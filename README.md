# SALTWIND COURIER

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/sichyo03/makefun-saltwind-courier-20261220/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/sichyo03/makefun-saltwind-courier-20261220/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**9 sorties, 45 rings, 3 aircraft — every ring is fuel, every landing banks your score.**

You fly the dusk mail run over a small archipelago: a lit village, a lighthouse,
a smoking volcano, and three strips of tarmac in a warm sea. Thread glowing
rings to earn points *and* fuel, drop medicine crates under parachute, make
low slow rescue passes, and finish with a storm landing in a hard crosswind.
At any moment the sortie asks one question: **push for the next ring (+6 fuel),
or land now and bank what you have?** A crash loses the sortie score; banked
points are safe forever.

## How it plays

- **Two cameras, one keypress apart (C)**: chase view over perspective
  terrain, or the left seat — glareshield, five lit gauges (airspeed with the
  green 90–140 kt window painted on), a yoke that rolls and pulls with your
  hands, prop arc over the cowling, sequenced approach lights and a PAPI
  pair reading your glidepath on final. Banking rolls the horizon either
  way; a ghost rival flies the same course ahead of you.
- **Flight model with energy**: climb bleeds speed, dive buys it back. Below
  stall speed the nose drops; above 190 kt the airframe shakes. Turn rate
  comes from bank, crosswind drifts you off the line, fuel burn follows the
  throttle, and hull damage smokes.
- **Ring discipline**: fly a ring at 90–140 kt for a CLEAN x2 bonus. Clip the
  rim and the hull pays. Miss it and the fuel never arrives.
- **Flaps (F) with honest physics**: 12 kt off the stall speed and extra lift
  at approach speed, paid for in drag — and an overspeed shake if you leave
  them down past 150 kt. The red arc on the airspeed dial moves to match.
- **Four verbs across nine sorties**: ring runs, cargo drops (the parachute
  drifts with the wind — lead the target), rescue low passes, and a storm
  final with rain and a precision landing.
- **Three aircraft** with real trade-offs: the balanced KESTREL, the fast and
  thirsty DART, the slow frugal MULE.
- **Landing grades S/A/B/C** from touchdown vertical speed, centreline, and
  fuel left; the grade multiplies what you bank. Crash screens name the cause.
- **Synth audio only** (WebAudio): engine hum tied to throttle, wind over the
  wings, ring chimes, cargo and landing thuds. No audio files, no network,
  no external assets or fonts.

## Controls

| Input | Action |
| --- | --- |
| W / S | Throttle up / down |
| A / D or ← / → | Bank (turn comes from bank) |
| ↑ / ↓ | Pitch |
| Mouse (hold + move) | Steer |
| C | Cockpit / chase camera |
| F | Flaps down / up |
| Space | Drop cargo crate |
| P / H / M / R | Pause / help / mute / restart sortie |
| Enter / Esc | Start, next sortie / back to the board |

## Run it

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server 8080 --directory game
# then visit http://localhost:8080
```

Screenshot scenes (real mid-game states, frozen for the camera):
`#scene=cover`, `#scene=cockpit`, `#scene=storm`, `#scene=debrief`.

## Layout

- `game/src/missions-sorties.js` — nine sorties, three aircraft, the archipelago
- `game/src/flight-model.js` — energy, stall, wind, fuel, hull, ring verdicts
- `game/src/perspective-terrain.js` — chase-camera projection, dusk terrain
- `game/src/aircraft-render.js` — rear-quarter aircraft, ghost rival, ring gates
- `game/src/hud-instruments.js` — slim HUD and lit instrument strip
- `game/src/cockpit-view.js` — cockpit camera, dashboard, yoke, approach lights
- `game/src/landing-grader.js` — touchdown grades and crash causes
- `game/src/audio-synth.js` — WebAudio engine, wind, chimes, thuds
- `game/src/input-controls.js` — keyboard and mouse
- `game/src/screenshot-scenes.js` — deterministic screenshot states
- `game/src/game-loop.js` — screens, objectives, main loop

MIT licensed. Built for the make.fun Best Flight Game bounty.

---

Built on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) — join with referral code `p3gwn12d`.
