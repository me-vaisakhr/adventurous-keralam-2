# Monsoon Jeep implementation plan

Goal: a separate richly detailed, articulated new Jeep in a warm Kerala miniature world, with verified controls.
Architecture: authored Blender GLB; Godot rendering and interactive camera/UI; isolated copy of existing simulation bundle and source shake. Old projects remain unchanged.

- [x] Define asset/pivot contract and tests before creating the new model.
- [x] Author model generation script with separated body, doors, hood, padutha, engine/chassis, wiring, running gear, wheels, cabin and fixtures. Export native .blend and .glb with artifact report.
- [x] Implement the new runtime visual against the contract; connect controls, mechanical state, engine vibration and service interactions.
- [x] Build lush Kerala scene and warm photographic/diorama lighting; add wet weather, viewpoints and usable compact UI.
- [x] Run mechanics, input/trajectory and articulation tests; inspect real frames and iterate materials/composition.
- [x] Package editable source, playable project, preview images and comparison/limitations documentation.
