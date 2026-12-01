# First male study — implementation status

- [x] Obtain selected CMU ASF/AMC recordings, retain provenance and terms.
- [x] Parse and validate calibrated source forward kinematics.
- [x] Build a fixed anatomical adult with an intact shirt component.
- [x] Retarget recorded walk/jog, adapt long-mundu stride with stable knee poles, author relaxed fingers separately.
- [x] Bake full and doubled work-fold garments against anatomical legs and pelvis, with an explicit stable-inner-wrap approximation.
- [x] Correct shirt hem binding, wearing ease and material opacity; fit waist targets to anatomy and apply a smooth measured-shirt tuck corrective.
- [x] Export native animations through glTF; compare all sampled joint positions and verify actual indexed skin sole contact.
- [x] Check complete recorded cycles, loop endpoints, front/side/rear poses and native preview recordings.
- [x] Preserve the earlier studio and Jeep scenes.

## Outside this completed baseline

- [ ] Rebuild female blouse, set mundu / saree and upper drape to the same standard.
- [ ] Reintroduce configurable body proportions with garment fits/cache validation for each supported shape.
- [ ] Expand gestures, idle, transitions, interaction and game locomotion.
- [ ] Fully simulated shirt or calibrated textile material model.

## Video-led full wrap (revision 03)

- [x] Analyse actual wearing demonstration and distinguish full wrap from knee-height folding.
- [x] Replace disconnected tube/panel with a single rectangular cloth sheet and open overlapping side edges.
- [x] Verify the topology test fails on revision 02 and passes on revision 03.
- [x] Finish cloth bake, contact/loop checks and native front/side/rear review.
- [ ] Match the final visual drape to the user's acceptance; numeric passes alone are insufficient.
- [ ] Rebuild the knee-height fold from an actual reference of that operation.

This revision models the worn full-length garment. It does not implement an animation of putting it on.
