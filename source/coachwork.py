"""Reference-led pressed sheet metal and tailored canvas, before chassis remapping."""
def rebuild(g):
    import bpy, math
    import numpy as np
    from mathutils import Vector
    body=g['body']; hood=g['bonnet']; paint=g['paint']; steel=g['steel']; black=g['black']
    surface=g['surface']; box=g['box']; bar=g['bar']; bolt=g['bolt']; cyl=g['cyl']
    chrome=g['chrome']; canvas=g['canvas']; seam=g['seam']; glass=g['vinylglass']
    def tube(name,points,r,material,parent=None):
        # Dense loft samples need not become seven fillet samples each. Keep
        # the authored path within 0.35 mm while retaining its actual bends.
        def reduce(pts):
            if len(pts)<3:return pts
            ab=pts[-1]-pts[0];length=ab.length_squared
            distances=[(p-(pts[0]+ab*max(0,min(1,(p-pts[0]).dot(ab)/length)))).length if length else (p-pts[0]).length for p in pts]
            k=max(range(len(pts)),key=lambda i:distances[i])
            if distances[k]<=.00035:return [pts[0],pts[-1]]
            return reduce(pts[:k+1])[:-1]+reduce(pts[k:])
        return g['tube'](name,reduce([Vector(p)for p in points]),r,material,parent)
    def discard(*prefixes):
        for obj in list(bpy.data.objects):
            if any(obj.name==p or obj.name.startswith(p+'.') for p in prefixes): bpy.data.objects.remove(obj,do_unlink=True)
    def grid(name,rows,material,parent,solid=.003,bevel=0):
        width=len(rows[0]);vs=[p for row in rows for p in row]
        fs=[(i*width+j,i*width+j+1,(i+1)*width+j+1,(i+1)*width+j) for i in range(len(rows)-1) for j in range(width-1)]
        return surface(name,vs,fs,material,parent,solid,bevel)
    def prism(name,loop,y,depth,material,parent):
        n=len(loop);vs=[(x,y+d,z) for d in [-depth/2,depth/2] for x,z in loop]
        fs=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
        return surface(name,vs,[tuple(reversed(f))for f in fs],material,parent,0)

    def sampled_loops(outer,inner):
        # Match samples along straight spans too, avoiding giant folded quads.
        oo=[];ii=[]
        for k in range(len(outer)):
            a=Vector(outer[k]);b=Vector(outer[(k+1)%len(outer)])
            c=Vector(inner[k]);d=Vector(inner[(k+1)%len(inner)])
            count=max(1,math.ceil(max((b-a).length,(d-c).length)/.035))
            for t in np.linspace(0,1,count,endpoint=False):
                oo.append(tuple(a.lerp(b,float(t))));ii.append(tuple(c.lerp(d,float(t))))
        return oo,ii

    # A real bonnet shell: shallow crown, large rolled shoulders, full hinged skirts.
    discard('bonnet_steel_skin','bonnet_inner_lip','bonnet_inner_rib','engine_bay_side')
    def hood_profile(y):
        t=(y-.35)/1.17;w=.565-.014*t;h=1.262-.012*t
        points=[(-w,y,.878),(-w,y,1.142)]
        r=.10
        for a in np.linspace(math.pi,math.pi/2,13): points.append((-w+r+r*math.cos(a),y,h-r+r*math.sin(a)))
        for x in np.linspace(-w+r,w-r,25)[1:-1]:points.append((float(x),y,h+.012*(1-(x/(w-r))**2)))
        for a in np.linspace(math.pi/2,0,13):points.append((w-r+r*math.cos(a),y,h-r+r*math.sin(a)))
        points += [(w,y,1.142),(w,y,.878)]
        return points
    skin=grid('bonnet_steel_skin',[hood_profile(float(y)) for y in np.linspace(.35,1.52,31)],paint,hood,.004,.002)
    for s in [-1,1]:
        tube('bonnet_rolled_lower_hem',[(s*(.565-.014*t),.35+1.17*t,.881) for t in np.linspace(0,1,36)],.005,paint,hood)
        tube('bonnet_side_crease',[(s*(.569-.014*t),.39+1.08*t,1.037) for t in np.linspace(0,1,30)],.0025,paint,hood)
        tube('bonnet_inner_lip',[(s*(.565-.014*t-.006),.35+1.17*t,.889)for t in np.linspace(0,1,36)],.006,paint,hood)
        g['panel']('engine_bay_side',s*.493,[(.34,.84),(1.43,.84),(1.43,.995),(.34,.995)],paint,body,.006)
    # Front pressed lip follows the shoulder instead of a rectangular plate edge.
    tube('bonnet_front_return',hood_profile(1.516),.0045,paint,hood)
    # Windshield rests and stamped latch fittings sit on the actual skin.
    for s in [-1,1]:
        box('bonnet_screen_rest',(s*.30,.59,1.281),(.06,.045,.024),black,hood,.006)
        for y in [.58,1.24]:box('bonnet_latch_hook',(s*.558,y,1.045),(.012,.045,.025),chrome,hood,.004)
    discard('bonnet_latch_base','bonnet_latch','latch_ring')
    for s in [-1,1]:
        for y in [.58,1.24]:
            box('bonnet_latch_base',(s*.568,y,.885),(.018,.065,.04),chrome,body,.005)
            bar('bonnet_latch',(s*.57,y,.89),(s*.57,y,1.04),.008,black,body)
            g['torus']('latch_ring',(s*.57,y,1.027),.016,.004,chrome,body,'X',24)

    # One pressed face with true capsule openings and recessed lamp seats.
    discard('grille_bottom','grille_top','grille_lamp_cheek','grille_vertical_rib','grille_screw')
    loop=g['rounded_rectangle'](-.594,.594,.592,1.246,.065)
    plate=prism('pressed_grille',loop,1.478,.028,paint,body)
    def subtract(cutter):
        bpy.context.view_layer.update()
        mod=plate.modifiers.new('Punched steel opening','BOOLEAN');mod.operation='DIFFERENCE';mod.solver='EXACT';mod.object=cutter
        bpy.context.view_layer.objects.active=plate;bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter,do_unlink=True)
    for x in np.linspace(-.273,.273,7):
        hole=g['rounded_rectangle'](float(x)-.027,float(x)+.027,.685,1.124,.0265)
        subtract(prism('grille_slot_tool',hole,1.478,.15,black,body))
    for s in [-1,1]:
        cutter=cyl('lamp_seat_tool',(s*.475,1.478,1.123),.107,.15,black,body,'Y',64);subtract(cutter)
        # Recessed ring and a finer lens rib pattern, not thick silver rods.
        g['torus']('headlamp_pressed_seat',(s*.475,1.493,1.123),.113,.008,paint,body,'Y',64)
    mod=plate.modifiers.new('Rolled edges of grille openings','BEVEL');mod.width=.006;mod.segments=4
    plate.modifiers.new('Pressed grille normals','WEIGHTED_NORMAL')
    for obj in list(bpy.data.objects):
        if obj.name.startswith(('headlamp_rim','headlamp_lens','lens_fluting')):
            obj.location.z+=.108
            if obj.name.startswith('lens_fluting'):obj.scale.x=.5;obj.scale.y=.5
    discard('headlamp_lens_left','headlamp_lens_right','lens_fluting')
    lensmat=g['lamp'];lensmat.diffuse_color=(.48,.56,.58,.72)
    bsdf=lensmat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value=(.48,.56,.58,.72)
    bsdf.inputs['Alpha'].default_value=.72
    bsdf.inputs['Transmission Weight'].default_value=.25
    if hasattr(lensmat,'surface_render_method'):lensmat.surface_render_method='DITHERED'
    for s,side in [(-1,'left'),(1,'right')]:
        rows=[];reflector=[]
        for r in np.linspace(.001,.097,20):
            rows.append([(s*.475+r*math.cos(a),1.524+.016*(1-(r/.097)**2),1.123+r*math.sin(a))for a in np.linspace(0,math.tau,65)])
            reflector.append([(s*.475+r*math.cos(a),1.491+.020*(r/.097)**2,1.123+r*math.sin(a))for a in np.linspace(0,math.tau,65)])
        grid('headlamp_lens_'+side,rows,lensmat,body,.001)
        grid('headlight_reflector_'+side,reflector,chrome,body,.001)
        for x in np.linspace(-.08,.08,15):
            h=math.sqrt(.091**2-x*x)
            tube('headlight_glass_rib',[(s*.475+float(x),1.525+.016*(1-(x*x+z*z)/.097**2),1.123+float(z))for z in np.linspace(-h,h,15)],.00065,lensmat,body)
    for s in [-1,1]:
        for z in [.69,1.218]:bolt('grille_fastener',(s*.37,1.499,z),body,'Y',.006)
    badge=box('grille_badge_backing',(0,1.499,1.197),(.25,.008,.042),steel,body,.006)
    g['text']('grille_badge','Mahindra',(0,1.507,1.181),.033,g['labelmat'],body,rotation=(math.pi/2,0,math.pi))

    # Thin pressed fenders: radiused leading fold, rolled outer edge and upswept rear.
    discard('flat_fender','fender_lip','fender_brace','fender_fastener')
    discard('indicator_front_left','indicator_front_right')
    for s in [-1,1]:
        rows=[]
        for y in np.linspace(.32,1.59,45):
            rear=max(0,(.62-y)/.30);z=.865-.29*rear**2
            w=.818-.09*rear
            row=[(s*.493,float(y),z-.006),(s*(w-.025),float(y),z)]
            for a in np.linspace(math.pi/2,0,9):row.append((s*(w-.025+.025*math.cos(a)),float(y),z-.025+.025*math.sin(a)))
            row.append((s*w,float(y),z-.06))
            rows.append(row)
        grid('formed_front_fender',rows,paint,body,.003)
        # Leading downturned return follows a round bend; no thick slab.
        front=[]
        for a in np.linspace(0,math.pi/2,12):
            y=1.59+.022*math.sin(a);z=.843+.022*math.cos(a)
            front.append([(s*.494,y,z),(s*.795,y,z)])
        grid('fender_front_roll',front,paint,body,.003)
        box('fender_front_return',(s*.656,1.613,.787),(.324,.004,.112),paint,body,.006)
        tube('fender_pressed_bead',[(s*.783,float(y),.867) for y in np.linspace(.62,1.55,35)],.0022,paint,body)
        tube('fender_brace',[(s*.43,.47,.72),(s*.69,.74,.825),(s*.79,1.21,.838)],.010,steel,body)
        for y in [.66,1.32]:bolt('fender_fastener',(s*.65,y,.87),body,'Z',.006)
        # Period rectangular amber lamp at the leading corner, mounted on the fender.
        box('fender_signal_housing',(s*.704,1.603,.891),(.14,.038,.055),black,body,.009)
        box('indicator_front_'+('left'if s<0 else'right'),(s*.704,1.625,.892),(.125,.008,.041),g['amber'],body,.006)

    # Swept cowl shoulders and a curved doorway cut-out transition into the tub.
    discard('cowl_top','cowl_cheek','lower_sill','tub_quarter_-1','tub_quarter_1','tub_rolled_lip')
    for s in [-1,1]:
        rows=[]
        for t in np.linspace(0,1,17):
            y=.16+.19*t;w=.704-.139*t;h=1.288-.026*t;r=.072
            row=[(0,y,h+.01),(s*(w-r),y,h)]
            for a in np.linspace(math.pi/2,0,12):row.append((s*(w-r+r*math.cos(a)),y,h-r+r*math.sin(a)))
            row.append((s*w,y,.57))
            rows.append(row)
        grid('sculpted_cowl_'+str(s),rows,paint,body,.004)
        def cheek(y):return .704-.139*(y-.16)/.19
        vent=[(s*(cheek(y)+.004),y,z)for y,z in [(.18,.88),(.27,.88),(.27,1.04),(.18,1.04)]]
        surface('cowl_wing_vent',vent,[(0,1,2,3)],paint,body,.004,.004)
        tube('cowl_vent_gasket',[(s*(cheek(y)+.003),y,z)for y,z in [(.18,.88),(.27,.88),(.27,1.04),(.18,1.04),(.18,.88)]],.0025,black,body)
        cyl('cowl_vent_hinge',(s*(cheek(.18)+.009),.18,.96),.006,.15,chrome,body)
        coords=[(-1.58,.56),(-1.369,.64)]
        for a in np.linspace(2.47,.67,33):coords.append((-1.016+.44*math.cos(a),.367+.44*math.sin(a)))
        coords += [(-.54,.56),(-.32,.61),(-.405,.635),(-.46,.70),(-.49,.90),(-.50,1.10),(-.55,1.15),(-1.58,1.15)]
        g['panel']('shaped_rear_quarter_'+str(s),s*.72,coords,paint,body,.005)
        tube('tub_rolled_lip',[(s*.72,-1.57,1.15),(s*.72,-.56,1.15),(s*.72,-.51,1.10),(s*.72,-.49,.90),(s*.72,-.46,.70),(s*.72,-.405,.635),(s*.72,-.32,.61)],.011,paint,body)
        # Low threshold and body-side pressed character line.
        tube('doorway_threshold',[(s*.72,-.38,.608),(s*.72,.11,.608),(s*.70,.16,.64),(s*.69,.20,.70)],.009,paint,body)
        g['panel']('lower_sill',s*.713,[(-.44,.55),(.21,.55),(.21,.61),(-.32,.62)],paint,body,.012)
        # Rolled rear wheel arch visually resolves sheet thickness around the tyre.
        tube('rear_wheel_arch_bead',[(s*.726,-1.016+.44*math.cos(a),.367+.44*math.sin(a))for a in np.linspace(2.47,.67,45)],.006,paint,body)
        tube('rear_quarter_corner',[(s*.72,-1.56,.66),(s*.72,-1.58,.72),(s*.72,-1.58,1.10),(s*.72,-1.55,1.15)],.012,paint,body)

    # Tailored canvas with rounded shoulders, irregular tension folds and smaller windows.
    discard('canvas_roof','roof_sewn_binding','rain_sheet_lower_left','rain_sheet_lower_right','rain_sheet_upper_left','rain_sheet_upper_right','rain_sheet_edge_left','rain_sheet_edge_right','rain_sheet_window_left','rain_sheet_window_right','rain_sheet_window_binding_left','rain_sheet_window_binding_right','rear_sheet_bottom','rear_sheet_top','rear_sheet_edge','rear_clear_window')
    def roofz(x,y):
        shoulder=.085*(abs(x)/.758)**5
        sag=.006*math.sin(math.pi*(y+.67)/.84)**2
        fold=.0015*math.sin(x*39+y*11)*(abs(x)/.758)**4
        return 1.957-shoulder-sag+fold
    def headerz(x):
        if abs(x)<=.655:return 1.922
        return 1.867+math.sqrt(max(0,.055**2-(abs(x)-.655)**2))
    rows=[]
    for t in np.linspace(0,1,49):
        blend=min(1,float(t)/.18);blend=blend*blend*(3-2*blend)
        row=[]
        for u in np.linspace(-1,1,49):
            x=float(u)*(.72+.038*blend);z0=headerz(x)
            y0=.28-.2*(z0-1.28)+.012;y=y0*(1-t)-1.59*t
            row.append((x,float(y),z0*(1-blend)+roofz(x,y)*blend))
        rows.append(row)
    grid('canvas_roof',rows,canvas,body,.004)
    header=g['empty']('roof_front_header',parent=body)
    tube('weather_header_binding',[(float(x),.28-.2*(headerz(float(x))-1.28)+.012,headerz(float(x)))for x in np.linspace(-.72,.72,65)],.006,seam,header)
    for obj in bpy.data.objects:
        if obj.name.startswith('hood_longitudinal_rail'):obj.location.z-=.025
    for s in [-1,1]:
        tube('roof_sewn_binding',[(row[0] if s<0 else row[-1])for row in rows],.004,seam,header)
    # A rounded rectangle window is a cut-out in one continuously draped sheet.
    for s,side in [(-1,'left'),(1,'right')]:
        parent=bpy.data.objects['curtain_'+side]
        # Parameters u across the back quarter, v vertically; sample perimeter loops
        # so the cloth surrounding the aperture is not four overlapping boxes.
        outer=g['rounded_rectangle'](-1.59,-.63,1.14,1.88,.006)
        inner=g['rounded_rectangle'](-1.45,-.76,1.44,1.755,.043)
        outer,inner=sampled_loops(outer,inner)
        def point(y,z,extra=0):
            u=(y+1.59)/.96;v=(z-1.14)/.74
            wrinkle=.003*math.sin(21*u+5*v)*math.sin(math.pi*v)+.002*math.sin(37*u-8*v)*math.sin(math.pi*u)*math.sin(math.pi*v)
            belly=.004*math.sin(math.pi*u)*math.sin(math.pi*v)
            z += (roofz(s*.746,y)+.006-1.88)*max(0,(z-1.82)/.06)
            return (s*(.746+wrinkle+belly+extra),y,z)
        rings=[]
        for t in np.linspace(0,1,13):
            rings.append([point(a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t)for a,b in zip(outer,inner)])
        for ring in rings:ring.append(ring[0])
        grid('tailored_side_canvas_'+side,rings,canvas,parent,.003)
        tube('canvas_top_seal_'+side,[(s*.746,float(y),roofz(s*.746,float(y))+.002)for y in np.linspace(-.63,-1.59,40)],.008,seam,parent)
        # Slightly puckered flexible window; border follows the opening.
        vs=[point(y,z,.001)for y,z in inner]
        surface('rain_sheet_window_'+side,vs,[tuple(range(len(vs)))],glass,parent,.001)
        tube('rain_sheet_window_binding_'+side,[point(y,z,.004)for y,z in inner+[inner[0]]],.004,seam,parent)
        for yy in np.linspace(-1.51,-.70,12):
            bar('canvas_bottom_stitch',point(float(yy),1.163,.005),point(float(yy)+.014,1.163,.005),.00065,g['thread'],parent)
        for yy in [-1.54,-.68]:
            # Flat leather/canvas tie tabs at stressed lower corners.
            g['panel']('canvas_tie_tab',s*.756,[(yy-.016,1.16),(yy+.016,1.16),(yy+.016,1.23),(yy-.016,1.23)],seam,parent,.002)
    rear=bpy.data.objects['curtain_rear']
    outer=g['rounded_rectangle'](-.745,.745,1.14,1.88,.005)
    inner=g['rounded_rectangle'](-.53,.53,1.40,1.73,.045)
    outer,inner=sampled_loops(outer,inner)
    rings=[]
    for t in np.linspace(0,1,12):
        row=[]
        for a,b in zip(outer,inner):
            x=a[0]*(1-t)+b[0]*t;z=a[1]*(1-t)+b[1]*t
            y=-1.593-.003*math.sin(x*19+z*8)*math.sin((z-1.14)*math.pi/.74)
            z += (roofz(x,-1.59)+.006-1.88)*max(0,(z-1.80)/.08)
            row.append((x,y,z))
        row.append(row[0]);rings.append(row)
    grid('tailored_rear_canvas',rings,canvas,rear,.003)
    tube('canvas_top_seal_rear',[(float(x),-1.594,roofz(float(x),-1.59)+.002)for x in np.linspace(-.745,.745,49)],.008,seam,rear)
    surface('rear_clear_window',[(x,-1.596,z)for x,z in inner],[tuple(range(len(inner)))],glass,rear,.001)
    tube('rear_window_binding',[(x,-1.601,z)for x,z in inner+[inner[0]]],.004,seam,rear)
    # Soft doors use the same tailored treatment, with a flexible rounded window.
    for s,side in [(-1,'left'),(1,'right')]:
        discard(*[prefix+'_'+side for prefix in ['door_canvas_lower','door_canvas_rear','door_canvas_top','door_canvas_front','door_vinyl_window','door_binding','door_stitch']])
        parent=bpy.data.objects['door_'+side]
        raw=g['rounded_rectangle'](-.62,.24,.70,1.88,.025)
        outer=[]
        for y,z in raw:
            u=(y+.62)/.86
            low=-.53-.09*min(1,(z-.69)/.46)
            high=.24-.11*max(0,(z-1.30)/.58)
            outer.append((low+u*(high-low),z))
        inner=g['rounded_rectangle'](-.51,.08,1.41,1.785,.045)
        outer,inner=sampled_loops(outer,inner)
        def doorpoint(y,z,extra=0):
            u=(y+.62)/.86;v=(z-.69)/1.19
            offset=.004*math.sin(24*u+8*v)*math.sin(math.pi*v)+.009*math.sin(math.pi*u)*math.sin(math.pi*v)
            return (s*(.75+offset+extra),y,z)
        rows=[]
        for t in np.linspace(0,1,17):
            row=[doorpoint(a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t)for a,b in zip(outer,inner)]
            row.append(row[0]);rows.append(row)
        grid('tailored_soft_door_'+side,rows,canvas,parent,.003)
        surface('door_vinyl_window_'+side,[doorpoint(y,z,.001)for y,z in inner],[tuple(range(len(inner)))],glass,parent,.001)
        tube('soft_door_window_seam_'+side,[doorpoint(y,z,.004)for y,z in inner+[inner[0]]],.0035,seam,parent)
        g['tape']('door_binding_'+side,[doorpoint(y,z,.005)for y,z in outer+[outer[0]]],.017,seam,parent)
    # Slim utility seats, shallow transmission cover and closed pedal footwells.
    discard('front_seat_cushion','front_seat_back','seat_leg','seat_stitched_seam','seat_back_stitch','transmission_tunnel','tub_floor','steering_column')
    box('tub_floor',(0,-.61,.56),(1.4,1.94,.035),paint,body,.007)
    bpy.data.objects['fuel_tank'].location.z=.445
    for obj in bpy.data.objects:
        if obj.name.startswith('fuel_tank_strap'):obj.location.z=.338
    bpy.data.objects['fuel_filler_neck'].data.splines[0].points[-1].co.z=.535
    discard('fuel_line')
    tube('fuel_line',[(-.2,-.8,.455),(-.31,-.1,.49),(-.34,.30,.49),(-.34,.4,.77),(-.28,.62,.9)],.006,g['copper'],body)
    box('transmission_tunnel',(0,-.1,.635),(.26,.77,.12),paint,body,.022)
    surface('pedal_toeboard',[(-.65,.09,.575),(.65,.09,.575),(.65,.32,.69),(-.65,.32,.69)],[(0,1,2,3)],paint,body,.005)
    for s in [-1,1]:
        x=s*.37
        box('front_seat_cushion',(x,-.32,.795),(.445,.445,.085),g['seatmat'],body,.025)
        back=box('front_seat_back',(x,-.555,1.04),(.445,.075,.42),g['seatmat'],body,.023);back.rotation_euler.x=-.06
        for yy in [-.48,-.15]:
            for xx in [-.15,.15]:bar('seat_leg',(x+xx,yy,.58),(x+xx,yy,.753),.012,steel,body)
        for xx in [-.13,.13]:
            tube('seat_stitched_seam',[(x+xx,-.50,.839),(x+xx,-.32,.839),(x+xx,-.14,.839)],.0007,g['thread'],body)
        g['panel']('footwell_side',s*.66,[(.10,.57),(.32,.69),(.32,.93),(.19,.93)],paint,body,.005)
        g['panel']('wheelwell_inner',s*.425,[(-1.49,.56),(-.59,.56),(-.59,.89),(-1.49,.89)],paint,body,.005)
        for y in [-1.49,-.59]:box('wheelwell_end',(s*.57,y,.725),(.29,.005,.33),paint,body,.005)
    box('rear_lower_valance',(0,-1.59,.65),(1.4,.025,.20),paint,body,.014)
    # Centered carrier supported by the gate, rather than a floating wheel.
    gate=g['gate']
    box('spare_carrier_base',(0,-1.624,1.01),(.24,.018,.24),steel,gate,.009)
    for x in [-.075,.075]:
        box('spare_gate_reinforcement',(x,-1.565,.96),(.035,.025,.32),steel,gate,.005)
        for z in [.93,1.09]:
            bar('spare_carrier_standoff',(x,-1.635,z),(x,-1.735,z),.015,steel,gate)
            bolt('spare_carrier_bolt',(x,-1.744,z),gate,'Y',.01)
    box('spare_carrier_hub_plate',(0,-1.738,1.01),(.18,.012,.20),steel,gate,.008)
    for name in ['gear_lever','transfer_lever']:bpy.data.objects[name].location.z-=.10
    for name in ['clutch_pedal','brake_pedal','accelerator']:bpy.data.objects[name].location.z-=.055
    bpy.data.objects['steering_wheel'].location.z-=.035
    bar('steering_column',(.37,.23,1.0),(.37,.04,1.235),.018,steel,body)
    # Wipers: flat sprung arms and a parallel spine/rubber blade, on the glass plane.
    discard('wiper_arm','wiper_blade')
    for s,side in [(-1,'left'),(1,'right')]:
        parent=bpy.data.objects['wiper_'+side];x=s*.27
        def glass_y(z):return .28-.2*(z-1.28)
        def strip(name,z0,z1,width,thickness,material,offset):
            a=Vector((x,glass_y(z0)+offset,z0));b=Vector((x,glass_y(z1)+offset,z1));d=b-a
            obj=box(name,(a+b)*.5,(width,thickness,d.length),material,parent,.001)
            obj.rotation_euler=d.to_track_quat('Z','Y').to_euler()
        strip('wiper_arm_'+side,1.322,1.58,.011,.004,steel,.021)
        strip('wiper_blade_'+side,1.465,1.695,.014,.006,black,.019)
        strip('wiper_blade_spine_'+side,1.48,1.68,.006,.004,steel,.023)
        cyl('wiper_pivot_cap',(x,glass_y(1.32)+.024,1.32),.013,.013,chrome,parent,'Y',24)
    # Muted period finishes; geometry supplies the highlight instead of brass-like colour.
    g['cream'].diffuse_color=(.49,.48,.42,1)
    g['cream'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.49,.48,.42,1)
    g['root']['coachwork_revision']='rounded pressed metal and tailored canvas'
