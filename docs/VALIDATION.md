# Validation — final reference pass

Verified in Godot 4.7.2, Forward+ / Metal on Apple M3 Pro.

- Export: 810,706 authoring triangles; 688,906 runtime triangles. Nine grille/lamp apertures retained.
- Geometry: 18 body-fit, 12 reference-fit, 3 asset-contract and 3 proportion checks pass (36 total).
- Native keyboard integration: RUNTIME_FAILURES []. Actual manual/assisted starting, W/A/D/S movement, steering and wheel animation, braking, pedal animation, panel controls, padutha, battery and suspension verified.
- Tyre sweep: TYRE_SWEEP_HITS 0 at full-lock samples and 60 mm compression; included cowl, firewall, radiator returns, front wings, sills, damper bodies, rods and mounts.
- Electrical checks: selected indicator, blink off phase, both parking lights and battery isolation pass. Wiper power isolation passes.
- Wipers: native movement, park and plane checks pass. Maximum blade-plane offset 0.005962 m. A simultaneous-capture run missed the movement sample; isolated verification passed.

See REFERENCE-AUDIT.md for measured corrections, visual review images and limits. Frame height is 575 mm, glazing height approximately 425 mm, formed frame depth 60 mm. The wheelbase/track baseline remains 2.3114/1.30 m.

The rear padutha remains independent of the gate, and rear lamps remain on fixed corners. Prior rear-state verification measured loaded axle clearance at approximately 208 mm. Canvas remains a bounded tensioned membrane. This is a period-inspired prototype, not a verified factory restoration.

Independent cowl-vent operation and closure pass. The roofless, doorless mesh audit reports zero stray upper-body samples. Mechanical adapter suite: 11 passed. Strict TypeScript verification passes using the original installed dependency types; runtime remains self-contained in model.mjs.

Final ready-state captures complete for the full-roof, open-door and doorless configurations. The open-body audit reports top=off, doorless=true, ghosts=0. Cowl vents pass independent opening, both-open and closure tests. No runtime errors were found in the final capture/control logs.

## Sound, exhaust, mirrors and village test area

Recorded, filtered generic diesel loops replace the sine-wave engine generator. Audio sources and processing limits are documented in `assets/audio/SOURCES.md`. Short mechanical cues follow actual key, gear, handbrake, body-panel, indicator and wiper state changes.

Exhaust particles now start near pipe diameter, expand as they disperse, remain in world space and use a soft irregular opacity texture. Startup and abrupt load increases briefly strengthen the plume; warm idle remains faint.

Mirrors use two shared-world planar reflection viewports, clipped at the glass, updated at up to 20 Hz. Mirror-relative vibration is capped at 0.0015 rad (about 0.086 degrees), versus the former 0.02 rad cap.

The Kerala-inspired test area is 310 × 205 metres, with a paved return loop, laterite hill lane and muddy branch. Both runtimes read `assets/test-world.json` for roads and terrain. The physical world now samples those surfaces and the local grade; old strip barriers are removed. The workshop starts on flat ground. Palms, cottage walls and the outer boundary have simulation colliders; grass, signs and small scenic fittings are decorative. Existing collision response is retained; crash deformation and component destruction remain unimplemented.

Final checks for this pass: 15 Node mechanics/world tests passed; strict TypeScript check passed; native keyboard runtime reported `RUNTIME_FAILURES []` at 45 FPS on the local M3 Pro test run. Audio checks found all eight PCM files below -3 dBFS peak, with engine/starter loop seam steps below the 99th percentile of ordinary adjacent sample differences. Native presentation checks verified recorded audio gain transitions, two mirror viewports, world-space expanding exhaust and shared hill/yard elevations. Runtime measurements describe this local run, not a guaranteed frame rate on other hardware.

## Boundary lockup and shutdown correction

The reported non-moving Jeep had inherited crash state: 42 impacts, radiator damage, damage ≈0.90 and `engine=seized`, near x=-73 at the former unmarked perimeter wall. The bridge had incorrectly described seizure as a restartable stall. The perimeter now uses a non-damaging travel limit with visible fencing; real scenery collisions retain the existing simulation behaviour. F9 / Recover repairs and returns to the workshop while retaining fuel, odometer, cargo, cash and job progress. Seizure feedback explicitly calls for recovery.

Engine shutdown now reduces recorded playback speed and amplitude over 0.85–1.6 seconds for an intentional stop; stalls and seizures use shorter tails. A quiet recorded clatter finishes the rundown. The focused native test verifies audibility after 0.4 seconds, decreasing pitch and silence after the tail. Gear changes use the credited recorded shifter clip and follow actual selected gearbox state. Boundary/recovery and mechanics tests: 17 passed.

## Solid scenery and impact feedback

Solid box props and trunk segments now register ground-plane proxies directly from the scenery creation helpers. On connection the game sends the validated registry to its own simulation: 176 solids in the current scene, including house foundations/walls, tree/palm trunks, sign posts and workshop furniture. Decorative grass, flowers and leaf meshes do not register. The intentionally non-damaging perimeter fence still marks the soft test limit.

The fallback vehicle footprint now includes a middle circle; overlap resolution handles a circle whose centre is already inside a box or exactly on a trunk centre. Shapes are refreshed after each positional correction. The persistent impact snapshot survives intervening physics ticks and drives one speed-scaled recorded metal hit and a short body shudder. This adds contact feedback, not mesh deformation or glass destruction.

Validation: 20 Node tests passed; the native test confirmed registry agreement, one audio trigger per impact and the contact shudder. Approaches into two actual rendered house proxies and an original tree each produced one collision and stopped outside the object.

## Visible damage, engine pitch and recovery acknowledgement

The damage controller now consumes the simulation's existing dent/glass/part records. At a state change it deforms and scuffs the original painted mesh vertices in body coordinates. Repair restores the untouched source meshes. Glazing shows a procedural fracture at the recorded crack location or a ragged broken opening; broken mirror panes lose reflection. Failed lamps darken and cannot illuminate. These are visible damage approximations, not a structural fracture solver.

Native verification confirmed nonzero dent displacement, cracked and broken windscreen states, lamp failure, repair restoration and end-to-end Backspace and F9 recovery commands. Backspace and a separate, always-visible Recover Jeep button avoid dependence on function-key delivery. Recovery retries a dropped request and displays completion only after a simulation acknowledgement counter advances.

Holding W in first gear in the existing engine simulation raises RPM from about 1900 after one second to about 4600 after four seconds, then settles at the governor. E/Q remain manual gear selection. Recorded sound now uses a compressed RPM-to-pitch range capped at 2.2× to reduce the harsh high-rev idle-sample whine. A high-RPM HUD hint prompts shifting up.

## Automatic/manual gearbox, driver view and engine-bay joints

The default test-drive mode is Automatic, with a Manual selector, D/N/R range buttons and on-screen +/- gear controls. E/Q chooses Manual and shifts. The automatic controller uses RPM/load thresholds, a shift cooldown and a short torque reduction during clutch changes. Optional touch controls provide steering, braking and acceleration; mobile builds show them by default. The control layout is a prototype landscape UI.

A 50 ms pose interpolation buffer now smooths received position, heading, body suspension and wheel rotation. Driver head movement is damped in vehicle-local coordinates, preserving seat position during translation; cabin roll transfer is reduced. This changes presentation, not the authoritative collision path.

Removed four obsolete floating bonnet stops left under the revised bonnet. Added seated oil-filler and rocker-bolt necks, radiator/thermostat/water-pump hose sockets and an air-filter saddle and brace. The intake now reaches a side port. The gear SFX is shortened to one engagement rather than two movements.

Final automatic drive validation: gears 1, 2 and 3 selected without manual input; peak RPM about 3386 in that run, seat-relative camera offset under 0.035 m, Manual option functional, 72 FPS in the local M3 Pro test. Synthetic gearbox checks passed upshift, downshift, anti-hunting, neutral and reverse interlock cases. Geometry checks passed 32 fit, 3 rear-canvas and 3 asset-contract tests.

## Collision particle effects

The collision report now carries its resolved world contact point, contact height and outward normal. A bounded queue of eight recent impacts preserves multiple events between rendered frames, including newly broken panes/lamps. The same contact drives the positional impact sound.

Each hit produces a speed-scaled, one-shot dust/grit burst. Trunk/post hits produce bark-like flakes; other solid hits produce small neutral chips and ground debris. Wet/muddy ground reduces airborne dust. Newly broken hard glazing emits small glass fragments at the pane location and a credited recorded glass-break sound. The flexible rear rain-sheet window does not emit hard glass shards.

Debris moves in world space, tumbles under gravity, bounces and settles against the shared terrain height, then fades. There are at most 240 debris records and 128 camera-facing dust puffs; fragments expire within 3.4 seconds. Debris-ground contact is an approximation, not rigid-body fragment collisions with the whole vehicle or buildings. Dust fades have a rapid initial peak and a transparent final endpoint.

Checks cover authoritative contact placement/normal, event deduplication, severity scaling, glass-triggered fragments, world-space independence, pool limits and cleanup. The native hard-hit review includes a house impact with a broken windscreen.


### All-direction collision damage — 24 November

Collision velocity includes lateral sliding and yaw, with contacts at the front, centre and rear. Scenery carries vertical bounds so high objects clear the bumper and a low overhead beam can strike the roof. The low farm gateway near x85, z43 has 1.65 m clearance; remove the roof and fold the windscreen to clear it.

Bumpers, fenders, grille, bonnet, rear quarters, tailgate, roof canvas and canopy supports can deform at the contact location. Surface normals and scuff shading update with the geometry. Lamp assemblies follow their damaged mounts; failed indicator lenses have broken openings and stop flashing. Broken wheel joints show camber. Repair restores the original geometry and materials.

Verification: all 26 simulation tests, 32 body/reference/exhaust fit checks and three asset checks passed. Native Godot checks passed for front-left, rear, left, right and roof deformation (roughly 19–22 cm at the chosen severe test contacts), changed surface normals, broken lamp material and repair. The earlier native glass and Backspace/F9 recovery checks also passed. Five studio captures record these cases. These remain localized mesh deformation and component failure effects; this is not a full soft-body, falling-object, rollover, tearing or detachable-joint solver.


### Collision performance and smooth shading

Reproduced a 198.672 ms synchronous damage update. Cached source mesh arrays at setup; deformation and normal transformation now run in one background thread. Only completed, current revisions are uploaded, at most two meshes with a 2 ms scheduling budget per frame (a single mesh upload cannot be preempted). Repair supersedes pending work. Changes to glass/part state alone no longer rebuild body geometry.

Normals preserve authored smoothing and are transformed through the local deformation gradient rather than replaced with triangle normals on split GLTF vertices. Unaffected normals are unchanged. Scuff colour is limited to a subtle 16% blend, avoiding the former mottled panel appearance.

Native warmed tests on this Mac: body update 2.624 ms, maximum upload batch 1.125 ms, baseline maximum frame 17.464 ms and damage maximum frame 17.443 ms over 14 frames. Including newly broken lamps, wheel joint and windscreen: update 9.021 ms, maximum upload batch 1.360 ms, baseline maximum frame 17.004 ms and impact maximum frame 25.051 ms. Pending-job repair passed. All five direction-specific deformation/render checks passed with the new normal calculation. These are local synthetic impact measurements, not a guarantee of frame times on other hardware or every driving situation.

After the asynchronous change, native glass cracking/breaking, headlamp failure, original-mesh repair and both Backspace/F9 recovery checks also passed.


### Follow-up: remaining mottled paint traced to the asset

The first runtime-normal change did not fix the baked source normals. Identical-camera comparisons with tint and ripple independently disabled still showed patches. The GLB's flat rear-quarter vertices carried wildly varying custom normals (including vectors almost parallel to the sheet). Subdivision had interpolated the baked custom loop normals.

The authoring helper now clears those interpolated normals and rebuilds weighted sheet normals after subdivision, including existing tagged meshes. The source blend and GLB were regenerated and reimported. Runtime scuff tint and sinusoidal fold displacement were removed. Native deformation checks passed for front, rear, both sides and roof. The new panel_normals.py regression verifies consistent normals on both flat rear-quarter panels; all 32 fit tests and three asset checks also passed. Fresh studio and outdoor clean/damaged captures verify the surface appearance.


### Rear-bench intrusion and overly sensitive crash stall

Rear benches and support brackets are now exported as separate assemblies. A side crush samples the adjacent sheet's inward movement and displaces the entire bench assembly inward with clearance, restoring its original transform after repair. Both native side-impact tests measured about 6.5 cm minimum cushion-to-dented-sheet clearance for the severe 20 cm dent case; the cushion no longer emerges through the outside panel. Other directional damage checks still pass.

The Jeep inherited a generic 4 m/s near-engine crash-stall threshold. Its local gameplay calibration is now 8 m/s for frontal blows and 12 m/s elsewhere; other vehicles retain their original thresholds. A moderate frontal hit keeps the engine running, including first gear with assisted clutch and braking afterward. Severe frontal impact still stalls it. These thresholds are gameplay tuning, not manufacturer crash data.
