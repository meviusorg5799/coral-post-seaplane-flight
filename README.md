# CORAL POST — Seaplane Mail Run

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/meviusorg5799/coral-post-seaplane-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/meviusorg5799/coral-post-seaplane-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

Fly a coral-red twin-float seaplane across a turquoise lagoon archipelago at
golden morning: thread coral mail rings over atolls and a volcano island, drop
parachuted mail bundles onto island rafts, grease a buoy-lined water landing,
and fight a squall to reach a rescue raft. Chase view with a big detailed
seaplane (or cockpit nose view), lit glass instruments — altitude, airspeed,
heading compass tape, artificial horizon, throttle/fuel/hull, wind, minimap
lagoon chart — and generated WebAudio engine, wind, chimes and splashes.
No network, no assets, no libraries: plain static files under `game/`.

## How to play

Serve the game folder and open it in a desktop browser:

```sh
node serve.ts          # then open http://localhost:8080
# hand-in check:
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Pick a sortie with **1–5** or a click, choose difficulty with **←/→** at the
dock, press **ENTER** to take off.

### Modes

1. **Mail Circuit** — thread 10 coral mail rings over the islands, in order.
   Centre hits build a combo multiplier; the next ring is lit with a banner,
   pennants and a guide arrow.
2. **Cargo Drop** — drop mail bundles (**SPACE**) onto 6 island rafts.
   Parachute drag and wind drift bend the fall, so lead the target and drop
   into the wind. Bullseye, near-splash and miss scoring.
3. **Water Landing** — ride the glidepath hoops down to the buoy-lined water
   runway and touch down wings-level; sink rate, speed, bank and lane position
   grade the splashdown.
4. **Storm Rescue** — rain, gusts and a signalling raft. Get low through the
   squall and drop the rescue kit before the clock runs out.
5. **Free Flight** — no clock. Rings are bonus, water landings refuel.

Three difficulties (Calm Morning / Trade Wind / Squall Line) scale wind,
gusts and the clock. Every sortie ends on a postmaster-trophy win screen or a
crash/fail screen with a retry.

### Controls

| Keys | Action |
| --- | --- |
| ↑ / ↓ (or hold mouse) | pitch — pull ↓ to climb, like a stick |
| ← / → or A / D | bank — banked wings are what turn you |
| Q / E | rudder trim |
| W / S (Shift / Ctrl) | throttle up / down |
| SPACE | drop mail bundle / rescue kit (boost on ring sorties) |
| C | chase ⇄ cockpit camera |
| P / H / M / R | pause / help / mute / restart |
| 1–5, ENTER, ESC | pick sortie, take off, back to dock |

### Systems

- **Flight model** (`physics.js`): pitch/roll/yaw with banked turns, throttle
  and drag, lift and stall with warning + recovery, wind drift, fuel burn
  (land on water to refuel), hull damage, water skim/spray, terrain collision.
- **Archipelago** (`world.js`): seeded coral atolls with lagoon pools, a green
  volcano island with smoke, striped lighthouse with rotating beam, stilt
  villages, palm clusters, sailboats with wakes, gull flocks, buoy runway.
- **Missions** (`modes.js`, `rings.js`, `cargo.js`): ring circuit with
  centre-hit combos, ballistic cargo with parachute + wind, touchdown grading,
  storm rescue, timers and score.
- **Weather** (`weather.js`): wind and deterministic gusts per difficulty,
  storm rain and darkened sky.
- **Presentation** (`render.js`, `seaplane.js`, `hud.js`): pseudo-3D projected
  lagoon, big detailed twin-float seaplane with prop blur, pilot, mail sacks
  and ribbon trails; lit HUD with compass tape, horizon ball and minimap.
- **Sound** (`audio.js`): generated WebAudio radial engine pitched by
  throttle, wind rush, ring chimes, splashes, stall warning, fanfare.
- **Input** (`input.js`): keyboard + mouse-steer, pause/restart/mute/help.
- Deterministic seeded course (`?seed=`) and frozen demo poses
  (`?demo=cover|title|landing|storm|cargo|win|fail`) for screenshots and the
  headless play-test (`window.__coralPost`).

## License

MIT — see [LICENSE](LICENSE). `SPDX-License-Identifier: MIT`
