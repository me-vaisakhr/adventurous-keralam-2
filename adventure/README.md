# Monsoon · The road home

One native Godot scene connects the existing character, articulated estate jeep and Kerala roads. Start outside the driver's door, explore on foot, climb in, start the diesel, drive, park and get out to operate the jeep. The original standalone Jeep and human study launchers remain available.

Double-click **[Play Monsoon Adventure.command](../Play%20Monsoon%20Adventure.command)**. Godot and Node are already installed on this Mac; the launcher starts its own local mechanical process. No package install or internet connection is needed to play. The equivalent Godot scene is `res://adventure/adventure.tscn`.

## First drive

Approach the right-hand driver's door and press **E**. After climbing in, press **I** and wait for glow heating and cranking to finish. Press **Space** to release the parking brake, then **W** to accelerate. **S** brakes and **A/D** steer. Automatic shifting is the default. Stop and press **E** to step out; the character applies the parking brake and selects neutral.

The engine card keeps **Preheating**, **Cranking**, **Running**, or a concrete failed-start explanation visible. Heating shows glow-plug progress; cranking shows elapsed start budget. Cancellation and an ordinary engine stop do not produce a false failed-start warning.

Hold **Alt** to use the dashboard's **D / N / R** buttons, then release Alt to return to driving. **D** is forward; **R** reverses; **N** is neutral. In both D and R, **W accelerates and S brakes**. Stop before changing direction. The selected range and its instructions stay on screen. Forward selection is blocked while still reversing, including through neutral or the manual gear keys.

The bonnet, doors, tailgate and fuel cap must be closed before driving. If something is open, the prompt identifies it. Exterior controls require the character nearby. A blocked exit or moving jeep keeps the character seated and explains why.

Nearby actions outline and tint the **actual selected part**: the door, bonnet, gate, cap, hub, curtain or seat. **Q** changes the selection and **E** performs it; **Tab** lists nearby actions and their restrictions. Highlights follow hinges and canvas movement. Removed front doors use the seat as the boarding cue.

For a **front passenger** seat, approach the left doorway. For either **rear bench**, open the tailgate and roll up the rear padutha on foot, then choose the bench with Q or Tab. Rear boarding and exit leave the gate open; operate it separately from outside. A loaded tea sack must be unloaded before using the rear footwell. Riders can look around and exit while stopped; only the driver operates vehicle controls.

## Controls

| Input | On foot / shared | Seated |
| --- | --- | --- |
| W A S D | Camera-relative walk | Throttle, steer and brake |
| Shift | Jog | Manual clutch |
| Mouse | Look around; click the game to capture | Look around; interior free look |
| Hold Alt | Temporarily use the pointer | Click D/N/R, transfer or engine controls |
| E or F | Selected interaction / enter | Stop and exit |
| Q | Next nearby interaction | Downshift in manual mode |
| I | — | Assisted diesel start / stop |
| Space | — | Parking brake |
| V | Close / wide follow | Chase / interior / orbit |
| Tab | Nearby service and controls | Vehicle controls; auto/manual selection |
| M | Route map; click to set a waypoint | Route map |
| Esc | Pause / resume; close map first | Pause / resume; close map first |
| T | Clear afternoon / monsoon shower | Same |
| F8 | Mute / unmute | Same |
| F9 or Backspace | Recover and repair at workshop | Same |
| 1–4; N / R | — | Manual forward gears; select neutral / reverse |
| = / Page Up, − / Page Down | — | Shift up / down |
| C / K / X | — | Manual glow / crank / stop knob |
| J | — | Transfer case |
| L / B / comma / period | — | Lamps / wipers / indicators |

Choose **Automatic gearbox** or **Manual gearbox** in Tab controls. Number keys and sequential shifts select manual mode; its D/N/R display follows the actual gear choice. To return to automatic shifting, choose Automatic and D.

Use **2H on roads and firm ground**, **4H on loose or wet gravel and mud**, and **4L for slow steep ground or deep mud**. Stop before changing transfer range. For 4H/4L, park, step out and use **Lock front hubs** beside a front wheel first. Then return to the driver seat and hold Alt to select 4H or 4L. The card reports locked/free hubs and gives guidance for the current road surface. The prototype's hub service sets both front hubs together. It never engages 4×4 automatically.

## The estate loop

Explore approximately **310 × 205 m** of shared terrain: tarred village lanes, laterite hill roads, mud and the monsoon track. The added depot, shed, paddy and palms extend the existing test world. Buildings, trees, furniture, boundary walls and the parked jeep block walking; decorative grass does not. The native terrain follows the same height function as the tyres.

The initial marker leads west to **Kurinji tea depot**. Park in the loading area, step out, approach the rear and use **Q** or **Tab** to open the tailgate and roll the rear padutha. Select **Load tea sack**. Close the gate, enter and follow the marker to the weighing shed. Repeat the rear interaction to unload and earn **₹120**. Cargo visibility and vehicle mass use the actual mechanical job state. The free-roaming routes remain open after delivery.

Nearby service includes bonnet, both soft doors, fitting/removing doors, tailgate, independent rear curtain, side curtains/roof configuration, fuel cap, battery cable, front hubs, folding windscreen, cowl vents and paint. Battery work requires a stopped engine and open bonnet. Refilling requires the workshop, engine off and cap open. Mechanical restrictions are shown beside disabled actions.

## Presentation and scope

The person uses the accepted fixed adult rig and frozen standing/walking/jogging/seated cloth caches. This integration does **not edit the human research assets**. Separate pelvis, foot and support-hand paths fit the real step, sill and seat. Front occupants pull the inner door rail after sitting; inward-facing rear occupants retain the seated torso beneath the roof. Driver fingers follow the same interpolated wheel angle that is rendered, with planted grips and outward regrips. The ignition reach goes below the wheel. Fuel-cap twisting, bonnet handling, gate swinging and canvas rolling use separate contact timelines. The padutha hand path moves continuously from strap to hem, roll/unroll and fastening.

Live two-bone targeting fits these paths to the accepted rig. For the two front seats, the game interpolates a folded mundu fitted to 181 boarding poses per side. The inside fold follows the raised knee, the lap clears the steering wheel, and the seated fit continues from the final entry pose. Exit replays the fitted sequence in reverse. Finger articulation, facial presence, recorded footsteps, sprung-body seating and an interior headless body mesh support the shared scene.

The original diesel audio, suspension, drive train, transfer case, hubs, wear, fuel, electrical system, lamps, odometer, weather and existing collision/damage presentation remain driven by the original local simulator. Each window owns its simulator. The new save is **`adventure/adventure-progress.json`**, separate from the standalone Jeep save. It stores the original location/fuel/charge/wear/mileage/cargo subset; clothing and full body configuration are not persistent.

This is an exploration and vehicle-interaction prototype. It has one fixed character and one drivable jeep, authored interactions and proxy colliders. It does not include traffic, NPC crowds, a combat system, character ragdolls, full repair/disassembly or general real-time cloth contact for every pose. The clothing is cached presentation adapted to the seat; it is not a new cloth simulator or an AAA animation system.

## Verification and sources

The [front-seat mundu playthrough](review/interaction-v3/boarding-mundu.mp4) shows the footpeg transfer, interior controls and exit through the live game controller. The native review images and machine-readable checks live in **`adventure/review/`**. `performance.json` records real rendered frame times, separately from capture and headless test speeds. `validation.json` lists tested scenarios and known limits. Contract and full-simulation scenarios are under **`adventure/tests/`**.

**[Watch the 38-second native playthrough](review/playthrough.mp4)** for entry, diesel starting, exterior/interior driving, exit, bonnet/tailgate service, map and rain, with the actual game audio. It uses live controller input and the mechanical bridge, with no teleport staging.

**[Watch the updated 64-second playthrough](review/interaction-v2/playthrough.mp4)** for the revised occupants and feedback. **[The review notes](review/interaction-v2/README.md)** include all four seats and contact phases, actual-part highlights, ignition/D/N/R screenshots, live contact measurements and current performance. The original 38-second clip documents the earlier build.

Run a complete keyboard flow with:

```sh
godot --headless --path . --log-file /tmp/monsoon-integration.log \
  --script res://adventure/tests/integration.gd -- --test-session
```

Original footstep recording credits and licence evidence are in **[AUDIO-SOURCES.md](assets/AUDIO-SOURCES.md)**. The human research documentation retains original character/motion provenance. The map and vehicle reuse the project's existing authored assets.

Movement/contact references and exact limitations are in **[the occupant design](../docs/superpowers/specs/2026-11-27-jeep-occupant-actions-design.md)**. The recorded test evidence is kept separately from renderer performance; headless test FPS is not a game performance measurement.

### Editable drainage bank

Launch **Play Drainage Bank Pilot.command** from the source game folder. It opens the surveyed north estate with a four-metre editable patch just southeast of the depot, centred at world X 36, Z 364. Walk to the ditch by the approach road and use **E** three times when “Cut drainage bank” appears. The new ground supports walking, driving and the depot animals. Reopening the pilot restores the cuts.

This launcher uses the macOS editor from the [official Voxel Tools 1.7 release](https://github.com/Zylann/godot_voxel/releases/tag/v1.7), built on Godot 4.7.2. Extract it and name its app **Voxel Tools.app** beside the launcher, install it as **/Applications/Godot Voxel Tools.app**, or point the environment variable **KERALAM_VOXEL_GODOT** to its executable. The launcher also recognizes the staged evaluation copy under /tmp. The regular game still uses stock Godot. The separate files `user://estate-drain-v1.json` and `user://estate-voxel-jeep.json` retain the drainage pilot’s terrain and vehicle.
