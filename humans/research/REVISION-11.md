# Reference and coverage correction

Observed in supplied video: open wrap lifts away at hip, front/thigh remains exposed after landing, twisted shirt sleeves/torso, frog-like vault crossover. Supplied seated reference has knees open, crossed shins, feet tucked back beneath opposite legs and hands supported on knees.

Failing reproductions: reference_seated_pose.py detects forward toes/hovering hands. waist_coverage.py detects 29 missing rays in Chair-folded, 10 in Vault-long and 62 in Vault-folded at neutral endpoints. Existing temporal continuity checks cannot detect these openings.

Design: retain one visible front overlap and kara; add a hidden circumferential support under the overlap to approximate secured tuck/friction. Use pose-following thigh/calf guide targets with weak distributed cloth pins, stronger returned-hem/front tuck restraint, body/self/support collision, free fine cloth response. This is a game cloth constraint, not a claim that mundus are sewn tubes. Preserve original revision 10 caches until pilot comparison. Correct feet, hands and arm twist independently, then rebake against final poses. Validate actual rendered triangles, supported contacts, continuous motion and native all-angle playback; never use skin deletion to conceal failure.

Rejected approaches and evidence:
- Unrestricted secured wrap still slipped beneath seated legs and remained rolled up after vault. Not accepted.
- Nearest-surface projection produced 0.3–0.6 m frame jumps; rejected.
- A narrow sigmoid rail assignment placed front support centers beyond their cloth points, reversing the outward direction. `support_parameterization.py` reproduces the actual x=.059 / knee-halfwidth=.146 failure. Linear broad garment weights preserve the outward direction.
- Stable continuous cage uses neutral draped geometry, geometric rail sorting, skin cross-section support, gravity-aware frames and a bounded six-mm offline wrinkle residual. This is constrained game cloth, not unrestricted simulation.
- Neutral waist coverage now passes, but the all-layer/visible surface audit still finds intersections. Do not claim collision-free clothing.
- The initial seated coverage test only checked thigh/knee points. It missed the exposed shins visible in the user screenshot. Expanded full-length tests include crossed calf/shin segments; a full-length hem must face down, not point outward with the shins.

Additional anatomy finding: fixed-radius shin checks were insufficient. The actual skinned calf triangles intersected 47 edges in revision 10 and 24 in the first altered pose. `crossed_shin_clearance.py` now audits the actual left/right calf skin surfaces, reporting centerline distance only as a diagnostic. Latest target moves the rear ankle back under the opposite leg (Y=-.24) and the front ankle forward (Y=-.48), both near-ground heights; hands follow solved knees. Await skin intersection validation before accepting that pose.

Current pipeline: authored pose -> export actor -> secured physical wrinkle bank (existing caches) -> `retain_wrap_support.py` continuous skin-supported cage. `support_seated_drape.py`, nearest-surface support variants and `resolve_wardrobe_contacts.py` are rejected experiments. The contact repair exceeded its six-cm bound and refused to write a result. Do not run it as an accepted finishing step. The continuous cage uses measured skin cross sections and bounded fine wrinkle motion; it must not be described as full physical cloth.

Coverage tests now compare fabric versus skin along the game-camera rays, not just vertical rays. A vertical ray can hit cloth floating above a still-visible shin. Full-length Floor has gravity-oriented lower hem (support revision 9); other profiles currently use support revision 8. After changing Floor source poses, regenerate its cage and re-export the actor before final review.

Anatomy validation: old revision-10 calf meshes had 47 intersecting skin edges. Intermediate changes still had 24. The final fore/aft shin separation (rear ankle Y=-.24, front Y=-.48, both near-ground; front foot yaw turns back) produces zero tested calf-skin intersections, with centerline minimum .119706 m. Hands target solved knees + .12 m for cloth/palm allowance. The pose is not accepted merely on calf-axis spacing; the actual skin geometry test now passes. Regenerate Floor support and GLB for this pose; previous cached renders are stale.

## 2026-11-26 — seated drape isolation

User approved a static chamram drape first, then a slow transition, with explicit regression requirements for inflation/bulging, sideways folds, hand intersections, waist attachment and exposed legs. Existing `assets/wardrobe` profiles have not been replaced during this experiment.

Observed in the fresh native render: the old guide curls upward above the crossed shins. Its 14-profile timing/finite/continuity matrix passes; that does not imply coverage. The experimental weak-guided physics cache also fails seated coverage.

`source/authored_seated_drape.py` writes only `assets/drape-pilots`. Its initial heightfield variant improved settled coverage, but ray-hit discontinuities generated 0.32–0.42 m single-frame jumps. Rejected. A bridging support envelope reduces that jump to 0.133 m, but remains rejected: whole-action audit reports visible intersections and the lowered/crouching pose forms an unacceptable shell. It is not a production animation solution.

`source/relax_seated_drape.py` isolates only the final seated pose, with anatomical waist anchors, a separate falling hem, actual body/ground collision and cotton settling. It writes only `assets/static-pilots`. Static outputs require independent coverage, triangle contact and visual review before acceptance. They do not establish a working standing-to-sitting animation.

Review flags `--drape-pilot`, `--physics-pilot`, `--static-drape` select separate candidates. Static mode locks pose playback. `--review-detail --closeup` captures closer front/side/back views. Candidate screenshot names are distinct from normal wardrobe captures.

Rendering correction: stage top moved from +3 mm to zero to remove its coplanarity with the thin mat. Optional physical-distance hem border prevents the last stretched cloth row from becoming a broad coloured stripe; legacy profiles keep their original material behaviour.

Fresh native verification: 8,120 source-to-runtime joint comparisons passed; maximum position discrepancy 0.00000714 m. This verifies pose import, not cloth coverage or quality.

### Static milestone result (not animated wardrobe replacement)

The physical tube/layer relaxation and corrected-mass force-solver candidates were rejected: cloth still displaced upwards or the compressed rest pattern became numerically unstable. Correcting mass alone did not fix garment construction. The original 0.12 kg setting is per vertex, confirmed by Blender RNA and `source/blender/blenkernel/intern/cloth.cc`; 3,977 such vertices represented roughly 477 kg. This finding is retained independently of artistic acceptance.

The retained static prototype uses `seated_pattern.py` for one continuous open sheet and `project_tailored_wrap.py` for bounded position constraints. Its rest metric is the authored seated surface plus 2% local ease, **not** a claim of fully simulating an uncut cotton rectangle. The earlier prefix-exec dependency was removed; cache provenance hashes both source files. The refactored output geometry is byte-identical to the independently tested waist-fit output. Inherited anatomical-cage metadata is removed from this new profile.

Correcting the static waist from the low thigh crease to the torso attachment prevents the secured edge intersecting the upper thighs. Local edge contacts and front-overlap ordering are repaired without deleting body triangles. Maximum change from the authored seated surface: 0.0274894 m. Profile bounds: width 0.686608 m, depth 0.836890 m, highest cloth point 0.229469 m. Static shape guards reject offsets above 35 mm or an oversized envelope. The depth includes cloth resting on the mat; it is not a pressurised/inflated volume.

Fresh results:
- `seated_cloth_coverage.py -- --projected`: PASS, native-matching triangles, both thighs/shins and three front/oblique camera rays per shin sample.
- `wardrobe_surface_audit.py -- --projected --render-skin --clip Floor --settled-only`: PASS, zero skin-edge crossings and zero visible crossings at the static pose. This is a cloth-vs-skin test, not an assertion about all shirt or hand contacts.
- `static_drape_integrity.py`: PASS, finite/bounded, unchanged fixed-pose cache, accurate source/motion digests.
- `open_wrap_topology.py --projected`: PASS.
- `static_drape_controls.gd -- --projected`: red garment-switch mismatch reproduced, then PASS after fixing the locked body phase.
- Normal `wardrobe_controls.gd`: PASS across all 14 combinations after preview controls were added.
- Native detail captures: front, oblique, both sides, back, above. Material front overlap no longer shows the coplanar striping seen in the earlier candidate.

Launch the isolated fixed-pose review with `Preview seated drape.command`. The standard wardrobe caches remain untouched by these experiments. Do not copy this fixed cloth cache into an animated profile: the standing-to-sitting transition, other motions, folded state, remaining hand hover and shirt-shoulder clipping are still unresolved.

## Recorded seated contact candidate, November 26

A separate `Preview captured seated pose.command` opens the IZTECH-derived static candidate. The original preview launcher remains unchanged. Both garment states select their own baked static actor and cloth; no fallback to the legacy folded animation is permitted. This is not a repaired standing-to-sitting transition.

Source: IZTECH CLS / Aperta 252313, CC BY 4.0. See CLS-ATTRIBUTION.md. Source BVH rotation handling was checked against Blender's importer. Actor-specific knee-plane and ankle adjustments remove cross-leg skin intersections while retaining captured global foot rotations. Hands and garments are authored contact fits.

Validated: calf skin intersections zero; full and folded thigh coverage and full shin coverage pass; rendered triangle-edge surface audit has zero *visible* crossings in both profiles (87 / 80 internal or occluded crossings respectively); supported palm and hand clearance checks pass; static cache finiteness, constant frames and size guards pass. Native actor/cloth source markers, garment switching, all six shirt variants and restoration to normal motion pass. The normal wardrobe controls also pass all 14 combinations.

Native front, three-quarter and side review confirms removal of the exposed knee patch. It does not establish reference-perfect cloth: folded hem edges remain rough, shirt creases still stretch, the pose is asymmetrical, and cloth silhouette/fold fidelity needs further artistic fitting. Do not represent the candidate as a completed configurable wardrobe or animated cloth simulation. Rejected intermediate candidates included knee crossings, floating or intersecting fingers, excess corrections and source/proxy silhouette mismatches; none were promoted to the default launcher.

### Rejected after low-angle user review

The captured seated candidate is **not accepted**. User review showed apparent suspension above the mat and exposed upper thighs beneath the folded hem. New diagnostics confirm the selected gluteal region begins about 35.5 mm above the mat; the global lowest body vertex is near a foot, so global minimum alignment does not establish seated support. New low-camera coverage checks find 100 exposed upper-thigh samples in the folded state, despite the earlier top-view and crossing checks passing. Those prior checks were insufficient for acceptance.

`tests/seated_support_contact.py` and `tests/seated_low_view_coverage.py` reproduce these problems. `source/fit_seated_floor_support.py` produces only an isolated diagnostic candidate, not a runtime change. No floor-support adjustment has been integrated and the user's preview has not been silently replaced. Seated support, leg contacts and cloth coverage need a coupled correction; independently lowering the pelvis must not be promoted without repeating all leg-intersection checks.

### Seated support correction — static review 12

The floor fit now couples gluteal contact with full left/right leg skin clearance. A 30.4 mm pelvic descent establishes a support patch; ankle targets remain fixed during this step and a small knee-plane correction retains zero measured cross-leg intersections. Final selected seat vertices lie approximately 5.4–11.9 mm above world zero, against the 7 mm mat top, replacing the previous 35.5 mm minimum seat gap. The folded hem is fitted down around the seated thighs rather than to the raised hem height of a standing folded garment. The original full mesh remains intact.

Regression evidence: `seated_support_contact.py` passes; `seated_low_view_coverage.py` changes from 100 exposed folded upper-thigh samples to zero (163 target-visible samples in each profile); `crossed_shin_clearance.py --supported` has zero crossings; `wardrobe_surface_audit.py --captured --settled-only --render-skin` has zero visible crossings in both states; original thigh/shin coverage and bounded palm/cache checks pass. Native matching actors and wardrobe controls pass. Native side and horizontal low-side review shows the cloth meeting the mat with no exposed thighs. An initial low-camera framing was discarded because the foreground platform obscured the relevant area; final low reviews use horizontal cameras outside the platform footprint.

This does not establish a correct dynamic sit/rise or reference-perfect folded construction. The held pose is the scope of this correction. Existing main motion and original preview assets remain separate.

## Motion transitions — prototype 13

`Preview smooth motions.command` opens `--transitions` on an isolated `transition-actor.glb`. Normal and corrected static previews remain available. One shared skeleton contains the seven existing actions and the two corrected seated holds. Action boundaries interpolate bone transforms with a quintic ease; no body opacity crossfade is used. World horizontal pelvis position is retained when adopting a new clip. Standing is the connecting state for unrelated actions. Walk/jog switch at matched cycle phase. Chair entry holds at its seated review phase, and exit plays the remaining rise before walking. Floor entry uses the authored descent, blends into the corrected hold, and exits through the reversed descent. Jump/vault finish and recover to standing; the old vault's bent-arm last frame is no longer left as idle.

Both cloth endpoints use the same transition clock. Different cache row counts and open/split wrap layouts are resampled at boundaries; cached textures are retained for reuse. Floor-route cloth is a separate lower-body-only guided envelope that excludes arm/hand contacts, addressing the old cache's cloth rising around the upper body. This remains an approximate drape, not validated physical cloth. The source motion, foot planting, intermediate garment fit and shirt deformation are still research quality; passing boundary continuity does not establish reference-perfect natural motion.

During routes, Space/Play pauses or resumes. Further action choices are queued until the current route reaches a safe boundary. Seated holds have a Stand up button. Garment changes preserve phase, actor/cloth offset and camera. Props remain at the previous action's world location when returning to neutral. The transition studio uses a flat ground at zero so travelling vaults do not leave a raised display plinth and appear to hover.

Validation: motion_transition_routes.gd; motion_transition_runtime.gd (full-length and folded, all seven actions, moving gait phases and walking after vault travel); motion_transition_controls.gd (pause/resume, queued request, travelling action recovery, wardrobe offset/camera and flat ground). No immediate body-pose displacement was detected on action selection; tested boundary joint steps stayed below 2 mm. Native side samples cover floor entry, floor exit to walking and vault recovery. The existing 14 wardrobe controls and corrected static preview controls also pass. Some source motions and cloth still need further artistic/physical refinement; this is a prototype mode, not a completed animation system.
