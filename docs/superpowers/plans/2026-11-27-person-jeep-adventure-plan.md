# Person and Jeep Adventure Implementation Plan

> **For agentic workers:** Use subagent-driven development for isolated map/HUD tasks and inline work for the coupled actor/controller integration. Scope and autonomy are already authorized. No Git repository is present, so there is no worktree or commit step.

**Goal:** Open one playable Godot scene where the person roams a Kerala map, enters/drives/exits the existing jeep and physically operates its service parts.

**Architecture:** Preserve the mechanical server, vehicle presentation and research assets. Extend the existing main controller with explicit character/vehicle ownership and a native interaction director. Isolate visual world/HUD work from movement and animation state.

**Tech Stack:** Godot 4.7, GDScript, existing glTF rigs/cached cotton, local Node mechanical bridge.

## Tasks

- [x] Inspect the existing mechanical, articulated body and animation contracts; inspect actual wheel/seat/pedal transforms in Godot. Write and self-review the design under the user's autonomous brief.
- [x] Add `adventure/tests/state_contract.gd`: load an absent interaction policy and fail with a clear missing-feature assertion; then cover proximity, stopped-only entry/exit, control ownership, duplicate transition requests and blocked exits. Add the pure state policy and rerun to green.
- [x] Create `adventure/world_extension.gd` with additive Kerala landmarks, native world/terrain collision and extension data. Test that the surface/colliders agree with existing `TestWorld.height_at` and visible obstacle proxies. Keep vehicle route data unchanged.
- [x] Create `adventure/hud.gd` with `setup(game)`, `refresh(game,dt)` and signals `action_requested(action)`, `resume_requested`, `quit_requested`. Read only the published `ui_snapshot()` dictionary. Include minimap/objective, context prompt, drive telemetry and an operable pause/service panel; verify resize/mouse behavior.
- [x] Add `adventure/person_visual.gd`, `walker.gd` and a reusable two-bone pose helper. Load `transition-actor-face.glb`, accepted standing/walk/jog cloth, and blend animation/cache phase together. Fit driver hips to the measured seat, hands to the live steering wheel/gear and feet to the pedal targets. Keep facial/finger movement. Render and measure driver hand/foot errors.
- [x] Add `adventure/interactions.gd`: reach and event beats for bonnet, tailgate, fuel/battery/curtain and both doors; sequence right-hand door entry and reverse exit. Ground landing and reject movement/double activation. Keep original garment source assets unchanged.
- [x] Add `adventure/camera_rig.gd` and `game.gd`, plus `adventure.tscn`. Reuse base connection/audio/JeepVisual; suppress throttle/steering while on foot and on transitions, preserve all mechanical functions through controls. Separate adventure progress from the original save using a base save-path hook.
- [x] Create a failing native scenario test that walks, enters, starts, drives, turns, brakes, exits and opens bonnet/tailgate. Implement/fix until it passes. Run original mechanical tests and relevant baseline native checks once after integration.
- [x] Render the integration, entry/exit, interior driver/controls and service/map views. Fix actual intersection/camera/input failures, measure local FPS and verify terrain/building/jeep collisions. Request independent spec and code quality review and resolve actionable findings.
- [x] Add dedicated launcher and control/validation documentation with verified evidence and limitations. Open the finished integrated scene and confirm its ready log/process.

## Delivered evidence

`adventure/review/validation.json` records 1,029 passing checks across 13 scenarios, approved spec and code quality reviews, frozen asset hashes, and known limits. The actual keyboard integration and original vehicle runtime both passed. Native 1440×900 Forward+ samples on the Apple M3 Pro averaged 55.2–60.1 FPS across walking, chase driving, interior driving and rain. These measurements ran without capture IO.

`adventure/review/playthrough.mp4` is a 38-second native capture with actual game audio, walking, door entry, glow/crank, road driving, gear-hand movement, stopping/exit, walking to the bonnet/tailgate, route map and rain. No teleports were used in this playthrough. The dedicated launcher was executed and its live process reported `ADVENTURE_READY` in `/tmp/monsoon-adventure.log`.

## Contracts and commands

All new runtime code lives under `res://adventure/`; the main scene script extends `res://scripts/main.gd`. Native tests run with `/opt/homebrew/bin/godot --headless --path outputs/monsoon-jeep --log-file /tmp/monsoon-adventure-test.log --script res://adventure/tests/state_contract.gd`. Mechanical regression runs from `outputs/monsoon-jeep` using `node --test tests/mechanics.test.mjs`. All screenshot/video reviews use native rendered output; headless passes alone do not establish visual quality.

The combined scene must expose `ui_snapshot()` with: `mode`, `prompt`, `action_name`, `action_hint`, `speed_kmh`, `gear`, `rpm`, `fuel`, `engine`, `location`, `objective`, `objective_distance`, `player_position` (Vector3), `jeep_position` (Vector3), `map_yaw`, `nearby_actions` (array of dictionaries with `id`, `label`, `enabled`, `reason`), `drive_mode`, `parking`, `wet`, `notice`, `connected`. HUD calls `game.request_action(id)` through its signal connection. World extension exposes `setup(scenery)` and `build_collisions()` and appends new vehicle obstacles before the first scenery packet.
