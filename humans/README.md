Latest garment, joint-fitting and gait revision: [Tailoring revision](TAILORING-REVISION.md).

Current mechanics and known limits: [Motion and cloth rebuild](MOTION-AND-CLOTH-REBUILD.md).

# Monsoon · Kerala human studio

Open **Launch Human Studio.command**. Select **Man** or **Woman**, or choose a named preset. The human studio is separate from the Jeep scene and its saved progress.

## Clothing and appearance

Men wear a shirt and an authored wrapped mundu. Women have a separate anatomical model and skin, a plain blouse, lower mundu and neriyathu. Both have off-white cotton and kasavu-style borders. The draped cloth has a full overlap, baked cloth folds, a fitted waist and matching body-shape targets. See **DRESS-REBUILD.md** for the reconstruction. Feet are bare in this revision.

Height, frame, build, muscle, shoulder/waist/hip proportions, limb lengths, adult maturity, skin depth, hair, greying and optional moustache remain configurable. Hair includes a short style, braid and shaved option. The mundu border colour is also configurable. The four presets represent fictional individuals, not one supposed universal Kerala facial type. See **REFERENCES-KERALA.md** for the research sources and design decisions.

The left panel scrolls to the appearance controls. Drag the preview to orbit; scroll to zoom. Full body / Face / Front / Side select inspection views. Save person / Load person stores a JSON profile in `humans/profile.json`, including the selected male/female model.

## Animation player

The right panel offers **Idle, Walk, Jog, Talk and Interact**, with Play/Pause, speed control, a draggable timeline and a time readout. Transitions blend over 0.22 seconds. Retargeted Quaternius CC0 library clips replace the previous sine-wave joint animation. Each body has its own retargeted rotations, preserving its skeletal proportions and rest offsets. The animations play in place; this is not a full locomotion or motion-matching controller.

The garments are skinned and fitted to fourteen body targets, not a loose-cloth collision simulation. High strides, extreme mixed proportions and interactions still require fit polish. Facial expressions/blinking, skin markings, cloth/hair physics, foot IK and getting into/driving the Jeep are not implemented. This remains a stylized realistic prototype, not a finished photographic digital human.

## Editable assets and checks

- `source/configurable-human.blend` and `source/configurable-female.blend`: editable models.
- `source/build_human.py`, `source/kerala_garments.py`: body and clothing generation, using installed MPFB core/system assets.
- `source/retarget_motion.py`: generates the two motion files. The licensed source library is bundled in `source/motion`.
- `assets/configurable-*.glb`: game models; nine fitted components each, including the optional drape/moustache.
- `assets/configurable-*-motion.json`: sampled animation rotations, clip metadata and licence.
- `SOURCES.md`, `REFERENCES-KERALA.md`, `assets/provenance.json`: origins and research.

Run from the project root:

```
python3 humans/tests/asset_contract.py
godot --path . --script res://humans/tests/kerala_runtime.gd
godot --path . --script res://humans/tests/review.gd
```

To rebuild, run Blender with `HUMAN_VARIANT=male` and then `HUMAN_VARIANT=female` for both authoring scripts. MPFB and its system asset pack are authoring dependencies; neither is needed to play the exported studio.
