# Occupant interaction correction plan

> Use inline execution for the coupled actor/director/state changes, isolated steering-module implementation and read-only geometry investigation in parallel, then independent spec and quality reviews. The user authorized autonomous work. There is no Git repository; do not invent worktree/commit steps.

**Goal:** Four usable seat choices, supported door/step entry and exit, correct wheel and ignition clearance, distinct service gestures with mechanical contact timing.

**Architecture:** Measured seat/access data, independent trajectory sampling and steering planner, then existing skeleton/cache base plus task-specific limb contacts. Explicit driver/rider ownership feeds the existing mechanical bridge.

**Tech:** Godot 4.7 GDScript, existing rig/glTF and cached garment, local Node mechanics.

- [x] Reproduce from supplied images and source; research vehicle movement constraints and measure actual cabin and support geometry. Write and self-review this design.
- [x] Write failing occupant-policy, cabin-clearance and distinct-motion contracts. Run to confirm failures on current source.
- [x] Add seat/access layout and staged boarding paths. Implement driver/rider ownership and expose front-passenger/rear-left/rear-right interactions, including safe stopped exit.
- [x] Integrate real-wheel push/pull/regrip planner, below-wheel ignition reach, thigh-resting rider hands, and explicit anatomical poles. Validate actual rig contacts and collision clearances.
- [x] Add individual bonnet/door/gate/padutha/fuel/battery/hub/vent/cargo pose/timing profiles. Commit mechanical events on contact and preserve cancellation cleanup.
- [x] Add actual-part highlighting, live ignition presenter, automatic D/N/R buttons and Alt pointer, transfer/hub guidance and guarded direct range selection. Check signed-velocity guards through neutral and manual gear paths.
- [x] Render and inspect all seats and multiple phases of boarding/exiting/service, plus continuous steering and ignition. Correct measured intersections or joint reversals; avoid source garment changes.
- [x] Run integration, safety, input, cargo and original mechanical regressions. Obtain independent spec and code-quality reviews and resolve findings.
- [x] Record final review evidence, update controls/limits, and reopen the corrected adventure.

New code units: `adventure/occupant_layout.gd` (seat/access coordinates), `boarding_motion.gd` (support/root paths), `service_motion.gd` (contact timelines), `steering_grips.gd` (actual-angle hand planner). Existing `person_visual.gd` applies poses; `interactions.gd` sequences and dispatches states. `control_state.gd`, `game.gd`, `camera_rig.gd` and HUD adapt occupancy without duplicating mechanics.

Key regression commands use `/opt/homebrew/bin/godot --headless --path outputs/monsoon-jeep --log-file /tmp/<unique>.log --script res://adventure/tests/<contract>.gd -- --test-session`. Actual local-bridge tests require loopback-capable execution. Rendered reviews use the native Metal Forward+ renderer without competing capture processes.
