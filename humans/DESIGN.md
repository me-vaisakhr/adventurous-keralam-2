# Configurable adult human prototype

Native Godot character studio in the existing project, separately launched from the Jeep. Use installed MPFB anatomical body, game_engine rig and CC0 system assets. Preserve attribution/provenance. No procedural capsule anatomy. Adult characters only in this initial prototype, clothed by default.

Controls: height, body build, musculature, shoulder width, waist, hips, body frame, adult facial maturity; skin tone, hair style and garment colour. Signed proportions use two morph endpoints. All body morphs are fitted through the same MPFB mapping onto clothing, hair and eyes before export. Height scales the entire rig. Keep proportion ranges moderate because the initial rig is shared. A relaxed idle and walk preview demonstrate the rig. Presets, JSON save/load, orbit and face/full-body views make this reviewable.

This is a character creation prototype, not a claim of digital-human photorealism or complete locomotion/driver integration. Avoid promising skin markings until requested. Keep Jeep code/state independent. Generated artifacts: editable blend, GLB, source script, material textures embedded in GLB, native UI, presets and native tests/screenshots.

Validation: check adult proportions and morph counts in asset; native slider changes propagate to body and garments; presets and save round-trip; rendered front/side/face review; animation bone motion and frame timings. Fix visible clipping before delivery.
