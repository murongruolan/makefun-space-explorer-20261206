# makefun-space-explorer-20261206

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/murongruolan/makefun-space-explorer-20261206/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/murongruolan/makefun-space-explorer-20261206/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**HELIOPAUSE: THE THREE GATES (v3.7)** — A cinematic 3D WebGL deep-space exploration, planetary surface rover expedition, industrial mining, autonomous drone, stargate expedition, and Open-Horizon Free Exploration game built on a vendored Three.js build and a zero-dependency binary glTF 2.0 (`.glb`) Tier-1/Tier-2 priority streaming PBR/HDR pipeline (`< 400 ms` instant interactive Hangar boot, zero external network requests).

## Core Systems & Gameplay Loop

- **Open-Horizon Free Exploration Mode & Uncharted Deep-Space Frontiers (`Sector IV+`)**: Dual-track activation (unlocked naturally via campaign expedition milestones or toggled anytime with one click in the Station Hangar or `[M]` 3D Star-Chart). Grants access to all 4 vessels & 3 drone classes, self-sustaining Deuterium & Nanite regeneration, neutral non-hostile patrols, procedural **Uncharted Frontier jumps (`Sector IV–VII+`)**, astrophysical **Celestial Survey Codex (`[F]`)**, and **`[P]` Observatory Free-Cam** (`360°` unobstructed sightseeing).
- **Zero-Quality-Loss Instant First-Frame Streaming (`< 400 ms`)**: `O(1)` glTF JSON accessor bounding boxes + **Tier-1 Hangar Priority Streaming** (`station_hangar.glb` + active ship `.glb` first) + **Tier-2 Idle Frame-Sliced Background Streaming** of the remaining 12 `.glb` assets and procedural planet/Cassini ring FBM textures.
- **Colossal 3D Station Hangar & Circular Tactical Fitting (`[F]`)**: Auto-guided docking into the `184 × 152 × 184 m` Meridian Ark interior (`station_hangar.glb`), featuring electromagnetic ship levitation above an amber pad, wheel-zoom depth-of-field (DOF), cinematic ship-switch & airlock launch sequences, an Ore Exchange Market (`CR`), and a 3-column Circular 3D Drag-and-Drop Drone Fitting console.
- **4 Specialized Playable Vessels & Dual-Emitter 3D Ore Mining**: Start in `ESV SWIFTWING`, claim the free `0 CR` `ESV EXCAVATOR` industrial barge (`MINING_EMITTER_L/R` twin particle beams carving sector-tinted `asteroid_ore.glb` crystal veins into tumbling polyhedral 3D ore chunks), and unlock `ESV ASTRAEA` and `ESV HELIOPAUSE`.
- **3-Class Bandwidth Drones (`[R]` & `[G + Left Click]`)**: Equip Mining (`25 Mbit`, `8t` pod), Combat (`15 Mbit`, auto-escort & intercept), and Repair (`10 Mbit`, continuous green nanite beam) drones within vessel bandwidth limits and assign targets up to `450m`.
- **3-Layer Defense & Newtonian Spaceflight**: Localized directional pale-gold hexagonal honeycomb energy shield + structural armor + nanite drone repair, paired with 1:1 direct mouse aiming, `[C]` zero-damping Newtonian drift, `[B]` `3.4×` Phase Overdrive contrail ribbons, `[V]` `1:1` 3D cockpit bridge (`cockpit_interior.glb`), and `[M]` interactive 3D rotatable holographic star-chart.

## Custom Baked PBR `.glb` 3D Asset Suite (14 Models)

| Registry Key | Asset File | Scale / Span | Role & Socket Integration |
| :--- | :--- | :--- | :--- |
| `ship_swiftwing` | `game/assets/models/ship_swiftwing.glb` | `18.5 m` | Starter Recon Interceptor (`ENGINE_0..3`, `NAV_LIGHT_L/R`, `NOSE`) |
| `ship_miner` | `game/assets/models/ship_miner.glb` | `26.0 m` | Industrial Mining Barge (`MINING_EMITTER_L/R`, `ENGINE_0..3`, `180t` hold) |
| `ship_astraea` | `game/assets/models/ship_astraea.glb` | `24.0 m` | Cantilevered-Ring Survey Frigate (`ENGINE_0..3`, Coherent Phase Laser) |
| `ship_heliopause` | `game/assets/models/ship_heliopause.glb` | `34.0 m` | Heavy 6-Nozzle Drone Carrier (`ENGINE_0..5`, Heavy Plasma + Seeker Missiles) |
| `station_ark` | `game/assets/models/station_ark.glb` | `410.0 m` | Exterior Meridian Ark Orbital Sanctuary (`DOCK_PORT`, rotating `HAB_RING`) |
| `station_hangar` | `game/assets/models/station_hangar.glb` | `1:1` (`184 m`) | Megastructure Hangar Interior (`SPOTLIGHT_0..3`, `AIRLOCK_EXIT`, `y=-3.2m` pad) |
| `cockpit_interior` | `game/assets/models/cockpit_interior.glb` | `1:1` Bridge | `[V]` 1st-Person 3D Bridge (`MFD_L1..R2`, `HOLO_RADAR_PIVOT`, `STICK_PIVOT`) |
| `stargate` | `game/assets/models/stargate.glb` | `259.85 m` | Inter-Sector Astral Conduit Stargate (`EMITTER_0..3`, `198 m` clear bore) |
| `drone_mining` | `game/assets/models/drone_mining.glb` | `2.4 m` | Autonomous Mining Drone (`MUZZLE` cutting laser, `ENGINE_0..1`, `8t` pod) |
| `drone_combat` | `game/assets/models/drone_combat.glb` | `2.8 m` | Autonomous Interceptor Drone (`MUZZLE_L/R` twin blasters, `ENGINE_0..1`) |
| `drone_repair` | `game/assets/models/drone_repair.glb` | `2.2 m` | Autonomous Nanite Repair Drone (`MUZZLE` emerald repair wave, `ENGINE_0..1`) |
| `asteroid_ore` | `game/assets/models/asteroid_ore.glb` | `~26.0 m` | Rich Ore Boulder (`asteroid_ore_ore_vein` dynamic sector emissive tint) |
| `enemy_raider` | `game/assets/models/enemy_raider.glb` | `19.5 m` | Hostile Outlaw / Corsair Fighter (`MUZZLE_L/R` twin cannons, `ENGINE_0..1`) |
| `relay_satellite` | `game/assets/models/relay_satellite.glb` | `18.0 m` | Deep-Space Telemetry Relay (`BEACON_LIGHT` status strobe & Stargate key) |

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in Chrome
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
