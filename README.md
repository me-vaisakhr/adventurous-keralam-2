# Monsoon — estate Jeep, circa 1980

**New combined adventure:** double-click **[Play Monsoon Adventure.command](Play%20Monsoon%20Adventure.command)** to roam on foot, enter and drive the jeep, operate nearby body/service parts, and try the estate tea-delivery loop. See **[adventure/README.md](adventure/README.md)** for its controls and verified scope. The documentation below describes the original standalone vehicle study.

A separate, playable Godot vehicle study with an original Blender-authored Jeep and a new Kerala diorama. The previous Godot prototype and Three.js project are unchanged.

## Start

Double-click **Launch.command**, or open **project.godot** in Godot 4 and press F5. Godot and Node.js were already installed on this Mac. The launcher starts the bundled local mechanical simulator automatically; no npm install or internet access is needed to play.

Click **Start engine** for an assisted glow-and-crank sequence; it selects first gear once running. Then **W** drives, **S** brakes, **A/D** steer. The manual sequence is **hold C until hot, then hold K**; select **1** or press **E** before driving. Click the game window to use its keyboard controls.

### Controls

| Input | Action |
| --- | --- |
| W/S or up/down arrows | Eased throttle / brake |
| A/D or left/right arrows | Steering, with speed-dependent lock |
| E/Q; 1–4/N/R | Shift up/down; choose gear/neutral/reverse |
| Shift | Work the clutch manually; release eases it up |
| Space | Toggle parking brake |
| I; C; K; X | Ignition; glow plugs; starter; hold stop knob |
| J; Y | Transfer 2H/4H/N/4L; lock/free front hubs while stopped |
| F; G | Bonnet; side-hinged tailgate with spare |
| F1; F3 | Left soft door; driver soft door |
| U; M | Roll/lower padutha; cycle full/rolled/frame/open roof setup |
| F2 | Fold/raise windscreen |
| L; B; comma/period | Lights; wipers; turn indicators |
| O | Open/close fuel cap; refill through the workshop button |
| T | Dry afternoon / monsoon shower |
| V | Orbit/chase/driver view |
| Mouse drag; scroll | Orbit and zoom |
| Tab | Hide/show service controls |
| Escape | Save and quit |

The on-screen buttons also operate the body, battery cable, 4×4 lever, hubs and rain. **Inspect engine bay** opens the bonnet and moves the camera close. **Diorama / Inspect / Driver** choose useful views.

## What was made

The Jeep geometry is newly authored from primitives and custom surfaces, with no reused body mesh. Dusty blue enamel, aged steel wheels and charcoal cotton padutha follow a detailed miniature-world treatment inspired by the supplied screenshot. The original .blend preserves the separate authoring objects; the exported GLB batches static siblings for the game.

The coachwork uses a continuous crowned bonnet with rounded shoulders and hinged side skirts, a punched grille panel, formed sheet-metal fenders with downward rear returns, swept cowl shoulders, curved doorway cut-outs and a tailored canopy with rounded windows.

The model includes a ladder chassis, body tub, high bonnet and real open grille slots; deep-lug cross-ply-style tyres and steel wheels; separate front knuckles and hubs; axles, differentials, spring hangers, individual leaf packs, dampers, steering links, gearbox, transfer case, propshafts, fuel tank and exhaust. The engine bay includes a cast block, rocker cover, injectors/lines, pump, intake/filter, cooling hoses, radiator/fan/belt, alternator, starter, battery/terminals, positive/negative leads, wiring loom/clips and brake master cylinder.

The utility-body layout places the extension behind the front seats, with approximately 0.81 m front entry and 1.22 m rear compartment. The spare is centered on a reinforced carrier. The windscreen frame has a modeled 60 mm section; this is a visual estimate rather than a verified factory measurement.

The exhaust runs under the chassis through a muffler and exits **sideways ahead of the right rear wheel**. The visible fuel filler has an opening cap and tether; refilling requires the cap open, engine stopped and proximity to the workshop. The rear grab rails and canopy bows have explicit body mounts. Doors are removed by default and can be fitted using the service panel. Paint can cycle between olive, ivory and blue.

The cabin uses thinner utility seats, a shallow transmission cover, enclosed pedal footwells and rear wheel housings. The canopy header follows the windscreen rather than floating above it. Wipers have flat sprung arms, parallel rubber blades and a continuous sweep that completes its return stroke before parking.

The cabin includes seat bases/cushions/seams, benches/grab rails, right-hand-drive steering column/wheel, pedals, gear/transfer levers, key/ring, dash controls and a live native speedometer. The soft doors have physical frames, lower canvas panels and clear flexible windows. Padutha sections, rolled bundles, straps and rear gate are separately articulated.

### Visible geometry versus working mechanism

- The **original vehicle simulation** remains the mechanical foundation, in a separate bundled local Node process. The new model uses a **1.30 m track**, 2.3114 m (91-inch) wheelbase and 0.367 m wheel radius. Width/height are adjusted for the new art. Other figures remain calibrated game values, not manufacturer-certified specifications.
- Engine glow/crank/start/stop, transmission/clutch, transfer/hubs, wheel grip/contact/spin/load, body suspension, fuel, battery charge, cooling and wear run through that simulation.
- Body vibration uses the unchanged original crank/catch/idle/rev/stop shake code. Steering wheel, knuckles, spinning wheels, key, controls, levers, fan, wipers and lamps are driven by state.
- Four native leaf-pack meshes bend between body and axle attachment points; four telescopic shocks, steering links and propshafts follow their endpoints.
- Disconnecting the battery cable prevents electrical heating/cranking and visibly moves the cable end. Reconnecting restores starting. Service operations are restricted while moving; battery service requires the engine off.
- Rain changes ground grip, lighting, haze and puddle material, emits visible rain particles, darkens canvas and adds procedural glass beads. Wipers move and clear a broad shader area. This is a simplified weather presentation, not fluid simulation.
- The shown engine components, wires, hoses, belt, cooling hardware and gearbox casing are detailed service geometry. They are not each a separately removable mechanical simulator. The fan rotates; the belt itself is static geometry. The battery connection is the implemented electrical service interaction.

The padutha now has a small tensioned-membrane solver: seam edges, window borders and a roof-bow row are pinned, while wind produces a damped normal response capped at 6 mm. This models taut fabric, not loose-cloth folding, contact or tearing. The **Rear padutha** button rolls only the rear sheet. Opening the tailgate does not alter the curtain state.

The yard includes a new veranda workshop with curved roof tiles, laterite boundaries, broadleaf trees, palms, grass, ferns and flowers. Core workshop/bench/tree obstacles match simulator collision shapes. Dense foliage is decorative. The cross-axle humps are at x ≈ 20–22, z ≈ 6–8.

## Comparison and limits

This is a vehicle comparison scene, not the full life-progression game. There is no seated animated person, full workshop disassembly, repair economy, trailer interaction, full loose-cloth collision/tearing, tyre sidewall deformation, crash ragdolls or complete long-term world save. The engine and transmission use the original calibrated foundation; it is not an independent scientific physics benchmark against Three.js. The new authored art, native material/lighting/camera treatment and interaction presentation are what this build primarily compares.

Materials intentionally retain a warm stylized realism, rather than photographic textures. The scene is inspired by the attachment's art direction and is not a copy of its Japanese village. The vehicle is a **CJ-derived Mahindra utility-body Kerala estate interpretation**, not a chassis-number-exact restoration. The real reference vehicle has aftermarket changes; these were not treated as universal factory specifications.

Local progress autosaves beside the project in **jeep-progress.json** and restores with the engine safely off. It retains the documented prototype's location, fuel, charge, wear and mileage subset. Body configuration is reset on a new session. One interactive window is recommended per project, because local save files are shared within that project.

## Files

- **project.godot**, **Launch.command** — play the scene.
- **assets/monsoon-jeep.glb** — complete articulated game model.
- **source/monsoon-jeep.blend** — editable, separated source model.
- **source/build_jeep.py**, **source/coachwork.py** and **source/assembly_fit.py**, **source/front_fit.py**, **source/stance_fit.py**, **source/reference_details.py**, **source/vent_fit.py** — rebuild the chassis and reference-led curved bodywork in Blender; **source/optimize_export.py** batches it for runtime. Build then optimize to reproduce the GLB.
- **source/simulation/** — isolated copy of the existing simulator with the new geometry dimensions; original repository untouched.
- **bridge/** — standalone simulator bundle and its adapter source. **reference-shake.mjs** packages the existing Three.js presentation math, not the old Jeep mesh.
- **hero.png**, **engine-bay.png**, **doors-and-padutha.png**, **monsoon.png**, **fuel-cap.png**, **side-exhaust.png** — actual Godot viewport captures.
- **docs/REFERENCES.md** — historical/design references and provenance.

## Verification

Run `python3 tests/body_fit.py`, `python3 tests/proportions.py`, `python3 tests/asset_contract.py` and `node --test tests/mechanics.test.mjs` from the project folder. Native integration: `godot --path . --script res://tests/runtime.gd -- --test-session`; add `--headless` for the control/mechanics-only run. Neutral studio: `godot --path . --script res://tests/studio.gd -- --test-session`. Gallery: `godot --path . --script res://tests/gallery.gd -- --test-session`.

The asset contract checks required pivots/service parts, source provenance and scale. Eight mechanical tests cover starting, battery disconnect/reconnect, door interlocks, real 4×4/hubs, opposite trajectories, vibration/contact data and invalid/stale inputs. The Godot integration checks the actual input path, visible steering/wheel movement, stopping, hinges, canvas modes, battery geometry/circuit and live running-gear geometry. See **docs/VALIDATION.md** for the fresh results and their limits.

The latest [assembly revision](docs/ASSEMBLY-FIT.md) closes the sill/floor joins, increases arch clearance, separates rear lamps from the gate, and fits upright distinct pedals. The dashboard odometer is live and shows tenths of a kilometre. Side-exhaust puffs strengthen during cranking and throttle input.

The latest full reference pass is documented in [REFERENCE-AUDIT.md](docs/REFERENCE-AUDIT.md): fitted cowl/frame, shallower glazing, front-corner bonnet buffers, lower wing-face lamps, rectangular mirrors and closed headlamp-to-wing junctions.

Use **Left cowl vent** / **Right cowl vent** in Service & Body to operate the hinged ventilation flaps. **Roof setup · M** cycles the roof configurations; **Fit/remove doors** removes both complete front-door assemblies. Roof and doors are independent. With roof and doors removed, F2 can fold the windscreen.

## Village driving area and presentation

The expanded 310 × 205 m test area includes a paved return loop, laterite hill lane and rough muddy branch. Start at the workshop and follow the signs. See [test-area guide](docs/TEST-AREA.md). Recorded generic diesel loops replace the sine-wave engine buzz; F8 toggles audio. Sources and processing: [audio credits](assets/audio/SOURCES.md). Mirrors use live planar reflections with reduced vibration; exhaust disperses in world space from the side pipe.

Collision particles now use the resolved contact point and normal: speed-scaled dust/grit, trunk flakes, and newly broken glass fragments with a recorded breaking sound. Debris has gravity and terrain bounce, then fades. [Collision effect preview](collision-impact-preview.mp4).

## Configurable human prototype

Open **humans/Launch Human Studio.command** for the separate adult character studio. Body proportions, limb lengths, skin depth, hair, maturity and clothing tint are configurable, with four presets, saved profiles and an idle/walk preview. See **humans/README.md** and **humans/VALIDATION.md**. This preview is not yet a seated Jeep driver.
