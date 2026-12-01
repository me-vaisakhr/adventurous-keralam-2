# Reference rebuild implementation plan

Goal: correct the user-identified front assembly, windscreen, buffers, lamps and mirrors as one reviewable build.

- [x] Inspect source geometry and reference landmarks; record measurement assumptions in REFERENCE-REBUILD.md.
- [x] Add failing geometry checks for forward buffer position, glass/frame height, cowl/firewall containment, mirror proportions, radiator bridges and lower indicators.
- [x] Update stance_fit.py buffer profile/location and lower the complete lamp assembly by 15 mm.
- [x] Implement reference_details.py with shared world-space builders and named, idempotently replaced component meshes. Seat the cowl/frame together; fit wipers, leading canopy and mirrors to the same datum.
- [x] Export and import the rebuilt asset. Pass body, asset and proportion tests against the resulting GLB.
- [x] Verify swept tyre clearance, revised wiper plane, electric lamps and keyboard starting/steering in native Godot.
- [x] Inspect neutral and workshop close-ups, correct demonstrated defects, refresh preview/documentation and reopen the final build.

- [x] Add hinged cowl vents, verify removable-door/open-roof configuration and gate the raw startup model until the first simulator state.
