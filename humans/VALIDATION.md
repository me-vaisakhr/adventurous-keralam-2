# Kerala human studio validation

## Automated checks

Three asset checks pass for both male and female models: nine fitted components each share fourteen body targets; the anatomical game rigs and required garments are present; core asset licences and adult age ranges are recorded; the mundu's baseline width stays below 65 cm (preventing the earlier hand-contaminated waist measurement); retargeted clips contain valid, changing unit quaternions and more than 45 mapped bones.

Native Kerala integration passes for both sexes: model selection, mundu/neriyathu/moustache visibility, walking joint changes, timeline seek/pause, half-speed playback and a female profile save/load round-trip. The broader native studio test also passes body and clothing morph propagation on all nine components, height/limb controls, animation and saved body parameters.

Idle/walk/jog/talking loop endpoint differences are under one degree. Quaternius library clips are retargeted, interpolated, looped and crossfaded by Godot AnimationPlayer. This is not a full motion-matching implementation or a claim of mocap recorded here.

## Performance and visual review

The warmed native slider run on this Mac averaged 16.95 ms per frame, with a measured maximum of 30.36 ms over sixty frames while body fullness changed. This is a local prototype measurement, not a mobile performance guarantee.

Rendered reviews cover four presets, face and side/walk views. Corrected waist sampling to exclude arm/hand vertices, upper-drape weighting to avoid following swinging arms, shoulder height, blouse-layer projection, anatomical head/torso rest offsets and finger-relative rotation transfer. The thin upper cloth renders on both sides and has a small outer-layer clearance. The faces are fictional individuals; local dress/hair references do not imply one universal Kerala appearance.

## Limits

The garments are fitted skinned cloth, without loose-cloth self-collision or tearing. High strides and extreme combinations still need fit/animation polish. There is no foot IK, facial speech/blink system, skin markings or Jeep driver integration yet. The characters remain stylized realistic game prototypes.
