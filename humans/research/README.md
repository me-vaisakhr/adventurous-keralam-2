## Smooth action routing — prototype 13

Open `Preview smooth motions.command`. Choose Walk, Jog, Standing, Chair, Floor, Jump or Vault. Seated actions rise before moving to another action; jumps and vaults recover to neutral standing. Chair and floor holds offer **Stand up**. Pause/resume remains available during routes; a new selection is queued while an action finishes.

This preview blends the shared skeleton and garment positions at action boundaries, retains world position and keeps the corrected seated hold available. It is separate from the static review. Motion/garment fitting remains experimental: this adds continuous routing rather than claiming final natural motion, perfect foot planting or physical cloth.

## Seated support correction — static review 12

`Preview captured seated pose.command` now opens the seat-supported static candidate. The pelvis/gluteal contact patch is fitted to the mat while ankle targets are retained and actual leg intersections remain zero. The folded hem drapes around the seated thighs rather than retaining a raised standing-style hem. Low-camera upper-thigh coverage, gluteal contact, visible surface crossings, palm contacts, cache bounds and actor/cloth matching are checked explicitly.

Native side and horizontal low-side views were reviewed after these corrections. This fixes the reported suspension/underside exposure in the held seated pose; shirt deformation, fold fidelity and sit/rise motion remain research work. No body mesh is deleted and no opaque object is inserted beneath the cloth to hide skin.

## Experimental recorded seated pose — not the default preview

`--captured` selects isolated full-length and folded static actors derived from the IZTECH CLS recording. Attribution and modifications are documented in [CLS-ATTRIBUTION.md](CLS-ATTRIBUTION.md). The actor-specific contact fit has zero measured cross-leg skin intersections; each ankle moved approximately 58 mm while captured foot orientations were retained. Palms, shirts and mundu drapes are authored fits, not recorded garment motion.

Open `Preview captured seated pose.command` for the isolated contact-corrected static candidate. Body contact, full/folded coverage, hand clearance, static size guards and rendered visible-crossing audits pass, as do native actor/cloth matching and garment controls. Visual fidelity remains unfinished: the folded hem is rough and shirt creases stretch. The original launcher remains unchanged, and the sit/rise transition is not fixed. Normal motion assets remain separate.

# Kerala character motion study

## Current preview — revision 11 static seated mundu

Open `Preview seated drape.command` for the isolated full-length chamram garment. The preview locks the body to the matching seated pose; Play and the timeline are intentionally disabled. Other motions and the folded wardrobe still use their existing profiles. This is a static drape milestone, **not a fixed standing-to-sitting animation**.

The new profile is a single open sheet with an authored lap/hem, corrected waist height, bounded local cloth settling and ordered front overlap. It uses the original complete body mesh; no skin is deleted to conceal exposure. Static contact corrections stay within 27.5 mm of the authored shape. The renderer also avoids the mat/platform coplanarity and keeps the hem border at a physical width.

Verified for this fixed pose: exact rendered-triangle thigh/shin coverage from front and oblique directions; zero cloth-edge crossings with the actual rendered skin; native front, both sides, rear, oblique and above views; static source/clock/shape integrity; static pose-lock controls. All fourteen normal wardrobe/action control combinations also pass. Existing shoulder-shirt clipping and hovering hand contact still require separate work; moving cloth, folded sitting, chair/jump/vault coverage and reference-perfect folds are not signed off.

Rebuild only this candidate: Blender `source/project_tailored_wrap.py`, which imports `source/seated_pattern.py`. Output stays in `assets/projected-pilots`; it does not replace `assets/wardrobe`. Check `tests/static_drape_integrity.py`, `tests/open_wrap_topology.py --projected`, Blender `tests/seated_cloth_coverage.py -- --projected`, and Blender `tests/wardrobe_surface_audit.py -- --projected --render-skin --clip Floor --settled-only`. Native preview: `study.tscn -- --motion Floor --projected --paused --closeup`.

The sections below are historical build notes. See `REVISION-11.md` for rejected approaches and limitations.


A separate, fixed adult male study in an untucked shirt and mundu. The existing configurable human studio and Jeep scenes are preserved. Launch `open-study.command`, or run Godot with `humans/research/study.tscn` as the scene.

## What this study changes

- Recorded CMU walk and jog replace synthesized gait curves. Full-length mundu walking uses two-bone IK to shorten the measured stride and foot clearance, with a stable forward knee pole. Captured upper-body motion and timing are retained.
- The intact shirt is isolated from the original outfit. Its lower hem is attached to the pelvis instead of the thighs and receives wearing ease. Its existing UVs, collar, buttons and sewn topology are retained. The lower sewn edge is regularized and receives continuous pelvis weighting.
- Fingers use explicitly authored relaxed poses. The source recording does not capture finger articulation.
- Mundu cloth is baked offline against an anatomical pelvis-and-leg collider. Revision 03 replaces the full-length garment with one continuous rectangular sheet, open side edges and a front overlap, following the supplied wearing video. A constrained upper edge approximates the waist tuck/friction beneath the shirt; the free lower sheet remains simulated. The earlier folded cache still uses its original inner-wrap approximation.
- The Jog option uses the verified inner folded cache with the revision 04 front-centred return corrective. The attempted front-gathered replacement failed anatomical contact validation and was rejected. Its source is experimental; run `bake_study.py -- --clip Jog --experimental-folded` only for research. The new long drape moves the overlapping edge toward the front, lowers the full hem and reduces the starting hip volume. Neither garment is claimed to match the references fully.
- Small endpoint drift is removed from the cloth cache, followed by verified anatomical contact cleanup and a smooth tuck corrective measured from the shirt waist. The returned work-fold edge has a bounded tuck corrective; this is not an unconstrained cloth simulation. Cached cloth plays in Godot's vertex shader; there is no runtime cloth solver pause.
- The native review includes orbit, front/side/back views, scrubbing, quarter-speed playback, pause/play and an optional original recorded skeleton overlay.

## Boundaries

This is the first fixed-body motion baseline. The female wardrobe, configurable body sizes, additional gestures and game locomotion are not rebuilt here. The shirt is skinned; the mundu has baked cloth dynamics. Cloth parameters are artist-tuned rather than a calibrated cotton material model. Source skeleton overlay is the unwarped capture and has different proportions from the fitted actor.

## Rebuild

Requires Blender 5.2 with MPFB and its CC0 system assets installed, Godot 4.7, and the selected ASF/AMC recordings in the workspace's `work/humans/research/cmu` directory. See `ATTRIBUTION.md` for sources and terms.

Run the Blender scripts in `source` in this order:

1. `build_actor.py`
2. `prepare_motion.py`
3. `bake_study.py` (or `-- --clip Walk` / `-- --clip Jog` to rebuild one garment)
4. `export_actor.py`
5. `condition_cloth.py`

Then run a Godot editor import and the native review. `source/base-clips.json` preserves the unwarped retargeted data. `source/cache-raw` preserves raw cloth before conditioning. Failed exploratory cloth methods are archived in the workspace's research work directory, outside the game assets.

## Verification

`tests/cache_integrity.py` checks cache dimensions, finite coordinates, frame jumps and loop endpoints. `tests/native_motion.gd` compares all sampled native joint positions to Blender and checks knee and angular continuity. `tests/skinned_soles.gd` checks actual skinned sole positions, walking contact and jogging flight. `review/cloth-integrity.json` records conditioning bounds. Screenshots and full-cycle preview artifacts are kept in `review`, which is excluded from game import.

Numerical checks do not establish visual quality. Review full cycles and front, side and rear views before extending this baseline to other bodies or garments.

## Revision 02 review

Fresh native views are `review/native-0-0-front.png`, `review/native-0-25-side.png` and `review/native-0-50-back.png`. The long cloth still has excess motion-driven bunching at its lower front, and the shirt/clothing layering needs artistic refinement. Recorded motion, skinned soles and cloth cache checks pass; this does not constitute visual acceptance. Existing movie/contact-sheet artifacts predate revision 02.

## Revision 03 — supplied wearing video

The full-length wrap now uses a single connected rectangular grid instead of two disconnected components. A slight initial spiral separates the overlapping layers. The narrow blue border follows the free outer edge and hem. This revision changes the worn garment and its walking cloth; it does not animate the act of putting the garment on. At revision 03 the knee-height fold was still the earlier study; revision 04 adds a front-centred drape corrective over that verified cage.

`tests/wrap_topology.py` checks one component, rectangular boundaries and no closed cylinder seam. Review `review/revision-03-walk.mp4` and the fresh `native-0-*` views for this revision; earlier movies are historical.

Revision 03 review: checked two native walking cycles plus front/side/rear poses. The new sheet holds its front overlap; some lower-edge wrinkling remains during foot swing. This is a visual improvement for comparison, not a claim of a perfect reference match.

## Shirt sleeve options

The shirt selector switches between full sleeves, rolled sleeves below the elbow, and half sleeves above the elbow. These are separate meshes sharing the original torso, collar, placket, UVs and rig. Cut vertices retain interpolated bone weights; new cuff turns have actual geometry. Rolled sleeves are the default. The shirts are skinned, not dynamically simulated cloth. Use `--review-shirts` to capture both new styles in front/side/rear walking and jogging poses; `--short-sleeves` and `--long-sleeves` select startup alternatives.

Rebuilding: `export_actor.py` now creates the sleeve variants using `shirt_variants.py`; run it after `bake_study.py` so all three variants are included in the final GLB.

Rolled cuff refinement: same patterned fabric on the turned cuff, roughly 4 cm doubled band, raised layered lips and slight gathering above the roll. Reference: supplied red-shirt photo (`source/references/mundu-02.png`). Cuff skin weights and unchanged torso are asserted during export; native walking/jogging review saved in `review/shirt-1-*`.

## Revision 04 — front madakku and relaxed walk

The returned folded edge is positioned near the front centre. Its upper return sits outside the shirt hem while the original waist fastening remains underneath. This is an authored drape corrective over the verified simulated inner cloth, with explicit body-envelope and shirt-surface constraints; it is not a newly measured free-cloth simulation. The base is stored in `source/fold-base-verified.bin`. Run `source/front_fold_corrective.py` after `condition_cloth.py`; it is idempotent and preserves the underlying simulated cage. This matches the selected front-tucked style rather than asserting all mundu folds are worn identically.

The walk now retains 90% of the captured fore-aft stride and swing clearance, with original lateral placement. The prior 68% stride and 48% foot-clearance adaptation was overly restrictive. A constant authored spine adjustment reduces sustained trunk lean while preserving cyclic variation; a bounded head adjustment reduces downward gaze. Jogging posture is retained. All cloth must be rebaked when the walk changes. `tests/walk_posture.gd` guards the relaxed walk’s trunk posture; it intentionally failed on the old native model (mean lean 6.83 degrees).

Current rebuild order: bake Walk → export_actor.py (all three shirts) → condition_cloth.py → front_fold_corrective.py → Godot import and native checks. Applying generic conditioning after the front corrective restores the older fold base, so apply the front corrective last.

Revision 04 native verification: trunk lean min/mean/max −0.54 / 2.72 / 5.47 degrees; knee continuity and actual skinned sole checks pass. Front returned edge stays within 0.04 radians of centre, and the returned top is checked outside the shirt. Two complete walking and jogging cycles reviewed in `review/revision-04-preview.mp4`. The fold is a constrained visual prototype; small cloth wrinkles remain.

## Revision 05 — folded shirt boundary

The folded outfit now uses a separately front-tucked shirt for every sleeve style. Its lower front is lifted and moved behind the raised return, with a small amount of wearing ease. The loose sides and back are retained. Selecting Walk restores the regular untucked shirt; selecting the folded Jog switches to its matching front-tucked version.

The raised return has a curved turned top and its carried-up hem border. Its complete upper panel follows an outside-shirt envelope with continuous clearance, rather than a clearance ramp that reached zero through the shirt hem. The hidden original fastening is fitted using the actual top/bottom cloth waist rows, not a pelvis-height threshold that missed the intersecting rows.

`tests/fold_shirt_intersections.py` checks all folded mesh edges against the animated shirt across all 49 frames; the final result is zero intersections. Cache stability and loop checks pass. Native views for both sleeve variants and both cycles are in `review/shirt-*`. This is a constrained garment prototype; matching all the soft gathering in the reference remains an artistic limitation.

## Reference review: circumferential ring rejected

The revision 06 returned-hem ring was rejected because it reads as a padded waist band, unlike the supplied folded-mundu references. Its helper is no longer invoked. Experimental code/cache is archived in `work/humans/research/rejected-waist-ring`. The earlier front drape is restored as an unfinished baseline. See `source/references/fold-reference-comparison.md` for the visible shape requirements; do not claim the folded garment is finished based only on contact tests.

## Current revision 07 — front drape study, under review

The current folded assets have separate loose-pouch and gathered-front options, plus a neutral Standing inspection pose. These are authored front panels over the moving support cage. They are not a complete cloth solver or a reconstruction of the dressing motion. Standing is the default native view; use `--jog` for movement.

The initial experiment incorrectly fitted cloth against the hands. The current builder uses the anatomical lower-garment collider, excluding the arms and hands. Both standing variants pass hand-surface clearance checks (minimum 89 mm and 103 mm), and the native standing render was inspected. This does not prove moving hand clearance.

Current checks: both variant caches pass continuity/finite-value tests, and all three native animations match exported joint positions. The moving folded-cloth/shirt intersection check currently FAILS (812 crossed edges in the loose-pouch Jog cache). The fold is unfinished and must not be described as collision-free or reference-matched.

For this revision, export `export_actor.py`, then generate `build_draped_fold.py`, then import in Godot. Do not apply the older `front_fold_corrective.py` or generic conditioning after the new builder; those would replace the new folded assets. Earlier revision instructions/results above are historical.

## Revision 08 — front border and leg contacts

The folded front panel now samples the actual supporting cloth surface at its height. Nearest-ring sampling could hide the kara behind a protruding fold. A narrow final overlap fit keeps its free edge outside the support; its authored angle remains 0.025 radians (about 1.4 degrees) from the pelvis front.

`repair_surface_contacts.py` resolves local vertex and rendered-edge contacts against the lower anatomical collider, including diagonal triangle edges. This avoids the excessive hem expansion of a pelvis-centred radial envelope. The largest local correction is 28.3 mm for Walk and 13.6 mm for Jog. `fit_front_kara.py` follows that repair to establish the visible overlap.

Rebuild folded drapes: `build_draped_fold.py -- --no-renders` → `repair_surface_contacts.py` → `fit_front_kara.py` → native review. The builder refreshes its pre-repair inputs in `source/pre-surface-repair`. If rebuilding Walk, refresh its corresponding pre-repair binary after conditioning too. Do not apply the legacy front corrective afterward.

Verified: every cached pose (excluding identical repeated endpoints) has zero sampled cloth-edge crossings with the lower collider, including rendered diagonals; zero buried free-border vertex samples; both folded styles pass cache/loop continuity; standing hand-clearance passes. Native front/side/rear review was rendered for Walk and Jog. These checks do not establish continuous-time contact or reference-perfect folds. The folded shirt-surface intersection check still fails; that separate limitation remains unresolved. The reopened app is titled “Cloth contact study 08”, with Jog paused and skeleton overlay off.

## Revision 09 — motion expansion

Walking and jogging keep their accepted revision 08 cloth caches. The arms receive a length-preserving 35 mm outward wrist target adjustment, retaining recorded swing and wrist orientation. Walking head orientation uses a periodic nine-tap filter; the measured peak angular acceleration drops from 0.967 to 0.366 degrees per frame squared. The native exported joints match Blender to within 0.008 mm over 7,592 comparisons.

Four new motion-menu options: Chair (recorded sit/get-up), Floor (authored cross-legged sit/hold/rise), Jump (recorded takeoff/flight/landing), and Table (authored low safety vault). Chair and Jump use CMU 143_18 and 143_06 with anatomical segment retargeting. Floor/Vault are explicitly authored, not mocap. New actions play once, hold their endpoint, and offer Replay. Selecting an action starts playback. Chair, mat and table are visible support props; this is a motion study, not a dynamic gameplay obstacle controller.

New action clothing is a motion-specific drape approximation with offline anatomy/support correction and temporal filtering. Its waist follows the pelvis while lower sections follow the thighs. The vault uses a shorter open work fold to avoid stretching a closed cloth ring across widely separated knees. It is not runtime cloth physics or production-quality acrobatic clothing; local shape, self-contact and shirt layering still need refinement. The earlier shirt-intersection limitation is not resolved by this revision.

Verification: `tests/motion_expansion.py`, `tests/activity_contacts.py`, `tests/cache_integrity.py`, and native `tests/native_motion.gd` pass. Tests cover captured swing/head continuity, crossed ankles/open knees, actual skinned-ground clearance, jump flight, and the planted vault wrist. Numerical contact tests do not establish complete cloth-triangle/prop collision or reference-perfect animation. Native front/side key poses were reviewed for all four actions. `review/walk-09.mp4` is a 100-frame native walking playback at 30 fps. Historical `action-Chair-64-*` images are stale; current seated review uses phase 66.

Rebuild activities: `source/build_activities.py` → `source/export_actor.py` and `source/bake_activity_cloth.py` → Godot editor import. `bake_activity_cloth.py -- --clip Vault` rebuilds that garment alone. Existing locomotion baking/conditioning scripts now exclude the new one-shot activities, avoiding accidental loop closure. The fixed male study still has long, rolled and half-sleeve shirts; female/configurable-body work is separate.

## Revision 10 — independent wardrobe and corrected action retargeting

The garment selector now offers full length and folded for every motion, independently of the action. Switching clothing preserves the playback phase, pause state and camera zoom. Accepted baseline Walk-long, Jog-folded and Standing-folded caches remain; eleven additional profiles use offline Blender cloth dynamics with body, self, floor and support collisions. This replaces revision 09's action lofts. Playback uses cached cloth, not runtime simulation.

Chair/Jump neutral clavicle calibration and foot orientation were corrected, with a neutral recovery tail. Floor/Vault now solve per-frame task-space targets rather than blending solved poses. Floor holds a crossed-leg seat; Vault specifies a supporting palm and opposite foot with the other leg passing through. Continuous bend-plane orientations remove the observed joint flips. These authored actions remain choreography studies, not motion capture or a gameplay parkour controller.

Rebuild: `build_activities.py` (or `rebuild_one_activity.py -- --clip Floor|Vault`) → `export_actor.py` → `simulate_wardrobe.py -- --clip LABEL --garment long|folded` for affected profiles → `finish_wardrobe_waist.py` → Godot import. The waist finisher is idempotent from `source/wardrobe-raw`; it conditions hidden attachment corrections separately from the free simulated cloth. Do not run the old `bake_activity_cloth.py` over these profiles.

Checks: `action_recovery.py`, `action_joint_continuity.py`, `activity_contacts.py`, `wardrobe_matrix.py`, native `native_motion.gd` and `wardrobe_controls.gd`. Native review: `study.tscn -- --review-wardrobe`. The wardrobe matrix covers all fourteen combinations and verifies motion digests, clock/geometry dimensions and temporal continuity. Native joint comparison covers 8,120 samples. These checks do not establish complete triangle collision, realistic cloth in every pose or artistic acceptance. Shirt layering, deep-fold contacts and the authored vault still need refinement; historical shirt-intersection failures are not claimed resolved.

### Contact correction preview (26 November)

`Preview contact-tested jogging.command` enables accepted standing-long and jogging-long cloth caches with the existing transition actor. The original preview remains available. These caches use offline actual-body cloth simulation; the jogging cache also has a periodic endpoint/contact repair (maximum correction 24 mm). The rendered-skin edge audit found zero visible crossings at all 97 integer/half-frame jogging samples and all three standing samples. Jog cache endpoints are identical; cache size, finite coordinates, temporal step and surface-area guards pass. This is sampled evidence, not a guarantee for arbitrary blend poses or configurable bodies. All action routes also pass the native routing regression with this flag.

The corrected vault motion and both new vault cloth trials remain experimental and are **not selected** by this preview. Both cloth trials still fail the visible-skin audit and show hip bunching. The experimental motion has a marginal 3.02 mm thumb/table intrusion at one interpolated pose. `validated_contacts` gates candidate profiles; neither rejected vault profile is accepted. Do not claim the whole wardrobe or vault is fixed. Experimental actor/motion selection requires the separate `--experimental-vault` flag; reviewing rejected cloth additionally requires `--review-unvalidated`.

### Reference poses 15: stance and articulated hands

`Preview reference poses.command` opens the accepted standing update. The menu offers relaxed hands, arms crossed and a six-second open/close hand study. Gesture changes blend smoothly and do not modify the leg pose. Hands/Body camera buttons make articulation inspectable.

The crossed pose now uses lower forearms, one hand supported near the opposite upper arm and one partly tucked beneath it. The stance uses a small pelvic tilt, planted soles and unequal knee flexion rather than the old locked symmetrical stance. The long wrap and both folded variants were locally refitted; the largest correction was 23.2 mm, with less than 0.3% surface-area growth. All four profile/variant checks returned zero skin-edge crossings at the integer and midpoint samples. This is a fixed-body authored study, not a complete garment/body customization system.

Rig audit: all 30 finger/thumb joints have deforming skin weights. Native articulation tests confirm all 30 move usefully during open/close, no leg/waist transforms change during a gesture, and finger changes remain smooth. Static arm/hand poses were insufficient even though the rig was functional; the original photo preview with spread fingers and diagonal crossed forearms was rejected.

The vault is still separate from this accepted update. Body/table clearance, foot support, finger/table clearance, cloth coverage and visual drape must pass together. The rejected guided-wrap ribbons and the earlier cloth trials must not be enabled as finished content. The latest cloth experiment uses directly evaluated skin-triangle anchors, explicit thin-layer spacing, no pressure, and a total garment mass divided over the vertices. Blender's mass setting is per vertex; the old trial treated it incorrectly as a total mass.

### Reference poses 16: crossed-hand surface correction

Supersedes the revision 15 crossed-hand fit: the earlier nearest-arm contact test missed hand/forearm and thumb/index intersections. The corrected pose keeps the support elbow fixed, uses softly curled fingers and opposed thumbs, and fits each hand near the opposite sleeve. Actual sleeve clearances are approximately 6.1 mm and 3.3 mm. Hands are fitted to garment surfaces rather than to bare skin underneath the cuff.

Relaxed/crossed switching uses an authored staggered approach and its reverse. Wrists follow the forearms; thumbs take an outward clearance arc before fingers curl. Native playback samples this path rather than blending the two endpoint poses directly. The source tests check all 81 authored poses and 80 halfway poses against opposite arms, all three sleeve styles and finger pairs within each hand: zero detected intersections. Native endpoint, joint-step and unchanged-leg tests pass; all 30 finger joints still animate in the existing hand study. Front, side, three-quarter and intermediate native renders were inspected. These checks cover this fixed body and this crossing path, not every action or a configurable wardrobe. The vault remains unaccepted.

Hand-only rebuild in Blender: `refine_crossed_hands.py` → `build_crossed_transition.py` → `export_transition_actor.py -- --gestures-only` → Godot editor import. The fit uses `source/crossed-fit-input.json` to avoid cumulative pose drift. Regressions: `crossed_surface_contacts.py -- --transition`, `standing_reference_contacts.py`, `crossed_transition_native.gd`, `finger_motion_native.gd`. The source fit refuses to export unresolved hand/finger intersections or a floating hand. `review/crossed-hand-contact-review.json` records the checked asset hashes.

### Facial presence 17

`Preview facial presence.command` opens the separate `transition-actor-face.glb` with a Face closeup and an Alive face comparison toggle. Version 16's accepted actor and launcher remain available. The original game rig had no eye/lid bones or facial shapes. The new actor exports four body shapes (separate eyelid closures, soft brows and mouth corners), a matching eyebrow-card shape, and four coordinated eyeball-gaze shapes. Installed MPFB expression units are interpolated for the existing actor and converted from MakeHuman units/axes. Their source hashes are recorded in `review/facial-shape-audit.json`.

`facial_presence.gd` supplies finite blinks at irregular 2.8–5.6 second intervals, small gaze settling, and restrained brow/lip motion. It does not drive head bob, speech or jaw opening. The controller binds when the actor changes and remains active while body playback is paused. The 30-second native test produced seven complete blinks. Closure testing covered all 18 central eye samples with the final combined expression. Facial shapes have zero displacement below the face; exported neutral geometry matches all ten accepted mesh components within a two-micrometre floating-point tolerance. Native hand-transition, facial lifecycle and toggle-reset checks pass. Native open/closed-eye, gaze and original-expression front/three-quarter renders were inspected.

Rebuild: `export_transition_actor.py -- --gestures-only --facial-presence` in Blender, followed by Godot editor import. Checks: `facial_shapes_geometry.py`, `facial_neutral_geometry.py`, `facial_presence_native.gd`, `facial_lifecycle_native.gd`, plus the existing hand regression. This is a fixed-body facial idle prototype, not a complete expression/performance or lip-sync system.


## Mundu dressing 21 — nested front tuck

`Preview corrected mundu folding.command` opens the current Fold action. The original waist stays beneath the shirt; the lifted bordered edge turns over a thin rounded lip into the doubled front fold outside it. Returned leaves have reversed radial order, and a shared body fitting surface preserves their separation through the sweep. The right hand carries the broad front sweep; the left hand takes the bordered free tip while the right retains support. Unfold withdraws and straightens the tip before releasing the inner and outer leaves. Wear / Fold / Unfold default rates remain 1.4 / 1.0 / 1.5.

The final front chart passes 704 exact native-triangle self-intersection checks through the entire Fold and Unfold, including half frames. The front contact audit covers 239 poses with zero torso, underlayer or shirt intersections across all three shirt variants. The final hand-to-hand audit covers 101 actual-mesh poses. Twelve-view seam coverage uses 5 mm height samples around the waist and 2 cm lateral samples: 283,962 rays pass with no exposed body samples. Garment temporal, grip, foot-pin and silhouette bounds pass. Native Godot checks 636 hand holds, 15 foot contacts, shirt morphs, clocks and queued actions. Geometry is retained; no skin is hidden and no opaque covering mesh or padded waist ring is added.

The shirt's front lift is reduced from 80 to 62 mm to cover a narrow waist seam found during close-up review. Its resting hem receives a bounded fit, with maximum local correction 11.31 mm; the raised front shape stays within its separate layer gap. Free lower-panel inertia remains active while body-contact regions retain the fitted chart. These are fixed-body authored actions, not an unrestricted garment solver or measured motion capture.

Raw physics provenance is explicit in the Fold/Unfold profiles: the raw bake used the earlier 3 mm resting-shirt clearance and 80 mm front lift. It contributes only bounded secondary inertia to the final chart. Final geometry uses 9 mm control-surface clearance and 62 mm front lift, and is audited directly. Early pickup retains some hidden underlayer intersections; the front sweep/tuck audit is not a claim of globally collision-free cloth.

Rebuild the Fold/Unfold guides with `build_dressing_actions.py -- --output dressing-guides --clip Fold --no-manifest` (and `--clip Unfold`), then refresh `dressing-clips.json` with the preserved Wear motion and both source motions. Run `simulate_dressing.py -- --fold-only`, `condition_dressing_chart.py`, `smooth_dressing_handoff.py` once, and `export_transition_actor.py -- --dressing --facial-presence`, then import in Godot. `condition_dressing_chart.py -- --from-raw` explicitly reuses the preserved raw bake and verifies its guide/motion hashes; never condition an already conditioned cache implicitly.

Verification details and asset hashes are in `review/dressing-review.json`. The saved white/red montage is the primary later-action reference; its initial pickup is cropped. The leg-assisted lead-in follows the user's correction as authored staging. Accepted face, hand-gesture, seated and vehicle previews remain separate.

## Mundu dressing 20 — leg-assisted pickup study (previous build)

Open `Preview leg-assisted mundu folding.command` for the revised Fold action, viewed from the pickup side. The right knee bends to raise the rear hem; the cloth follows a fixed foot contact patch before the right hand catches it. The left foot stays planted. The original supplied recording is cropped during part of the pickup, so this lead-in is authored from the user's correction, not measured capture. The later support, front sweep and tuck follow the saved frame references.

Wear plays at 1.40× and Unfold at 1.50× by default. Fold retains its deliberate timing; the playback slider adjusts all three. The free cotton panels have more tangential and downward freedom, with released grips no longer retained. The tuck includes an outward/upward lift followed by an inward/downward press into the front overlap. Only the outer waist layer opens during insertion; the inner wrap stays in place. Baked offline dynamics run against body, shirt, shorts, ground and self collision; this is a fixed-body prototype, not real-time calibrated fabric simulation.

Rebuild: Blender `build_dressing_actions.py -- --output dressing-guides`; Python `open_dressing_waist.py`; Blender `simulate_dressing.py`; Python `bound_dressing_dynamics.py`; Blender `refine_dressing_contacts.py`; Blender `smooth_dressing_handoff.py` once; Blender `export_transition_actor.py -- --dressing --facial-presence`; Godot editor import. The dressing actor and caches are isolated from accepted hand 16 and face 17 previews.

Version 20 verification: native 15 foot contacts and 632 held hand poses pass; the support foot stays planted and the default playback rates are checked. All 2,728 sampled four-view pelvis/upper-thigh coverage rays pass. Maximum frame steps are 36.4 / 55.4 / 37.4 mm for Wear / Fold / Unfold. The strict 30-sample mesh audit still fails: skin 1,483, shorts 552, shirt 60 and self 2,080 triangle-pair overlaps. These are overlap pairs, not counts of visible defects.

Current verification artifacts are `review/dressing-review.json`, `review/dressing-clearance.json`, `review/dressing-coverage.json` and `review/dressing-contact-audit.json`. Contact profiles remain experimental with `validated_contacts: false`; coverage checks alone do not prove a collision-free garment. Native rendered checkpoints and the full Fold movie are stored in `review`.

## Mundu dressing 19 — upright pickup prototype (previous build)

`Preview upright mundu folding.command` opens the revised Fold action directly. `Preview mundu dressing WIP.command` starts with Wear. Both retain Wear / Fold / Unfold, queued Next action, scrub/replay, three sleeve variants and facial presence. Accepted hand 16 and face 17 previews are unchanged.

Version 19 removes the rejected floor-reaching squat and four quarter-sheet gathers. The actor stays upright: one hand takes side/rear cloth, the other supports the raised edge, then the free section transfers across the front into a local tuck. The saved footage cuts past part of the initial pickup, so the pickup lead-in is authored staging, not measured motion capture. The demonstrated broad front support and bordered-end handling guide the later stages. The shirt has separate front tuck and wearing-access shapes, with wearing ease at the back hem.

A continuous unsewn sheet preserves its original waist. Offline cotton contributes at most 8 mm of secondary motion relative to the authored guide. Bounded actual-body clearance preserves separate folded layers; the final pass needed at most 20.6 mm, with no capped corrections. Four-pass arm filtering removes the sharp handoff; held points move with the actual hand transform (maximum adjustment 9.75 mm). This is a fixed-body prototype.

Verification: three 30 fps action/cache contracts; upright-pickup regression; actual held-contact error below floating-point tolerance; maximum cloth step 36.6 / 20.6 / 29.3 mm for Wear / Fold / Unfold; standing silhouette bound; native 654 grip poses and action queue; all exported sleeve meshes retain both shirt morphs. 2,736 four-view ray checks find no exposed pelvis/upper-thigh body samples. Native front/side/back checkpoints and the complete fold sequence were rendered; motion preview is `review/dressing19-fold.mp4`.

The detailed mesh-intersection audit still fails (skin 1,702, shorts 116, shirt 183, self 2,032 overlap pairs over 30 samples). Coverage passing does not establish a collision-free garment; all profiles retain `validated_contacts: false`. Reference/artistic review remains necessary. See `review/dressing-review.json`, `review/dressing-coverage.json`, and `review/dressing-contact-audit.json`. Rejected floor pickup source is under `review/rejected-floor-pickup/`.

Rebuild order: Blender `build_dressing_actions.py -- --output dressing-guides`; Blender `simulate_dressing.py`; Python `bound_dressing_dynamics.py`; Blender `refine_dressing_contacts.py`; Blender `smooth_dressing_handoff.py` once; Blender `export_transition_actor.py -- --dressing --facial-presence`; Godot editor import. Then run `dressing_fold_path.py`, `dressing_upright_pickup.py`, `dressing_contract.py`, `dressing_quality.py`, Blender `dressing_coverage.py`, native `dressing_native.gd`, and rendered review. Keep failed intersection reports honest.
