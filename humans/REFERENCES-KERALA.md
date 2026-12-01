# Research references and implementation

## Clothing and individual appearance

Kerala Tourism describes shirt with mundu/dhoti among men's traditional attire and a lower mundu plus upper neriyathu for women's set mundu. Kerala handloom references describe unbleached cotton and woven kasavu borders. The studio uses these as garment construction references: wrapped lower cloth, overlapping edge, restrained pleats, an off-white cotton finish, border strips, fitted blouse and shoulder drape.

- https://www.keralatourism.org/faq/what-is-the-traditional-dress-of-kerala
- https://www.keralatourism.org/shopping-options/shop-kasavu-mundu-neryathu/10/
- https://handloom.kerala.gov.in/2024/03/13/chendamangalam-dhoties-set-mundu/
- https://www.keralatourism.org/highresolutionimages/people/
- https://www.keralatourism.org/images/clint/ebooks/life-and-people.pdf

Kerala's people have varied complexions, faces, builds, religions and clothing practices. No single face shape or skin colour is treated as a Kerala identity test. The revised presets instead use individual male/female anatomical bodies, varied skin depth, short hair or braid, optional moustache and the referenced clothing. The generated faces are fictional, not copies of people in the photographs. No website photographs or textures have been copied into the game.

## Human movement and animation player

Godot AnimationPlayer supplies sampled quaternion interpolation, looping, seeking, playback rate and crossfades. Character animation uses retargeted CC0 Quaternius clips, replacing the original sine-wave joint poses. Retargeting maps Rigify-style source bones to the MPFB game rig, preserves target limb dimensions, reconciles rest rotations/axial bone rolls and normalises quaternion continuity. Idle, walk, jog, talking and interaction clips have separate timelines. Motion matching is a different database search system and is not claimed here.

- https://docs.godotengine.org/en/stable/tutorials/animation/animation_tree.html
- https://docs.godotengine.org/en/stable/classes/class_animationplayer.html
- https://quaternius.com/packs/universalanimationlibrary.html
- https://theorangeduck.com/page/publications

Animation source: previously downloaded Universal Animation Library Standard (Godot GLB), by Quaternius / Paul Laulhé, CC0-1.0. The pack's License.txt and the publisher's page confirm CC0. The animations are library clips, not motion capture recorded for this project. Generated motion files record the source, licence, sample rate, mapped bones and clip durations.

The mundu and neriyathu are original authored skinned meshes fitted to every body target. They are not loose-cloth collision simulations. High-stride motion and extreme proportions require visual fit checks; a wrapped garment should not be treated like independently trousered legs.
