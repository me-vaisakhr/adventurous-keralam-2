# Correct the action/wardrobe architecture

User-reported failures: raised shoulders and feet in Chair/Jump, stiff tubular mundu, garment state forced by action, implausible floor sit and safety vault.

1. Fix clavicle calibration and contact foot orientation; give Chair/Jump a neutral recovery rather than ending on an unresolved captured pose.
2. Rebuild Floor and Vault with per-frame world-space limb targets and explicit support phases. Avoid interpolating solved joint poses then lifting them out of the floor.
3. Separate full-length/folded wardrobe from action selection. Keep accepted locomotion caches when compatible.
4. Replace action lofts with offline cloth dynamics, including body/self/ground/support collisions and free material outside the tucked waist.
5. Verify full cycles, neutral endpoints, support trajectories, native export, both garment modes and visible cloth response. Numerical contact tests are insufficient for artistic acceptance.

Implemented: independent wardrobe control; 11 offline physics profiles alongside 3 accepted baseline profiles; corrected clavicle/foot retargeting and neutral recovery; task-space floor/vault choreography with continuous limb bend planes; separate temporal conditioning of hidden tuck corrections and free cloth. Contact verification rejected an overly upright vault variant because its palm detached; the accepted variant retains support through phase .46 and reduces lean after release.

Native joints: 8,120 comparisons, worst error 0.000007419 m. Both garment modes preserve phase and pause state across all seven actions. Full-cycle native Chair, Jump and Floor videos are in `review/*-10.mp4`. Artistic limitations remain: folded waist/shirt layering and deep contacts need refinement; the vault remains an authored contact study, not a production-quality realistic safety-vault performance. Do not equate passing support/continuity checks with artistic acceptance.

Final validation: all 14 wardrobe profiles pass motion-digest, dimensions, finite coordinates and <0.12 m/frame discontinuity checks. Wardrobe controls pass all 14 combinations. Final native joint/contact tests pass. Final front/side wardrobe review rendered 84 poses. Full-cycle Vault recording added as `review/vault-10.mp4`; visual review still finds the crossover compressed and folded waist layering imperfect. Revision 10 is reopened on Chair/full length; it is a reviewable improvement, not artistic sign-off on those remaining issues.
