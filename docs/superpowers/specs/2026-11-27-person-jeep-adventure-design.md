# Monsoon: the road home — person and jeep integration

The user has paused mundu iteration and authorized autonomous design and implementation. Deliver one playable Godot scene connecting the existing adult character, the articulated 1980 utility jeep and the existing village/off-road terrain. The target is an expressive third-person exploration and vehicle interaction slice, with native play and captured evidence. Do not present a plan as the finished result.

## Design decision

Reuse the tested Node mechanical simulator and JeepVisual through a small subclass of the existing main scene controller. A native walker, character presentation, interaction director, collision bridge, camera and HUD sit beside it. Replacing vehicle physics would discard working mechanical behavior; embedding the old studio UI would leave two separate demos. The chosen design provides one continuous game loop while retaining the existing standalone previews.

Start beside the parked jeep at the estate workshop, in warm Kerala afternoon light. Walk/jog along paved, laterite and muddy routes. Mouse orbit and camera-relative movement provide a familiar third-person feel. Nearby contextual prompts identify reachable controls. Enter through the right-hand driver's doorway, with an alignment, door reach, step/turn/lower and settling sequence. Drive with the real engine, steering, clutch, gearbox, transfer, hubs, suspension, damage, lights, wipers and weather. A visible seated driver reaches the steering wheel, pedals and gear lever. Stop before exiting, test an unobstructed exit spot, then stand outside the door again.

## Responsibilities

- `adventure/game.gd`: adapter over existing `scripts/main.gd`; simulation ownership, input mode, actions and game orchestration.
- `adventure/person_visual.gd`: accepted rig and frozen garment caches; standing/walk/jog, motion blending, articulated interaction/driver pose and facial presence. Research assets remain read-only.
- `adventure/walker.gd`: native capsule, gravity, slope handling, acceleration, camera-relative movement and footstep timing.
- `adventure/interactions.gd`: nearby action selection, transition timing, entry/exit interlocks and grounded service gestures.
- `adventure/world_extension.gd`: supplementary landmarks and native static collisions over the existing 310×205 m route/height data; no change to underlying wheel terrain.
- `adventure/camera_rig.gd`: over-shoulder, vehicle chase and interior views, obstruction handling and smooth handovers.
- `adventure/hud.gd`: restrained contextual prompts, status/gear/speed, minimap, objective and controls/service overlay.

## Interactions and detail

Bonnet, tailgate, both doors, padutha, fuel cap and battery actions use real simulation states and rendered hinges. A reach gesture accompanies nearby service actions; unavailable actions explain their actual interlock. All existing functions remain accessible in the service/control interface, with proximity and driving-state restrictions. Entry closes an open bonnet/tailgate only through explicit player actions; it must not silently drive an unsafe configuration. Exiting applies parking brake and neutral. Walking inputs cannot reach vehicle pedals. Repeated interaction keys cannot start duplicate transitions.

Keep the existing character proportions, facial presence and accepted locomotion. Outfit adaptation for seating is presentation integration, not another mundu fitting iteration; source research caches and launchers remain unchanged. Hands, feet and pelvis target actual seat/wheel/pedal coordinates, in the moving body frame. Fingers articulate around the controls. Camera and character follow the sprung body without adding independent jitter.

Enrich the loop with an estate departure area, tea loading point and roadside delivery shed, using the existing tea-delivery mechanical job. A visible tea sack appears in the rear when loaded. Landmarks, routes and objectives are data driven. Add a simple minimap, route labels and location feedback. Buildings, trees, furniture and the jeep block the walker; decorative grass does not. Preserve warm miniature-world materials and Kerala vegetation/architecture.

## Input and state

WASD moves on foot and drives only when seated; Shift jogs on foot. E is contextual interaction/enter/exit. Q cycles nearby actions; Tab opens service/controls. I operates assisted ignition while seated; Space toggles parking brake in the jeep. V cycles vehicle cameras. Existing drivetrain/body shortcuts remain available where appropriate and are documented in the help overlay. Escape releases the mouse and opens a pause overlay; closing the window saves/shuts down its local simulator cleanly.

State is explicit: on foot → approach/reach → entering → seated/driving → exiting → on foot; service gestures are cancellable while idle and do not steal movement indefinitely. Entry requires a stopped vehicle and a reachable driver's doorway. Exit requires stopped speed and a clear landing; otherwise retain the seat and explain why. A disconnected simulator releases drive inputs. Recovery cancels transitions and repositions safely.

## Verification

Test control ownership, proximity, duplicate requests, moving-entry/exit rejection, blocked exit, door independence and clean simulator shutdown. Native integration must actually walk, enter, start, release parking brake, drive/steer, stop, exit and operate bonnet/tailgate. Verify real hinge transforms, a persistent driver, wheel/pedal hand targets and terrain collision. Render entry, interior driving, service gestures and wider map views; inspect actual frames. Record startup/performance and meaningful limitations. Add a dedicated launcher and open the final scene for the user. No claim of AAA animation fidelity or a full open-world game follows from this slice.
