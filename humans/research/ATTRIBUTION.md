# Sources and terms

## Recorded motion

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Source: https://mocap.cs.cmu.edu/subjects/16/16.asf and trials 16_31 (walk), 16_35 (run/jog). Selected captures are retargeted to a different anatomical rig and converted to in-place cycles. Endpoint blending and ground correction are processing steps, not original measurements. Finger articulation was not captured. These recordings do not establish motion while wearing Kerala attire.

Terms: https://mocap.cs.cmu.edu/info.php — free use including commercial games, but raw/converted capture data may not be resold as a motion-data product. This is not a CC0 dataset.

## Anatomical model and component assets

MakeHuman / MPFB hm08 anatomy, game_engine rig, system eyes, eyebrows, short04 hair, young_asian_male skin and male_casualsuit03 shirt component: CC0 system assets. Shirt is isolated from the original trouser component; the original garment topology/UVs are retained. Asset macro names are technical library labels, not claims about an individual's cultural or ethnic identity.

## Clothing research

Sayanth Kaiveli, Kerala dressing style Mundu and shirt, 10 April 2020, CC BY-SA 4.0: https://commons.wikimedia.org/wiki/File:Kerala_dressing_style_Mundu_and_shirt.jpg . Research reference only; the photograph is not a game texture or character likeness.

Prof. Bibhudutta Baral, Divyadarshan C. S., Amulya S., NID Bengaluru: https://dsource.in/resource/saree-weaving-thrissur-kerala/introduction . Used to distinguish Kerala set mundu, neriyathu and one-piece saree construction.

Ramraj Cotton product dimensions (1.27 m × 2 m): https://ramrajcotton.in/products/single-layer-100-cotton-white-dhoti-with-assorted-small-border-gc01-2m . A manufacturer size reference, not a claim that every Kerala mundu uses this size. The simulation's visible drop excludes the tucked portion at the waist.

## New authored assets

Wrapped cloth mesh, simulation scripts, native Godot cache shader and review interface are new study assets. Cloth parameters are artist-tuned prototype values, not a measured cotton material model. This study is a fixed male actor; it does not solve the earlier configurable bodies or female garments.

Revision 09 adds CMU subject 143, trials 18 (sit down/get up) and 06 (jumping heights), selected source ranges 60–390 and 70–285 at 120 Hz, resampled at 60 Hz. Capture heading and torso are retargeted from anatomical segments; travel and flight are preserved. Chair foot-contact correction and jump toe smoothing are authored processing. Floor cross-legged sitting and the low safety vault are authored animations, not CMU captures. Source: https://mocap.cs.cmu.edu/search.php?subjectnumber=143 . Download hashes are recorded in the research CMU manifest.
