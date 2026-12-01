# Occupants and interaction feedback · 27 November 2026

[Watch the 64-second native playthrough](playthrough.mp4). The recording includes the real game audio, individual door/bonnet/gate highlights, supported boarding, glow/crank/running messages, reverse and forward driving, steering regrips, bonnet handling, independent rear padutha rolling, and rear-bench access. Free-look input is locked for a reproducible review camera; movement and vehicle controls still use the live controller and mechanical bridge.

The original human research meshes and garment caches were preserved. This revision uses authored vehicle-specific paths, anatomical limb targeting and a bounded runtime garment fit. It is an interaction prototype, not general cloth collision or a mocap recording.

## Verified behavior

- Four real seats: driver, front passenger and two inward-facing rear benches. Riders cannot feed pedals or ignition. Rear access requires the opened gate, rolled rear curtain and an unoccupied footwell; it leaves the gate independently open.
- Separate pelvis, support-hand and foot paths through the step/sill. The approach capsule is checked before authored boarding disables walking collision. Blocked exits remain seated.
- Full-weight front-door rail contacts reach the real rail; the rear Chair pose retains roof clearance. Removed soft doors do not trigger a reach for invisible handles.
- Planted steering grips follow the exact interpolated wheel angle used for rendering. Regrips move away from the rim; ignition reaches under the wheel with the near hand.
- Fifteen live service actions completed with loaded grips at their mechanical commit. The maximum fully loaded-frame hand error was 32.3 mm against a 45 mm reach criterion; commit errors were below 0.001 mm. These are skeleton/contact measurements, not proof of every skin/cloth triangle's clearance.
- Canvas hand targets move continuously from strap to hem to roll/fastening, at up to 2.09 m/s in the sampled choreography. Lean and crouch ease back to neutral.
- Selected objects use cached mesh highlights. Doors, bonnet, cap, hubs, curtains, seats, loading floor/cargo and paint panels all have specific cues. Transparent glazing stays clear.
- Automatic shifting defaults on. D/N/R, persistent ignition states and transfer guidance remain visible. Alt gives pointer control to the native buttons. Signed-speed guards cover direction changes through neutral and manual keys. Catching the diesel preserves the displayed range.

## Evidence

[validation.json](validation.json) indexes the unit and live integration logs, independent review closure, measurements and limits. [unit-results.json](unit-results.json), [boarding-contact-metrics.json](boarding-contact-metrics.json) and [service-contact-metrics.json](service-contact-metrics.json) retain the measured results.

[performance.json](performance.json) contains separate capture-free native samples at 1440 × 900 on the Apple M3 Pro: 59.8 FPS walking, 59.7 chase driving, 59.8 interior driving, 55.7 rainy interior and 59.0 rainy walking. Video frame capture is not an FPS benchmark.

Key frames include [door highlight](highlight-driver-door.png), [bonnet highlight](highlight-bonnet.png), [cranking](hud-cranking.png), [reverse controls](hud-reverse.png), [driver step](driver-step.png), [inner door rail](driver-settle.png), [rear bench](rear-left-seated.png), and the canvas [reach](canvas-reach.jpg), [hem](canvas-hem.jpg), [roll](canvas-roll.jpg) and [secure](canvas-secure.jpg) phases.

The saved-position safety/delivery scenarios create temporary save files and must run without `--test-session`; that flag deliberately bypasses saved state. Ordinary driving/review tests use `--test-session` and never write the user's adventure progress. The corrected game was reopened through its normal launcher after verification.
