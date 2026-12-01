# Kerala clothing, women and clip animation revision

Men: fitted shirt, off-white wrapped mundu with overlap/front fold and configurable dark/gold border, bare feet/sandals where practical. Women: separate adult female anatomical asset and skin; fitted plain blouse, lower mundu and neriyathu with kasavu border. Both retain body and skin configuration; avoid inventing one universal Kerala facial type. Local identity comes from referenced clothing, varied faces, hair and optional facial hair, with individual variation retained.

Replace sine-wave joint animation with retargeted Quaternius CC0 idle/walk/jog/interaction clips, sampled offline onto each anatomical rig. Godot AnimationPlayer handles interpolation, loops, playback rate, crossfades and timeline scrubbing. Retain conservative limb adjustment and floor compensation. This is clip retargeting and blending, not a claim of a full motion-matching database or motion capture performed here.

Expose Man/Woman selection and recognisable male/female presets. Add motion clip selection, pause/play, speed and timeline controls. Validate garments at rest and in movement, both sexes, morph propagation, saved configuration and motion blending. Document limits of the skinned cloth versus cloth simulation.
