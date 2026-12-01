# Kerala village test loop

The workshop remains the starting point. Follow the dark paved road to drive the return loop. The reddish branch reaches a gentle hill; the darker brown branch is a rough monsoon track. Rain (`T`) lowers grip and makes the surfaces wet. Rain follows the Jeep across the expanded area.

The drivable map spans 310 × 205 metres. The road loop is about half a kilometre. Both rendering and wheel physics use the same route and elevation data. The middle laterite lane and muddy branch reconnect with the paved loop. Signs identify the branches. Solid building parts, trunks, sign posts and workshop furniture register collision proxies from their rendered positions. Grass, flowers and leaf meshes remain non-solid. Impacts play a speed-scaled sound and a brief body shudder.

Use `J` while stopped to shift the transfer case and `Y` to lock the front hubs. `W/S` accelerate/brake, `A/D` steer, `E/Q` change gears and Space operates the handbrake. `V` cycles cameras; drag/scroll adjusts the exterior view. `F8` mutes or restores sound.

Audio uses cleaned generic diesel field recordings and short designed mechanical cues. It approximates this Jeep; it is not an exact recording of a 1980 Mahindra engine. Source licences and processing are in `assets/audio/SOURCES.md`.

Mirrors render live reflected views and retain a small engine tremor. Exhaust is faint at warm idle and briefly stronger on starting or a rapid throttle increase. It disperses from the pipe and remains behind as the vehicle moves.

Painted panels now deform and scuff at recorded impact points. The windscreen shows cracks or a broken opening, mirrors lose broken glazing and damaged lamps darken. Detached joints, full part separation, visible puncture deformation, fires and explosions remain unimplemented.

If the Jeep is damaged or stuck, **Backspace / Recover Jeep** (F9 is also bound) returns it to the workshop and repairs it while retaining earned progress, distance and remaining fuel. The perimeter fence marks a non-damaging test limit. A seized engine requires recovery; heating and cranking will not restart it.

Automatic gearbox is now the default. The left selector switches between Automatic and Manual. Drive/Neutral/Reverse buttons set direction; the Jeep must stop before reversing direction. Automatic mode shifts around 2500–3000 rpm according to throttle, with a cooldown to prevent repeated up/down shifts. E/Q selects Manual mode and shifts the gears. The optional Touch driving controls switch shows left/right steering, brake and accelerator pads; touch controls start visible on mobile builds. This is a landscape prototype UI, not a completed mobile port.

Driver-view presentation now interpolates simulation poses and damps cabin roll/heave. The camera tracks its seat-relative position, without adding a speed-dependent camera lag behind the vehicle.

A parking-brake button is available beside the drive controls, so basic driving, stopping, direction selection and recovery can be operated without function keys. The automatic driving test reached gears 1–3 with a maximum of about 3386 rpm during the measured lower-gear run; driver camera offset from its seat target stayed below 3.5 cm, at 72 FPS in that local test.

Impacts now emit contact-point dust, grit/chips and bark-like flakes for trunk hits. Newly broken glass emits shards and a breaking sound. Debris tumbles, bounces on the terrain and fades; wet ground produces less dust. Recent impacts are buffered so the effects survive differences between simulation and display frame rates. The visual effect is bounded to 240 debris pieces and 128 dust puffs.


### All-direction collision damage — 24 November

Collision velocity includes lateral sliding and yaw, with contacts at the front, centre and rear. Scenery carries vertical bounds so high objects clear the bumper and a low overhead beam can strike the roof. The low farm gateway near x85, z43 has 1.65 m clearance; remove the roof and fold the windscreen to clear it.

Bumpers, fenders, grille, bonnet, rear quarters, tailgate, roof canvas and canopy supports can deform at the contact location. Surface normals and scuff shading update with the geometry. Lamp assemblies follow their damaged mounts; failed indicator lenses have broken openings and stop flashing. Broken wheel joints show camber. Repair restores the original geometry and materials.

Verification: all 26 simulation tests, 32 body/reference/exhaust fit checks and three asset checks passed. Native Godot checks passed for front-left, rear, left, right and roof deformation (roughly 19–22 cm at the chosen severe test contacts), changed surface normals, broken lamp material and repair. The earlier native glass and Backspace/F9 recovery checks also passed. Five studio captures record these cases. These remain localized mesh deformation and component failure effects; this is not a full soft-body, falling-object, rollover, tearing or detachable-joint solver.
