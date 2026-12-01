# Motion expansion

Preserve the accepted revision 08 garment silhouette. First correct hand spacing using two-bone arm IK, retaining captured fore-aft swing and wrist rotation. Filter only head/neck orientation over the periodic walk seam, and test seam angular acceleration rather than freezing the head.

Add four labelled studies: recorded chair sit/get-up, recorded jump, authored cross-legged floor sit, and authored low table side vault. Recorded and authored provenance must remain visible. Chair/table support locations belong to the motion data and are rendered in the native scene. Non-loop actions play once and can replay; they must not snap back while playing.

New garments use offline pose transfer and contact-constrained draping from the accepted folded outfit. This is an approximation, not measured cotton or live physical cloth. Test native export agreement, support contact/clearance, finite cloth/cache continuity, and inspect front/side action keyframes before launch.

No female/configurable body expansion in this change. Do not overwrite accepted cloth caches for Walk/Jog unless the modified skeleton changes those cloth-driving joints.

Validation completed: all four activities exported and selectable, native joint comparison and angular continuity pass, floor/vault ground and planted wrist checks pass, all cache continuity checks pass. Nearest-skin cloth transfer was rejected after visible gaps; final activity drapes use an authored waist/thigh loft, with a separate open work fold for the vault. Artistic cloth/contact refinement remains outside the verified numerical guarantees.
