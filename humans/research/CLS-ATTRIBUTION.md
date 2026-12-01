# Captured seated pose attribution

The experimental `seated-capture` actors, their supported-hold animations in `transition-actor.glb`, and cloth profiles derive their lower-body pose from **Database Covering the Previously Excluded Daily Life Activities**, version 1.1, by Şenay Mihçin, Ahmet Mert Sahin, Mehmet Yılmaz, Alican Tuncay Alpkaya, Merve Tuna, Nuray Korkmaz Can, Serap Sahin, Sevinc Akdeniz and Aliye Tosun.

Source: https://doi.org/10.48623/aperta.252313

Licence: Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/ . Repository metadata explicitly identifies `cc-by-4.0`.

Selected recording: `S0055_M_A27_B25_CLS_S.bvh`, frame 646 at 100 Hz. File SHA-256: `aed7aae6ee88ec4fff7508d3b2f079a942e8072d5de6efe5018b15f4cbab20f7`.

Changes: coordinate conversion, retargeting to the study character's limb lengths, trunk alignment and ground alignment. Actor-specific contact cleanup adjusts the knee bend planes and moves the left/right ankle targets by (+30, -50, 0) mm / (-30, +50, 0) mm respectively, preserving their captured global foot orientations. Hand placement and garment geometry are authored separately. Contact fitting is experimental and its diagnostics must pass before this profile becomes the default preview. This is a static pose study, not a validated animated cloth system. The source dataset does not supply a Kerala mundu or a mundu-folding motion.

Downloaded archive and metadata are preserved in `work/humans/research/cls-reference` relative to the workspace. This attribution covers the motion data; it does not change the licences of the character model or other assets.
