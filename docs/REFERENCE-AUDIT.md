# Reference audit and corrections

The cream Jeep front photograph governs the bonnet corners, lower indicators and rectangular mirrors. The earlier side/rear photographs govern the utility-body layout and canvas. These photographs show different trims and modifications; the model is a period-inspired interpretation, not a chassis-number-specific factory reconstruction.

| Reported issue | Cause found | Current correction |
|---|---|---|
| Oversized-looking windscreen | Tall glass opening, thin lower metal rail, frame seated 120 mm too far forward | Outer frame is 1.420 × 0.575 m. Glass is approximately 1.308 × 0.425 m, about 11% shallower than before. The lower metal rail is deeper and the frame sits on the wide rear cowl edge. |
| Block/gap beside bonnet and screen | Firewall wider than the narrowing cowl; mismatched cowl and bonnet profiles | Firewall narrowed to 1.15 m, internal toe panels contained, cowl rebuilt to meet the bonnet and screen seat. |
| Steering arc projecting outside lower screen | Steering assembly retained its old cabin position after the frame datum changed | Wheel moved 100 mm rearward; its normal and column shaft are aligned. A geometry check verifies the upper rim remains behind the screen plane. |
| Bonnet buffers in wrong place | Placement had followed a folded-screen contact test rather than the indicated reference locations | Two moulded, rounded rubber buffers sit near the front corners, about 100 mm behind the leading edge and inset from the shoulders. They are 50 mm across and were moved 45 mm inward per side. |
| Gaps below headlights | Missing returns between the tapered radiator face and the wings | Formed steel radiator-to-wing bridges added on both sides. |
| Indicators too high/unsupported | Lamp cases stood above the wing faces | Cases mount against the downturned faces, with backing plates and screws. Complete assemblies lowered another 15 mm. White parking sections now illuminate with the lights. |
| Wrong mirrors | Small round mirrors on long outward stems | Rounded rectangular 130 × 200 mm housings, reflective rear faces, ball joints, short stems and cowl mounting plates. |
| Tyre position/clearance | Wheel centres matched the axles, but front damper bodies intersected the tyre sweep at lock | Front damper mounts moved inward and given connected mounting brackets. Mesh and simulation wheel centres retain the same 1.30 m track and 2.3114 m wheelbase. |
| Electrical detail | Parking lenses were static; disconnected battery did not stop wiper animation | Selected-side indicators blink; parking sections illuminate; disconnected battery disables lamp emission and stops the wiper motor. |

The current narrow tyre/track setup retains the Three.js mechanical comparison baseline. The modified front-reference photograph has a broader-looking stance; a single perspective photograph does not establish an absolute factory track measurement. Wheel placement has been checked against axle centres and arches, not inferred solely from apparent pixel widths.

## Verification

- Geometry/assembly: 18 body-fit checks, 12 reference-fit checks, 3 asset-contract checks and 3 utility-proportion checks pass.
- Native keyboard integration: manual and assisted starting, W/A/D/S driving, steering-wheel and tyre animation, braking, pedals, body panels, battery cable, suspension and live odometer pass.
- Swept tyre sampling: no sampled candidate-mesh intersections at ±0.45 rad steering and 0/60 mm compression. Before the damper correction this test reported 543 intersecting samples. This is a sampled clearance check, not a continuous collision solver.
- Native wipers: movement and return-to-park pass; blade-plane offset is approximately 6 mm.
- Electrical tests: selected-side blink, off phase, parking lamps and battery isolation pass, including wiper motor isolation.
- Neutral front, perspective, side, bonnet, cowl and headlamp-junction views are supplied for visual review.

Sources: supplied user photographs; [Bestop installation drawing](https://www.kaiserwillys.com/app/themes/kaiserwillys/assets/images/wysiwyg/51402-Install-Guide.pdf) for the CJ3B frame-height class; [CJ3B hood-block reference](https://cj3b.info/RedmondHood.html) for historic block function and placement. These are comparison references, not proof of every Mahindra trim dimension.

The mirrors use a reflective material, not a rear-camera feed. Padutha has bounded taut-sheet motion, not loose-cloth folding/contact/tearing. The drivetrain remains the isolated copy of the original simulation; the original Three.js and earlier Godot projects were not edited.

## Open-body and cowl-vent checks

The cowl ventilation flaps now have independent hinge nodes, operating controls and recessed openings. Native verification confirms left-only operation, both open and complete closure.

The roof-off, doors-removed check reports zero stray mesh samples above the rear cabin. The earlier malformed lines/strip came from rendering roof-header bindings before the first simulator state had applied roof visibility. The vehicle now stays hidden until that initial state is ready, and capture tests wait for readiness. Open doors and removed doors are separate states; removing them hides their complete assemblies. A doorless, roofless Jeep may also fold its screen.

## Rear canvas coverage

Extended the rear canopy assembly 50 mm to cover the fixed rear body corner marked in review. The rear sheet overlaps that corner by 7–16 mm and the roof by 10 mm. The spare tyre retains 20 mm clearance above the curtain hem. Native rear-state verification confirms independent curtain rolling and tailgate operation, with fixed rear lamps. Focused exported-model views: `rear-padutha-side.png` and `rear-padutha-corner.png`.

## Rear flap and side exhaust correction

The rear roll-up now includes only the central 1.13 m flap. The two rear corner canvas strips and upper surround remain fitted when it rolls; removing the roof hides the entire surround. The rolled bundle is narrowed to match that opening. Exported geometry checks cover both rear corners and the header; native checks verify rolled, roof-off and tailgate states.

The exhaust outlet now exits to the right ahead of the rear tyre, at body coordinates (0.78, -0.56, 0.34) m in the Blender authoring axes. The hollow pipe has a 36 mm outside diameter and a 90 mm silencer, replacing the larger rear-of-wheel assembly. This is the requested side-exit configuration; it is not a claim of a factory exhaust specification for every Mahindra variant. The smoke emitter remains attached to the outlet marker.
