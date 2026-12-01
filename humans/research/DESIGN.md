# Character and motion study

This is a separate quality study. It does not overwrite the existing configurable human studio or jeep.

First acceptance target: one male character in an intact untucked shirt and a properly wrapped mundu, reviewed in stills and a complete recorded walking cycle. Add recorded jogging only after the base motion and garment are reviewed. Recorded source motion must be visually compared with the retargeted skeleton, including heel contact, toe-off, swing, pelvis translation, torso counter-rotation and arm movement. Source capture finger channels are not treated as measured articulation.

Use CMU recorded data with its actual terms and attribution. Retarget using anatomical joint positions and local basis frames, keeping the source pelvis path. Validate bare-body motion before adding garment constraints. Inspect the selected original shirt asset before cutting it. The mundu should be a wrapped rectangular cloth with overlap, waistband and real fabric folds. Author/bake cloth against the full anatomical surface in Blender, rather than forcing the cloth around a runtime convex envelope.

The first study has fixed proportions. Do not claim all body variations or female clothing are solved by one successful actor. Existing studio remains available for comparison. Review the rendered full motion and side/rear views; numerical checks alone do not establish visual quality.

## Decisions from rendered review

The free rectangular-sheet experiments did not retain coverage during the initial captured stride. The working game model uses a stable inner wrap and free overlap panel, representing the tuck/friction numerically. It is not a literal stitched mundu. The walking recording is stride-warped with a stable forward knee pole. Jogging retains measured motion with a doubled work-fold sheet. Raw source capture, raw cloth and conditioned playback are preserved separately.

The lower shirt must not follow thigh bones. Its hem now transfers those influences to the pelvis. Skin, eyes and cotton are opaque; hair/brows use alpha cutouts. The waist targets follow the actual body rather than a padded symmetric ellipse. Offline body-contact cleanup and a smoothly weighted waist guide measured from the shirt keep the upper cloth tucked without discontinuous open-hem contact switching. The shirt remains skinned rather than fully simulated. These limits must remain explicit when reporting the first study.
