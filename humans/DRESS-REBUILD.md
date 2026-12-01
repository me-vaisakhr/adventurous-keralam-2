# Garment reconstruction

The first dresses used a tapered tube and a narrow shoulder strip. This revision rebuilds the wrap with a substantial overlapping panel, front pleat allowance, turned waist/hem edges and a broader upper cloth anchored to actual shoulder landmarks.

Blender cloth authoring uses the anatomical body and outer shirt/blouse as colliders, waist/shoulder pins, self-collision and cotton bending resistance. The settled meshes are baked and their folds transferred to all fourteen fitted body targets. The hem receives a sewn-edge cleanup. Feet are excluded from the authoring collision shell to prevent the hem knotting around toes.

The runtime uses a matte cotton shader with filtered weave coordinates, restrained dyed borders and a small upper-layer clearance. The wrap has smooth, limited leg weights instead of splitting its sides between legs, and the standing pose is relaxed. The studio includes a border-colour picker; saved profiles retain it.

These are baked garment shapes with skinned motion, not a runtime cloth solver. High strides and extreme body combinations still need fit refinement. Tests cover matching morph targets, UVs/hem bounds, male/female selection, animation controls and saved profiles. Native standing and walking renders were inspected. The final measured walking run averaged 8.15 ms with an 11.59 ms maximum over sixty frames on this Mac; frame times depend on the scene and machine load.
