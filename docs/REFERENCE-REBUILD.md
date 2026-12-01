# Reference-led front assembly pass

The user's cream front-view Jeep is the primary visual target for the bonnet corners, indicator height and rectangular mirrors. Earlier Mahindra side/rear photographs govern the utility body, canvas and centred spare. These references span modified vehicles; they are not a single authenticated 1980 factory trim. No photograph supplies reliable absolute track or wheelbase measurements.

Measured/observed problems:

- The front photograph has a broad, shallow glass opening with a more substantial lower metal rail than the prototype.
- The prototype's approximately 606 mm outer windscreen height is slightly larger than the roughly 572 mm CJ3B frame-height reference in Bestop's installation drawing. Its roughly 480 mm glass opening is the larger visual error. Target outer height 575 mm and glass height 430 mm, retaining the body's fitted width and 60 mm formed depth.
- The screen base is 120 mm forward of the cowl's wide rear edge, leaving its ends unsupported. The firewall is 1.35 m wide where the cowl has narrowed to about 1.20 m, exposing its outer corners. Rebuild the cowl and seat the frame at the broad rear edge; trim internal panels to the skin envelope.
- Bonnet buffers must move from mid-bonnet to the front outer corners indicated by the user, about 100 mm behind the leading edge. Their feet must conform to the curved bonnet skin. Placement is taken from the user reference, not forced to satisfy the previous folded-frame contact test.
- Radiator side returns are missing between the tapered front face and the wings. Close these with formed steel panels; keep the serviceable bonnet separate with a small shut line.
- Indicators now need a further 15 mm reduction in height, while retaining supported mount plates on the downturned wing faces.
- Round, long-stalk mirrors differ from the rectangular, close-mounted reference. Replace them with rounded rectangular housings, rear-facing reflective surfaces, ball joints, stems and cowl mounting plates.
- Front tyre/shock interference was reproduced at steering lock. The inboard shock mounts remove the sampled intersection. Wheel centres remain on the 1.30 m-track, 2.3114 m-wheelbase mechanical baseline; this is not an assertion of factory dimensions or the modified reference's track.

Implementation ownership:

1. front_fit.py owns bonnet, grille and inner-apron fitting.
2. stance_fit.py owns bonnet buffers, indicator mounts and damper mounts.
3. reference_details.py owns the cowl, radiator side returns, windscreen/wipers, mirrors and leading canopy fit.
4. assembly_fit.py invokes these after the chassis/body remap.

Verification must cover measured glass/frame bounds, firewall containment, cowl seating, outer front buffer placement, supported indicators, closed radiator returns and rectangular mirror dimensions. Native checks cover left/right steering sweep with 60 mm compression, wiper movement/park/plane, lamp states, panel motion and actual starting/driving. Inspect front, side, bonnet, cowl, under-headlamp and folded views. A mesh/sample test alone does not establish photographic fidelity.

Sources: supplied user photos; Bestop Tigertop installation drawing at https://www.kaiserwillys.com/app/themes/kaiserwillys/assets/images/wysiwyg/51402-Install-Guide.pdf ; hood-block function/dimensions at https://cj3b.info/RedmondHood.html .
