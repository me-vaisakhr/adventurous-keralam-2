# Monsoon Jeep — autonomous design, 23 November 2026

User explicitly authorizes design and implementation without interim approval. Build a new Jeep and a new Kerala miniature-world scene; leave previous Godot and Three.js versions untouched for comparison.

## Chosen direction
An early-1980s Mahindra/Willys CJ-derived estate utility Jeep: olive enamel, warm cream steel wheels, charcoal cotton padutha with stitched borders, roll-up side/rear sheets and framed soft doors with transparent flexible windows. 91-inch-wheelbase high-bonnet silhouette, seven-slot grille, round lamps, flat fenders, right-hand-drive utilitarian cabin, separate ladder chassis, solid axles, leaf packs, drums, gearbox and transfer case. Geometry is authored from primitives and custom surfaces in Blender, not copied from the prior Jeep. Meter units, explicit articulation pivots and material separation.

Art follows the supplied image's warm detailed diorama, soft light, dense foliage and restrained depth of field. Kerala buildings/plants replace its Japanese motifs. Three camera modes: miniature world, orbit inspection and driver. Choose graphics quality over copying the original flat-shaded mesh.

## Mechanical and interaction brief
Reuse the proven simulation backend for diesel, transmission, clutch, 4x4/hubs and wheel contact; author a separate runtime presentation for the new body. New model fits documented dimensions and axle positions. Compare with the previous runtime without editing it. Keyboard simplified: W/S drive/brake; A/D steer; E/Q or 1–4/N/R gears; I ignition; C glow; K crank; Space parking brake; J transfer; Y hubs. Mouse-accessible controls and automatic start sequence are also provided, with visible progress/errors. Manual starting remains available.

Bonnet opens on rear hinge, front soft doors on forward posts, side-hinged rear gate carries spare. Curtains change down/rolled/removed configurations without making the top or frame disappear accidentally. Windshield folds only with roof/doors clear. Rain mode visibly affects world, sheets, light and ground grip. Battery connection affects starting; engine bay shows engine, radiator/fan, alternator/belt, battery/terminals, loom, fuel lines, hoses, air filter, firewall and mechanical links. Spring/damper visuals track actual axle/body movement. Steering wheel, road wheels, levers, pedals, key, lamps, wiper and instrument faces move with state.

## Acceptance and boundaries
Original simulations are calibrated game models, not engineering-certified mechanical replicas. Historical references guide construction; exact trim/year authenticity is not claimed. Test keyboard turning as actual trajectory plus model alignment; test hinges, curtains, battery/start, transmission/4x4 and source-driven vibration. Inspect native Godot frames, cabin and open engine bay. Provide working project, launch script, authored Blender source, GLB, controls, comparison notes and previews. No fake functionality labels for merely visible components. Full life simulation is not part of this vehicle comparison.
