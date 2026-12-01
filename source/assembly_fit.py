"""Closed wheel houses, usable entry/seating and fixed rear lamp pillars."""
def rebuild(g):
    import bpy,math
    import numpy as np
    from mathutils import Vector
    body=g['body'];paint=g['paint'];steel=g['steel'];black=g['black'];chrome=g['chrome']
    box=g['box'];bar=g['bar'];surface=g['surface'];cyl=g['cyl'];bolt=g['bolt'];tube=g['tube']
    def discard(*names):
        for o in list(bpy.data.objects):
            if any(o.name==n or o.name.startswith(n+'.')for n in names):bpy.data.objects.remove(o,do_unlink=True)
    def grid(name,rows,material,parent=body):
        n=len(rows[0]);vs=[v for row in rows for v in row]
        fs=[(i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j)for i in range(len(rows)-1)for j in range(n-1)]
        return surface(name,vs,fs,material,parent,.004)
    # Raise the fender envelope without lifting the chassis or axles.
    raised=('formed_front_fender','fender_front_roll','fender_front_return','fender_pressed_bead','fender_fastener','fender_signal_housing','indicator_front','bonnet_latch_base','bonnet_latch','latch_ring','bonnet_latch_hook')
    for o in list(bpy.data.objects):
        if o.name.startswith(raised):o.location.z+=.055
        if o.name.startswith(('bonnet_rolled_lower_hem','bonnet_inner_lip')):o.location.z+=.055
        if o.name in {'bonnet_steel_skin','bonnet_front_return'}:
            if o.type=='MESH':
                for v in o.data.vertices:
                    if v.co.z+g['ORIGIN']['bonnet'].z<.98:v.co.z+=.055
            elif o.type=='CURVE':
                for sp in o.data.splines:
                    for p in sp.points:
                        if p.co.z+g['ORIGIN']['bonnet'].z<.98:p.co.z+=.055
    discard('fender_brace')
    for s,side in [(-1,'left'),(1,'right')]:
        rows=[]
        for y in np.linspace(.345,1.59,20):
            rows.append([(s*x,float(y),z)for x,z in [(.34,.43),(.34,.65),(.34,.75),(.43,.82),(.493,.935)]])
        grid('front_inner_apron_'+side,rows,paint)
        bar('fender_support_'+side,(s*.43,.60,.49),(s*.74,.85,.909),.009,steel,body)
        tube('bonnet_fender_seal_'+side,[(s*(.565-.014*(y-.35)/1.17),float(y),.925)for y in [.36,1.50]],.007,black,body)
    # The service prop ends in actual sockets on the apron and bonnet skin.
    box('bonnet_prop_base_plate',(.475,1.05,.930),(.045,.065,.018),paint,body,.003)
    g['empty']('bonnet_prop_base',(.47,1.05,.944),body)
    box('bonnet_prop_socket_plate',(.43,.91,1.248),(.055,.055,.012),paint,g['bonnet'],.003)
    socket=g['empty']('bonnet_prop_socket',(.43,.91,1.240),g['bonnet'])
    g['sphere']('bonnet_prop_socket_ball',(.43,.91,1.240),(.006,.006,.006),chrome,socket)
    cyl('radiator_filler_neck',(.1,1.33,1.205),.018,.035,chrome,body)
    # A continuous, simple outline replaces the old triangular lower cut-outs.
    discard('shaped_rear_quarter_-1','shaped_rear_quarter_1','rear_wheel_arch_bead','tub_rolled_lip','lower_sill','doorway_threshold')
    r=.49;low=.56;a=math.asin((low-.367)/r)
    for s,side in [(-1,'left'),(1,'right')]:
        coords=[(-1.58,low)]
        coords += [(-1.016+r*math.cos(t),.367+r*math.sin(t))for t in np.linspace(math.pi-a,a,49)]
        coords += [(-.54,.56),(-.32,.70),(-.405,.715),(-.46,.78),(-.49,.94),(-.50,1.10),(-.55,1.15),(-1.58,1.15)]
        g['panel']('shaped_rear_quarter_'+str(s),s*.72,coords,paint,body,.006)
        tube('rear_wheel_arch_bead',[(s*.726,-1.016+r*math.cos(t),.367+r*math.sin(t))for t in np.linspace(math.pi-a,a,33)],.006,paint,body)
        tube('tub_rolled_lip',[(s*.72,-1.57,1.15),(s*.72,-.56,1.15),(s*.72,-.51,1.10),(s*.72,-.49,.94),(s*.72,-.46,.78),(s*.72,-.405,.715),(s*.72,-.32,.70)],.009,paint,body)
        g['panel']('entry_sill_'+side,s*.713,[(-.44,.55),(.21,.55),(.21,.70),(-.32,.70)],paint,body,.018)
        tube('entry_sill_return_'+side,[(s*.72,-.38,.70),(s*.72,.11,.70),(s*.70,.16,.72),(s*.69,.20,.78)],.008,paint,body)
    # Floor and seats are sized together, not independently scaled cushions.
    discard('tub_floor','pedal_toeboard','footwell_side','front_seat_cushion','front_seat_back','seat_leg','seat_stitched_seam')
    box('tub_floor',(0,-.61,.62),(1.4,1.94,.035),paint,body,.007)
    surface('pedal_toeboard',[(-.65,.09,.635),(.65,.09,.635),(.65,.32,.74),(-.65,.32,.74)],[(0,1,2,3)],paint,body,.005)
    for s,side in [(-1,'passenger'),(1,'driver')]:
        x=s*.37
        box('seat_cushion_'+side,(x,-.32,.865),(.445,.445,.10),g['seatmat'],body,.027)
        back=box('seat_back_'+side,(x,-.555,1.145),(.445,.085,.48),g['seatmat'],body,.026);back.rotation_euler.x=.10
        box('seat_underframe_'+side,(x,-.32,.805),(.43,.42,.025),steel,body,.006)
        for y in [-.48,-.15]:
            for xx in [-.15,.15]:
                bar('seat_leg',(x+xx,y,.635),(x+xx,y,.795),.013,steel,body)
                box('seat_floor_foot',(x+xx,y,.637),(.065,.065,.012),steel,body,.004)
                bolt('seat_mount_bolt',(x+xx,y,.647),body,'Z',.006)
        for xx in [-.13,.13]:tube('seat_stitched_seam',[(x+xx,-.50,.916),(x+xx,-.14,.916)],.0007,g['thread'],body)
        g['panel']('footwell_side',s*.66,[(.10,.62),(.32,.74),(.32,.94),(.19,.94)],paint,body,.005)
    bar('steering_lower_shaft',(.37,.23,1.0),(.45,.28,.56),.012,steel,body)
    g['sphere']('column_universal_joint',(.37,.23,1.0),(.025,.025,.025),steel,body)
    box('steering_box_housing',(.45,.28,.56),(.11,.12,.13),steel,body,.018)
    # Keep the fuel tank between the frame rails and clear of the rear axle.
    discard('fuel_tank','fuel_tank_strap','fuel_filler_neck','fuel_line')
    ty=-.73/(1+(2.3114-2.032)/2/.6)
    mount=g['empty']('fuel_tank_mount',(0,ty,.50),body)
    box('fuel_tank',(0,ty,.50),(.66,.42,.16),steel,mount,.025)
    for x in [-.27,.27]:
        tube('fuel_tank_strap',[(x,ty-.22,.57),(x,ty-.22,.415),(x,ty+.22,.415),(x,ty+.22,.57)],.009,chrome,mount)
        for y in [ty-.18,ty+.18]:bar('tank_frame_bracket',(x,y,.57),(math.copysign(.42,x),y,.49),.012,steel,mount)
    tube('fuel_filler_neck',[(-.715,-1.39,.98),(-.52,-1.35,.81),(-.36,-1.18,.65),(-.35,-.82,.57),(-.31,-.62,.56)],.034,steel,body)
    tube('fuel_line',[(-.2,-.59,.50),(-.31,-.1,.49),(-.34,.30,.49),(-.34,.4,.77),(-.28,.62,.9)],.006,g['copper'],body)
    # Fixed rear corner panels carry the lamps; only the narrower central gate moves.
    discard('tailgate_panel','tailgate_pressed_rib','tailgate_latch','tailgate_hinge','tail_lamp_left','tail_lamp_right','rear_reflector','rear_lower_valance')
    gate=g['gate']
    box('tailgate_panel',(0,-1.59,.885),(1.05,.03,.49),paint,gate,.018)
    for z in [.70,1.06]:box('tailgate_pressed_rib',(0,-1.612,z),(.92,.018,.025),paint,gate,.010)
    bar('tailgate_latch',(.43,-1.63,1.06),(.52,-1.63,1.06),.008,chrome,gate)
    box('tailgate_latch_receiver',(.55,-1.63,1.06),(.045,.03,.04),steel,body,.004)
    box('rear_lower_valance',(0,-1.59,.60),(1.4,.025,.08),paint,body,.008)
    for s,side in [(-1,'left'),(1,'right')]:
        box('rear_corner_'+side,(s*.6275,-1.555,.855),(.185,.15,.59),paint,body,.012)
        box('rear_lamp_backing_'+side,(s*.635,-1.633,.84),(.13,.014,.15),black,body,.009)
        box('tail_lamp_'+side,(s*.635,-1.649,.84),(.11,.023,.115),g['red'],body,.012)
        box('rear_reflector_'+side,(s*.635,-1.638,1.065),(.07,.015,.04),g['red'],body,.006)
        for dx in [-.047,.047]:
            for z in [.793,.887]:bolt('rear_lamp_screw',(s*.635+dx,-1.663,z),body,'Y',.004)
        box('rear_bumper_bracket_'+side,(s*.42,-1.59,.46),(.065,.40,.07),steel,body,.007)
        for y in [-1.45,-1.70]:bolt('rear_bumper_mount_bolt',(s*.42,y,.50),body,'Z',.009)
    for z in [.76,1.04]:cyl('tailgate_hinge',(-.545,-1.615,z),.018,.09,chrome,body)
    discard('rear_number_plate','rear_plate_letters')
    box('rear_plate_backing',(-.4,-1.606,.605),(.35,.010,.12),black,body,.004)
    box('rear_number_plate',(-.4,-1.616,.605),(.33,.012,.11),g['labelmat'],body,.004)
    g['text']('rear_plate_letters','KLK  1980',(-.4,-1.6228,.580),.046,black,body,rotation=(math.pi/2,0,0))
    box('front_plate_backing',(0,1.738,.57),(.44,.016,.13),black,body,.004)
    # Tensioned roof bows follow the actual cloth underside, with attached rails.
    discard('hood_bow','hood_longitudinal_rail')
    frame=g['hoodframe']
    def roof(x,y):return 1.957-.085*(abs(x)/.758)**5-.006*math.sin(math.pi*(y+.67)/.84)**2+.0015*math.sin(x*39+y*11)*(abs(x)/.758)**4
    for y in [-.67,-1.51]:
        pts=[(-.69,y,1.14)]+[(float(x),y,roof(float(x),y)-.016)for x in np.linspace(-.69,.69,17)]+[(.69,y,1.14)]
        tube('hood_bow',pts,.014,steel,frame)
    for s in [-1,1]:
        pts=[]
        for y in np.linspace(.16,-1.51,24):
            blend=min(1,max(0,(.16-y)/.28));blend=blend*blend*(3-2*blend)
            z=(1.922*(1-blend)+roof(s*.60,float(y))*blend)-.016
            pts.append((s*.60,float(y),z))
        tube('hood_longitudinal_rail',pts,.012,steel,frame)
    for title,y in [('front',.16),('middle',-.67),('rear',-1.51)]:g['empty']('cloth_bow_'+title,(0,y,roof(0,y)-.016),frame)

def finish_fits():
    """Final world-space joins, after the utility-body length remap."""
    import bpy,math
    from mathutils import Vector,Matrix
    body=bpy.data.objects['body'];header=bpy.data.objects['roof_front_header']
    paint=bpy.data.materials['Olive enamel'];canvas=bpy.data.materials['Khaki cotton padutha'];steel=bpy.data.materials['Oiled chassis steel']
    def delete(name):
        obj=bpy.data.objects.get(name)
        if obj:bpy.data.objects.remove(obj,do_unlink=True)
    def cube(name,pos,size):
        bpy.ops.mesh.primitive_cube_add(size=1)
        o=bpy.context.object;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        o.name=name;o.parent=body;o.matrix_world=Matrix.Translation(Vector(pos));o.data.materials.append(paint)
        m=o.modifiers.new('Floor pan edge radius','BEVEL');m.width=.003;m.segments=2
    delete('tub_floor')
    for o in list(bpy.data.objects):
        if o.name.startswith(('floor_front_wing','floor_rear_wing')):bpy.data.objects.remove(o,do_unlink=True)
    d=(2.3114-2.032)/2;back=-1.58-d;front=.36+d
    cube('tub_floor',(0,(back+front)/2,.62),(.86,front-back,.035))
    for s in [-1,1]:
        cube('floor_front_wing',(s*.56,(front-.735)/2,.62),(.28,front+.735,.035))
        cube('floor_rear_wing',(s*.56,(back-1.625)/2,.62),(.28,-1.625-back,.035))
    # One joined sill profile on either side; no triangular daylight at its rear.
    for s,side in [(-1,'left'),(1,'right')]:
        delete('entry_sill_'+side)
        vs=[(s*.724,y+d,z)for y,z in [(-.54,.55),(.21,.55),(.21,.70),(-.32,.70)]]
        mesh=bpy.data.meshes.new('Joined entry sill');mesh.from_pydata(vs,[],[(0,1,2,3)if s>0 else(3,2,1,0)]);mesh.update()
        o=bpy.data.objects.new('entry_sill_'+side,mesh);bpy.context.collection.objects.link(o);o.parent=body;mesh.materials.append(paint)
        m=o.modifiers.new('Formed threshold section','SOLIDIFY');m.thickness=.030
        m=o.modifiers.new('Sill edge radius','BEVEL');m.width=.004;m.segments=2
        # Brace terminates in the underside of the fender, not below it.
        delete('fender_support_'+side)
        a=Vector((s*.43,.60+d,.49));b=Vector((s*.74,.85+d,.914));v=b-a
        bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.009,depth=v.length)
        o=bpy.context.object;o.name='fender_support_'+side;o.parent=body;o.matrix_world=Matrix.Translation((a+b)/2)@v.to_track_quat('Z','Y').to_matrix().to_4x4();o.data.materials.append(steel)
    # Permanent valance above the rolled rear curtain follows the roof crown.
    delete('rear_roof_valance')
    vs=[];fs=[]
    for i in range(49):
        x=-.745+i*1.49/48;y=-1.59
        roof=1.957-.085*(abs(x)/.758)**5-.006*math.sin(math.pi*(y+.67)/.84)**2+.0015*math.sin(x*39+y*11)*(abs(x)/.758)**4
        vs += [(x,-1.591-d,1.3+(1.85-1.3)*.91),(x,-1.591-d,1.3+(roof+.002-1.3)*.91)]
        if i:fs.append((2*i-2,2*i,2*i+1,2*i-1))
    inverse=header.matrix_world.inverted();mesh=bpy.data.meshes.new('Rear roof valance');mesh.from_pydata([inverse@Vector(v)for v in vs],[],fs);mesh.update()
    o=bpy.data.objects.new('rear_roof_valance',mesh);bpy.context.collection.objects.link(o);o.parent=header;mesh.materials.append(canvas)
    m=o.modifiers.new('Canvas thickness','SOLIDIFY');m.thickness=.003

    finish_details()
    from front_fit import finish_front
    finish_front()
    from stance_fit import finish_stance
    finish_stance()
    from reference_details import rebuild_reference_details
    rebuild_reference_details()
    from rear_canvas_fit import extend_rear_canopy, split_rear_rollup
    extend_rear_canopy()
    split_rear_rollup()
    from exhaust_fit import fit_exhaust
    fit_exhaust()
    from engine_bay_fit import fit_engine_bay
    fit_engine_bay()
    from damage_topology import prepare_damage_surfaces
    prepare_damage_surfaces()

def finish_details():
    """Pedal faces and mounted split front lamps in final world coordinates."""
    import bpy,math
    from mathutils import Matrix,Vector
    body=bpy.data.objects['body'];d=(2.3114-2.032)/2
    def remove_prefix(prefix):
        for o in list(bpy.data.objects):
            if o.name.startswith(prefix):bpy.data.objects.remove(o,do_unlink=True)
    def cube(name,pos,size,material,parent=body,tilt=0):
        bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.name=name;o.dimensions=size
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        o.parent=parent;o.matrix_world=Matrix.Translation(Vector(pos))@Matrix.Rotation(tilt,4,'X')
        o.data.materials.append(bpy.data.materials[material]);m=o.modifiers.new('Pressed rounded edge','BEVEL');m.width=.004;m.segments=3
        return o
    # Pads face the driver's foot, with a narrow, longer accelerator.
    for name,x in [('clutch_pedal',.19),('brake_pedal',.35),('accelerator',.50)]:
        parent=bpy.data.objects[name];remove_prefix(name+'_arm');remove_prefix(name+'_rubber');remove_prefix(name+'_mount')
        a=Vector((x,.27+d,.885));b=Vector((x,.11+d,.735));v=b-a
        bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=.008,depth=v.length)
        o=bpy.context.object;o.name=name+'_arm';o.parent=parent;o.matrix_world=Matrix.Translation((a+b)/2)@v.to_track_quat('Z','Y').to_matrix().to_4x4();o.data.materials.append(bpy.data.materials['Oiled chassis steel'])
        width=.038 if name=='accelerator' else .078;height=.115 if name=='accelerator' else .075
        cube(name+'_rubber',(x,.10+d,.739),(width,.017,height),'Rubber',parent,math.radians(14))
        cube(name+'_mount',(x,.275+d,.886),(.045,.045,.026),'Oiled chassis steel')
    # Flat backed lenses sit ahead of the downturned wing, not behind its lip.
    remove_prefix('fender_signal_housing')
    for s,side in [(-1,'left'),(1,'right')]:
        remove_prefix('indicator_front_'+side)
        housing=bpy.data.objects.get('fender_signal_housing'+(''if s<0 else '.001'))
        if housing:bpy.data.objects.remove(housing,do_unlink=True)
        cube('fender_signal_housing_'+side,(s*.697,1.636+d,.947),(.174,.037,.059),'Rubber')
        cube('indicator_front_'+side,(s*.735,1.659+d,.947),(.080,.010,.045),'Amber lens')
        cube('parking_front_'+side,(s*.652,1.659+d,.947),(.073,.010,.045),'Headlamp glass')
