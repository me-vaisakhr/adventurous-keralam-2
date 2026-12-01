# Occupant access and distinct jeep actions

The user has authorized correction of the integrated prototype without further approval. Preserve the jeep geometry/mechanics and accepted human research assets. This work covers entry/exit, steering and cabin clearance, front-passenger and inward-facing rear-bench access, and action-specific hand/body timing.

## Evidence and choice

The current implementation linearly interpolates the entire actor from outside into a fixed Chair pose; the pelvis, supporting feet and head have no separate clearance paths. Steering hands use steered × 1.4 while the actual wheel uses × 16. The ignition fingers point down, placing the wrist above a low dashboard key and the forearm across the wheel. All exterior controls share one sinusoidal right-hand reach with a common commit time. The policy has only a driver occupancy mode.

A larger mocap library would need jeep-specific retargeting and collision adaptation. Pure endpoint IK retains the current failures. Use a hybrid: staged, vehicle-local pelvis/foot/hand trajectories with existing cached base poses, anatomical elbow poles and orientation limits, then measured contact fitting. Curved paths and support phases replace straight whole-body interpolation. It is an authored integration, not a claim of newly captured motion.

## Movement and ownership

A seat layout describes driver, front passenger, rear left bench and rear right bench in the actual imported body coordinates. Rear benches face inward. The driver alone owns vehicle controls. Riders may look around, change camera and exit while stopped, but never feed pedals, ignition or transmission. Nearby prompts and Tab expose the correct side/seat. Rear access requires the independently opened gate and rolled rear curtain. Operate the gate from outside; rear boarding and exit leave it open rather than reaching for an inaccessible latch from the bench. The loaded tea sack and rear footwell cannot be occupied simultaneously.

Front boarding: approach and align; unlatch/pull the door; plant a lead foot on the step and a supporting hand; bend head/torso below the roof; lift/turn pelvis through the doorway behind the wheel; transfer the trailing leg through the sill; settle on the cushion; close the door; bring hands to controls. Exit reverses support order through its own timed phases, not a fade from seated to standing. Rear boarding uses bumper/step, grab rail and the rear opening before turning onto a side bench. Exit clearance remains checked against the world.

## Controls and hands

Steering follows the actual unwrapped wheel angle, with alternate planted arcs and outward regrips at larger rotations. Gripped contacts stay on the real rim; released hands stay clear of spokes and each other. The ignition hand approaches below/outside the wheel with fingers oriented toward the key. Gear/transfer reaches approach through the lower cabin. A driver torso clearance and forearm-wheel check are part of validation, in addition to endpoint errors.

Each exterior action has its own timeline and contact frames: bonnet latch release then lift/support/lower; door handle pull then swing, or push to close; gate latch then side swing; fuel cap palm brace and finger/wrist twist; rear padutha unstrap/release, two-hand roll or unroll, then secure straps. Battery cable is a pinch-and-lift, hubs a lowered twist, vents a short lever push, cargo a two-hand handling action. Mechanical toggles occur at the relevant contact phase. Cancellation reconciles visual state and never duplicates the toggle.

The cached mundu is carried through the same seated/root transitions; any presentation adaptation is bounded to the occupant pose and does not alter the frozen research files. No new garment research or free cloth solver is introduced.

## Added usability scope

The user subsequently requested actual-part highlighting, restored ignition notifications, automatic transmission by default and clearer reverse/transfer controls. Cached, depth-tested overlays identify only the selected articulated mesh; glass stays transparent and the selected canvas follows its existing deformation. Doorless entry identifies the real seat; cargo and paint actions retain a physical cue.

The driver card has D/N/R, engine start/cancel/stop, and 2H/4H/4L controls. Holding Alt temporarily gives the pointer to those buttons; it suppresses walking, pedals and camera orbit. Releasing Alt, closing menus or returning focus restores the proper pointer owner. W accelerates in either D or R; S brakes. Signed velocity guards all direction selection paths, including through N and manual keys. Starting preserves the displayed range instead of silently forcing D when the diesel catches.

Persistent telemetry explains heating, cranking, running and evidenced start failures. Successful starts and failures have timed notices; cancellation, normal stops and leaving the seat do not create false failures. Transfer guidance distinguishes 2H on firm road, 4H on loose/wet ground, and 4L for slow steep/deep mud. A stop and the real paired front-hub service are required for 4H/4L. No automatic terrain-driven transfer changes are introduced.

## References and limits

University of Michigan HUMOSIM vehicle ingress/egress research describes separate hand, foot and pelvis trajectories, continuous support, roof/sill clearance and steering-wheel avoidance: https://mreed.umtri.umich.edu/mreed/pubs/Reed_2008-01-1896.pdf . Apply those principles to the measured jeep geometry; the paper does not supply a Mahindra motion clip.

Godot TwoBoneIK3D documentation describes the role of a pole target in deterministic elbow/knee bending: https://docs.godotengine.org/en/stable/classes/class_twoboneik3d.html . Keep the existing analytic solver but supply task-specific poles and hand orientations.

Jeep's manufacturer manual documents separate latch, hood-lift/support and gate-handle actions: https://msmownerassets.z13.web.core.windows.net/assets/publications/en-us/Jeep/2020/Wrangler/P110015_20_JL_OM_EN_USC_DIGITAL.pdf . It is a modern vehicle reference for action structure, not a claim that this old jeep has modern hardware. The old canvas uses the project's existing straps, snap points and roll geometry.

## Acceptance

Headless contracts fail on missing seats, rider input ownership, incorrect wheel contact motion, forearm-wheel penetration, generic action signatures and unsupported boarding paths. Inspect native front/side/interior frames at multiple phases of every new action and all seats; review continuous steering and entry/exit video. Run existing driving, safety, map/input, delivery and mechanics regressions. Reopen the corrected scene with the dedicated launcher and report its actual scope.
