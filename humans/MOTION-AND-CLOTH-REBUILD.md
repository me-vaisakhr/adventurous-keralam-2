# Human mechanics correction — 25 November 2026

## Causes confirmed

The exported anatomy had zero vertices in multiple calf/thigh height bands. Cropping away the casual outfit trousers had left their body visibility mask in place. Restoring only the anatomical vertices below the waist preserves continuous legs without reintroducing upper-body clipping beneath the blouse.

The retargeter used axial alignment for arms but a full rest-frame correction for legs. Limb alignment is now consistent for upper arms, forearms, hands, thighs, calves, feet and toes. All five clips were regenerated for both rigs. The library's idle is visibly crouched (the measured source knee flexion at its first frame is about 21 degrees); it has been replaced by an original six-second neutral standing loop with low-amplitude torso/head motion. Walking knee lift is limited during retargeting. Pelvis heave now has native position tracks. The runtime thigh-adduction override was removed so it cannot fight the authored animation.

## Fabric

The lower mundu is now a 561-point position-based cloth lattice, not an 8%-weighted leg skin with shader sway. It has pinned waist points, gravity, damped inertia, structural/shear/bending links, overlap links and moving thigh/calf/foot collision capsules. The female neriyathu has its own 357-point solver with waist/shoulder pins, arm and torso capsules. Both retain the fourteen body fitting targets. The hidden original garment meshes remain in the assets for editing; native rendering uses the simulated replacements.

Two substeps and three constraint iterations run at a bounded update rate. Capsule height bounds skip unrelated collision tests. Scrubbing resets cloth to the selected pose; pausing freezes the solver. Seeking does not reconstruct the entire previous simulation history.

## Limits

This is a lightweight capsule-based cloth approximation. It has no general fabric self-collision, no calibrated cotton constitutive model, and no full-body foot planting IK. Fitted shirts/blouses still use skeletal deformation. Jogging in a full-length mundu remains less convincing than a separate folded-up garment would be. The animation sources remain stylized CC0 library clips plus the original neutral idle; this is not motion-captured human performance.

## References

- Quaternius licensed animation source: https://quaternius.com/packs/universalanimationlibrary.html
- Godot native animation: https://docs.godotengine.org/en/stable/classes/class_animationplayer.html
- Godot procedural mesh API: https://docs.godotengine.org/en/stable/tutorials/3d/procedural_geometry/arraymesh.html
- Godot skeleton pose coordinate space: https://docs.godotengine.org/en/stable/classes/class_skeleton3d.html
- Kerala two-piece garment reference: https://www.keralatourism.org/shopping-options/shop-kasavu-mundu-neryathu/10/

## Verification results

Six Python asset tests pass, including continuous thigh/calf coverage and fitted cloth data. Native rendered controls/profile review passes both actors. All ten actor/clip combinations pass finite cloth, bounded joint-flexion and paused solver checks. The final idle knee flexion is about 1.72 degrees; walking peak flexion is about 65 degrees. Final warm render sample: 17.13 ms average, 22.93 ms maximum over 60 frames on this Mac. These short timings are not a performance guarantee. Final native logs contain no script errors or warnings.

The revised side walk was inspected for the reported detached-leg failure and the observed calf poke-through. Extreme poses and untested combinations of body sliders can still produce fabric intersections.
