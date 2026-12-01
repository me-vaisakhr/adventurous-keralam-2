# Māmparambil house materials

These four original Material Maker 1.8 graphs supply the opted-in Māmparambil tiled house (survey slot 1). The graphs mix broad weathering with a separate grain scale before generating albedo, microsurface roughness and tangent-space normal outputs. Laterite and compacted soil have the strongest grain, limewash keeps its low-relief worn finish and terracotta retains the roof's modelled ribs. The house still uses the village's hearth soot, plaster aging, moisture and puddle shading.

The palette was matched to the project's own dry laterite lane and monsoon homestead reference renders. Neither image is embedded or redistributed in the maps. The PNGs are generated from original node graphs. No sample graph, third-party photo, brush or texture was incorporated. Material Maker 1.8 is an offline authoring tool licensed under MIT. Its binary is not required by the game. [Upstream release](https://github.com/RodZill4/material-maker/releases/tag/1.8) · [Upstream license](https://github.com/RodZill4/material-maker/blob/1.8/LICENSE.md)

Use the Material Maker executable's `--export-material` command for all four graphs, with target `Godot/Godot 4 Standard`, size `512`, and an output directory. Supply each graph's absolute filename. Copy the generated albedo and normal PNGs into `assets/estate-house`. Material Maker packs roughness in the green channel of its ORM texture. Extract that channel as a single-channel PNG before importing, for example:

```sh
ffmpeg -i laterite_orm.png -vf extractplanes=g -frames:v 1 laterite_roughness.png
```

Godot imports all 12 textures with GPU compression and mipmaps. The normal maps use normal-map import mode. The runtime projects the maps in metres (0.72 m laterite, 1.45 m limewash, 0.78 m tile and 1.16 m soil). The macOS Material Maker disk image used to render this batch had SHA-256 `2549aa9c18b71550355b752e03a1afd5a199dc7f56eafb371c06b721182ef3d8`.
