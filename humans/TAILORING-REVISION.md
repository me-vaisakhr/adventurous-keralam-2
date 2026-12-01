# Tailoring and gait revision — 25 November 2026

The reported screenshots showed failures that finite-number and joint-range checks could not catch: fabric triangles crossing the knee, poorly fitted garment outlines, identical source movement, detached-looking facial hair and the waist layer covering the shirt.

Changes:

- Replaced the adapted female casual T-shirt with an original body-fitted blouse surface. The pattern has a scoop neckline, short sleeves and an above-waist hem. Boundary curves are smoothed back onto the anatomical surface for every body target.
- Removed the lower trouser/belt section from the male casual outfit and sewed an original untucked hem onto the detailed shirt upper. Upper thigh collision ends at the hip instead of inflating fabric into the shirt region.
- Projected moustache vertices onto the actual facial surface with a small hair clearance.
- Exported fitted joint frames for all fourteen body targets. Runtime fitting updates the rest transforms, animation offsets and inverse skin bindings together; body shape changes no longer leave the joints fixed at the baseline anatomy.
- Replaced the shared library walk/jog with authored two-bone stepping cycles. Strides preserve limb lengths, include support/swing phases and use actual heel/toe sole samples for floor correction. The two characters use distinct measured/relaxed parameter sets, including cadence, stride, arm swing and stance. These are individual animation choices, not universal gender rules.
- Kept restrained library gestures for Talk/Interact over the garment-aware standing base. These gestures remain library animation, not recorded performance.
- Added a continuous wrap containment constraint around the leg volumes. Vertex-only collision could miss body penetration between vertices; containment keeps the angular ordering of the wrap and separates its overlapping layers.
- Separated the compact physics lattice from the denser rendering surface. GPU interpolation and small authored pleats reduce coarse triangles without increasing the simulation lattice size.

The selected female outfit is two-piece set mundu / mundum neriyathum with a blouse. It is not a claim to have modeled a six-yard sari. Kerala Tourism describes the distinction: https://www.keralatourism.org/shopping-options/shop-kasavu-mundu-neryathu/10/

Technical references:

- MakeHuman's retargeting documentation explicitly discusses proportion differences and foot-contact correction: https://static.makehumancommunity.org/oldsite/documentation/running_feet.html
- Cloth/object and cloth/self contact are separate concerns: https://www.cs.ubc.ca/~rbridson/docs/rbridson_phd.pdf
- Native skin binding API: https://docs.godotengine.org/en/stable/classes/class_skin.html

Known limits: the stepping cycles are authored, not motion captured. The garment model combines constrained cloth with a conservative body envelope; it is not a general fabric solver. It has no full cloth self-contact, no finger-to-cloth interaction and no garment folding action for raising the mundu. Long-wrap jogging is deliberately restrained. Facial expressions and hand articulation remain simple. Visual realism still needs further art work and should not be inferred from passing tests.

The gait uses coordinated opposing arm/leg swing, pelvis/torso counter-rotation and small coronal weight transfer. This addresses the previous rigid trunk, but remains an authored approximation. Research context: https://pubmed.ncbi.nlm.nih.gov/17669652/ and https://pmc.ncbi.nlm.nih.gov/articles/PMC2782139/ . These sources inform coordination; the model is not a validated biomechanical reproduction.

The drape's front panel is kept close to its fitted torso anchors. A round torso capsule inflated the fabric away from the abdomen and has been removed. The back panel has bounded secondary movement. The lower garment uses a conservative wrapping envelope plus fabric constraints, and its rendered positions interpolate between simulation updates.

Attachment validation: moustache vertices remained approximately 0.435 mm from the evaluated facial surface at three tested head rotations. All eight Python asset/fitting tests passed. The forty-pose native coverage review uses horizontal rays against the fabric triangles, rather than only checking vertex finiteness. The test is limited to its sampled poses, angles and body presets; it does not prove coverage for every possible body-slider combination.

The upper drape now derives 280 contact anchors from the animated blouse mesh's morphed positions and actual skin influences. Clearance follows the local surface normal across the shoulder, avoiding the discontinuity from switching a front/back offset. Front fabric still has bounded secondary motion. This is a fitted contact approximation, not full triangle-based cloth self-collision.

Final validation includes eight passing asset/fitting tests, the native controls/profile review, the forty-pose lower-wrap coverage review, and a separate four-phase jogging render for upper-drape contact. A fixed-camera interior color check was also used as a limited visual aid; it is not a general intersection detector. Moustache attachment remained within 0.44 mm in the tested head rotations.
