# Dress and motion revision — 25 November 2026

Reference: Kerala Tourism describes men's ankle-length unstitched mundu with a shirt, and women's mundu plus neriyathu and blouse. Its shopping guide distinguishes the two-piece set mundu from the later single-piece sari. These are selected outfits, not a claim that everyone in Kerala wears the same clothes.

- https://www.keralatourism.org/faq/what-is-the-traditional-dress-of-kerala
- https://www.keralatourism.org/shopping-options/shop-kasavu-mundu-neryathu/10/
- https://handlooms.nic.in/assets/img/Weavers%20Database/Kerala637322651647111179.pdf

The previous shoulder simulation displaced the narrow shoulder bridge excessively, creating a crumpled, bib-like surface. The revised upper garment uses a narrower shoulder bridge, a lower anatomical anchor and a smooth fitted depth field. Long folds and borders are authored; the lower mundu retains broad offline cloth folds, reduced to 35% displacement and smoothed to remove collider-induced pinches. The tucked waist end of the neriyathu has no exposed horizontal gold end border. All fourteen body morphs are fitted independently.

The walk now uses Quaternius's CC0 Walk_Formal_Loop, replacing Walk_Loop. Idle, walking and talking finger curl is reduced during retargeting. This is retargeted library animation, not captured Kerala-specific motion. Native AnimationPlayer still supplies timing, blending, rate and scrub controls.

Small delayed free-edge cloth motion is driven by clip position with fixed waist/shoulder regions. Pause and timeline seeking use the same clock; it does not continue running on shader TIME. This is bounded secondary animation, not runtime cloth collision. Jogging in a full-length mundu remains a prototype limitation; a convincing running outfit should include an independently authored folded-up mundu and suitable leg coverage.

Godot animation reference: https://docs.godotengine.org/en/stable/classes/class_animationplayer.html
Animation source: https://quaternius.com/packs/universalanimationlibrary.html

Remaining visual limits: the underlying blouse/shirt topology is still adapted from CC0 casual clothing; no full cloth solver, foot planting IK or production facial animation is claimed.

Verification: both Blender exports completed; four asset-contract tests passed. Native Godot review passed both actors, visible garment selection, animation changes, paused timeline, paused cloth phase, half-speed playback and saved female profile. Four walking phases per actor were rendered. Final warm render timing: mean 15.95 ms, max 17.35 ms over 60 frames on this Mac. No errors or warnings in the final native log. Visual review still shows that ground contact and foot-to-cloth interaction need further work; this is an incremental prototype improvement, not finished realism.
