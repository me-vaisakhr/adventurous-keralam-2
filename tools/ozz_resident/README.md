# Resident playback lab

This isolated macOS ARM64 project compares the stock Godot AnimationPlayer against ozz-animation 0.17.0, using the game’s 53-joint resident. The runtime game keeps its original animation stack. The engine ignores this directory when importing the game. The runner stages the adapter, archives and test copy of the rig into a disposable project with its own application data.

Run from the game directory using Godot 4.7.2 and Python 3.

```sh
python3 tools/ozz_resident/run.py --backend ozz --actors 100 --output /tmp/keralam-ozz-100
python3 tools/ozz_resident/run.py --backend godot --actors 100 --output /tmp/keralam-godot-100
python3 tools/ozz_resident/run.py --output /tmp/keralam-ozz-suite
```

The suite measures 1, 25 and 100 actors, compares all joint poses and tests the same actor with a carried parcel entering conversation range. Each measured mode gets a fresh engine process. Frozen pose and native sample-only controls use the same rendering setup as the animated cases. Each record contains wall times, animation CPU, skeleton propagation, memory observations and submitted primitives and draw calls. GPU viewport timing is unavailable when every sample returns zero. Shot PNGs are written for the 100-actor Godot and Ozz runs.

The authoring script produces matching fixture clips from a copy of `humans/research/assets/transition-actor-face.glb`. Idle uses Authored Standing. Walk uses Recorded Walk. Turn adds a quarter-turn root rotation to the walk. Carry combines the walk with Authored GestureOpenPalms upper-body keys. All four archives bind by joint name. Character size, shadows, imported LODs, shirt selection, orthographic camera and update step are fixed across playback modes. The carried object remains parented to the same BoneAttachment3D on the persistent rig while playback ownership changes at the range boundary.

## Native rebuild

Use the official [ozz-animation 0.17.0](https://github.com/guillaumeblanc/ozz-animation/releases/tag/0.17.0) source and [godot-cpp godot-4.5-stable](https://github.com/godotengine/godot-cpp/tree/e83fd0904c13356ed1d4c3d09f8bb9132bdc6b77). The Ozz source tarball SHA-256 is `22b4401c77a2be68acb0a8aa2e857f94dbaccfed3ab25e304a1ddea4c546e86b`. The reduced C++ bindings profile and Apple clang produce the included macOS ARM64 library. Upstream MIT notices accompany it.

```sh
python3 tools/ozz_resident/build_pilot.py --ozz /path/to/ozz-animation-0.17.0 --godot-cpp /path/to/godot-cpp --resident humans/research/assets/transition-actor-face.glb --output /tmp/keralam-ozz-rebuild
python3 tools/ozz_resident/run.py --project /tmp/keralam-ozz-rebuild/project --output /tmp/keralam-ozz-rebuilt-results
```

Both scripts accept `--godot` for an alternate executable path. The native build accepts `--cmake`. To compare a newer resident asset revision, rebuild the packed Ozz archives from the same GLB that Godot imports.
