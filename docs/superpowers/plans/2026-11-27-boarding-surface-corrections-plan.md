# Boarding and surface correction plan

> Execute the coupled boarding/person/cloth changes inline; use parallel, isolated canvas-motion work and independent surface measurement, followed by independent review. Existing autonomous authorization applies. No Git repository is present.

**Goal:** Implement the user's latest clarified BLUE/LEFT onto peg → upright peg stance → BLUE/LEFT entering the cabin while sitting → RED/RIGHT in last sequence, reverse it for exit, keep the mundu covering the upper body/legs, clear the steering assembly, and eliminate crossed rolling hands.

- [x] Inspect all four recordings, separate supplied reference from defect footage, and measure the rendered skin/garment surfaces.
- [x] Establish a failing actual-triangle steering test and crossed-arm test.
- [x] Establish failing right-foot/seat/trailing-foot ordering and native upper-thigh coverage checks on the existing build.
- [x] Correct anatomical canvas target ordering and verify both flanks/rear at multiple headings.
- [x] Correct driver and mirrored front-passenger support order and knee paths without moving the vehicle fixtures or changing adult proportions.
- [x] Make supported body poses independent of previous animation history and frame timing; translate exit knee poles with the landing offset; independently compare runtime and export skin.
- [x] Apply the latest clarification to BOTH stages: blue foot first onto the peg AND into the cabin; red supports on peg then enters last. Verify RED → GREEN order/support tests against this explicit sequence.
- [x] Clear actual thigh/calf intersections with the doorway quarter/sill and the steering disk during all 181 phases; retain roof clearance, adult proportions, pedal fixtures and final seat positions.
- [ ] Correct folded-mesh binding by actual source height (row24 is hem; row48 returns to waist), and reject any fit that is collision-clear but visibly uncovers the thighs.
- [ ] Correct pose-consistent garment binding and local steering clearance; test actual triangles and normal-depth coverage throughout entry/exit.
- [ ] Inspect continuous native footage and all critical phase/camera samples; measure bulge bounds and avoid hidden-body shortcuts.
- [ ] Run relevant control/seat/service/safety regressions, obtain independent review, update evidence and reopen the live game.

Production scope: `adventure/boarding_motion.gd`, `interactions.gd`, `person_visual.gd`, `cotton_blend.gdshader`, and the isolated `service_motion.gd` hand-order change. New tests and native review evidence live under `adventure/tests` and `adventure/review/interaction-v3`. Frozen human research and vehicle assets remain unchanged.

The integration garment uses offline position textures solved against the complete, actual posed skin and steering assembly. Continue from the valid standing drape through entry, use that settled drape for driver/pedal or passenger support, then reverse through exit. Weld the duplicated wrapped-seam endpoints during every solve/refinement. Validate triangle interiors as well as vertices. Runtime only interpolates the supported textures; there is no per-frame CPU collision solver. Preserve already clear folds and review correction bounds, exterior envelopes and temporal continuity before accepting the bake.

## Knee and hand correction checkpoint

The latest reported backward entry knee is corrected with actor-forward anatomical poles and coordinated foot/pelvis lanes. Both front seats pass 181 sampled phases with no backward knees or crossed ankles; BLUE-first entry and reverse exit are retained. The final controller arm suite passes 156 checks. Current source hashes and native screenshots are recorded in `adventure/review/interaction-v3/validation.json`. Native controller entry/exit playback also passes.

The old boarding cloth cache/export poses are obsolete for these knee trajectories. The original garment remains visibly unfinished, and no supported cloth candidate has been installed. The established seated driver lower-body pose is unchanged and still warrants its own fit review. This checkpoint does not complete the garment tasks above.

## Remaining cloth implementation — corrected knee trajectories

The user authorized completing entry/exit cloth on the corrected natural knees. Baseline GPU coverage fails at driver entry phase .844 and reversed exit, up to 5,971 upper-skin pixels. No supported garment assets are installed. The fallback mixes unrelated Chair geometry and applies a capped leg delta; it cannot follow an asymmetric step without losing the return-edge and lap fit.

- [x] Reproduce current exposure and export all six exact corrected-pose profiles to `/tmp/monsoon-natural-cloth-input` without changing body/vehicle geometry.
- [ ] Study the existing continuous per-femur surface guide on current key poses; measure any hem/waist boundary shortfall before changing its shape.
- [ ] Add failing boundary/coverage and bounded-shape checks; root owns builder/runtime changes, independent validation agent owns new native audit only.
- [ ] Keep the waist on actual torso anchors, preserve both folded plies and welded wrap closure, and extend only measured short boundaries. Do not push a whole body union outward or hide skin.
- [ ] Fit all phases and settled endpoints. Keep entry/exit exact reverse fit where the body streams match; preserve seated/standing handoffs and the existing knee/hand contracts.
- [ ] Review native multi-angle depth-tested coverage, silhouette bounds, wheel contacts and temporal motion, then install accepted assets and reload the live game preserving its save.

Offline textures remain the selected architecture: a bounded, coherent wrap over the actual posed upper legs with free material falling into the unsupported gap, plus torso-bound waist. Generic radial inflation and reusing stale body caches are rejected because they respectively recreate bulging and miss the new trajectories. The existing standalone mundu study and all original GLBs remain untouched.
