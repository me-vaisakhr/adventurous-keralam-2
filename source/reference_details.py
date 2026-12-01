"""Cowl, windscreen, mirrors and wing junctions sharing one reference datum.

Runs after the chassis remap. Coordinates are metres in Blender world space.
"""
def rebuild_reference_details():
    import bpy,math
    from mathutils import Vector,Matrix
    d=(2.3114-2.032)/2
    body=bpy.data.objects['body'];screen=bpy.data.objects['windscreen']
    BACK=.16+d;FRONT=.35+d;BASE=1.282;TOP=1.857;TILT=.16
    paint=bpy.data.materials['Olive enamel'];black=bpy.data.materials['Rubber'];steel=bpy.data.materials['Oiled chassis steel'];chrome=bpy.data.materials['Nickel hardware']
    def remove(*prefixes):
        for o in list(bpy.data.objects):
            if o.name.startswith(prefixes):bpy.data.objects.remove(o,do_unlink=True)
    def mesh(name,pts,faces,mat,parent=body,solid=0,smooth=False):
        inv=parent.matrix_world.inverted();data=bpy.data.meshes.new(name);data.from_pydata([inv@Vector(p)for p in pts],[],faces);data.materials.append(mat);data.update()
        uv=data.uv_layers.new(name='UVMap');xs=[p[0]for p in pts];zs=[p[2]for p in pts];x0=min(xs);z0=min(zs);dx=max(max(xs)-x0,.0001);dz=max(max(zs)-z0,.0001)
        for loop in data.loops:
            point=pts[loop.vertex_index];uv.data[loop.index].uv=((point[0]-x0)/dx,(point[2]-z0)/dz)
        o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o);o.parent=parent
        for p in data.polygons:p.use_smooth=smooth
        if solid:
            mod=o.modifiers.new('Pressed sheet thickness','SOLIDIFY');mod.thickness=solid
        return o
    def cube(name,pos,size,mat,parent=body,bevel=.003):
        bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.name=name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        o.parent=parent;o.matrix_world=Matrix.Translation(Vector(pos));o.data.materials.append(mat)
        mod=o.modifiers.new('Manufactured radius','BEVEL');mod.width=bevel;mod.segments=4
        return o
    def bar(name,a,b,r,mat,parent=body):
        a=Vector(a);b=Vector(b);v=b-a;bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=r,depth=v.length)
        o=bpy.context.object;o.name=name;o.parent=parent;o.matrix_world=Matrix.Translation((a+b)/2)@v.to_track_quat('Z','Y').to_matrix().to_4x4();o.data.materials.append(mat);return o
    def ball(name,pos,r,mat,parent):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=r);o=bpy.context.object;o.name=name;o.parent=parent;o.matrix_world=Matrix.Translation(Vector(pos));o.data.materials.append(mat);return o
    def rounded(x0,x1,z0,z1,rt=.055,rb=None):
        rb=rt if rb is None else rb;pts=[]
        for cx,cz,r,a0 in [(x1-rt,z1-rt,rt,0),(x0+rt,z1-rt,rt,90),(x0+rb,z0+rb,rb,180),(x1-rb,z0+rb,rb,270)]:
            for k in range(13):
                a=math.radians(a0+k*90/12);pts.append((cx+r*math.cos(a),cz+r*math.sin(a)))
        return pts
    def plane(x,z,offset=0):return (x,BACK-TILT*(z-1.28)+offset,z)
    def ring(name,outer,inner,mat,front,back):
        n=len(outer);pts=[plane(x,z,off)for off in [front,back]for loop in [outer,inner]for x,z in loop];fs=[]
        for i in range(n):
            j=(i+1)%n;fs += [(i,j,n+j,n+i),(2*n+i,3*n+i,3*n+j,2*n+j),(i,2*n+i,2*n+j,j),(n+i,n+j,3*n+j,3*n+i)]
        o=mesh(name,pts,[tuple(reversed(f))for f in fs],mat,screen)
        mod=o.modifiers.new('Frame edge roll','BEVEL');mod.width=.002;mod.segments=3
        return o
    # Move the door front edge and leading canopy to the same, broad cowl seat.
    if body.get('reference_cab_revision',0)<1:
        for side in ['left','right']:
            door=bpy.data.objects['door_'+side];records=[]
            for o in list(bpy.data.objects):
                at=o
                while at and at!=door:at=at.parent
                if at!=door or o.type!='MESH':continue
                records.append((o,o.matrix_world.copy(),[o.matrix_world@v.co for v in o.data.vertices]))
            pos=door.matrix_world.translation;pos.y-=.08;door.matrix_world.translation=pos
            for o,world,pts in records:
                o.matrix_world=world;inv=world.inverted()
                for vertex,p in zip(o.data.vertices,pts):
                    f=max(0,min(1,(p.y-(-.62+d))/.86));p.y-=.08*f;vertex.co=inv@p
        for o in list(bpy.data.objects):
            if o.name.startswith('door_hinge'):
                p=o.matrix_world.translation;p.y-=.08;o.matrix_world.translation=p
        canopy_prefix=('canvas_roof','weather_header_binding','roof_sewn_binding','hood_longitudinal_rail','screen_drops','rain_sheet_upper','door_roof_binding')
        for o in list(bpy.data.objects):
            if not o.name.startswith(canopy_prefix)or o.type!='MESH':continue
            inv=o.matrix_world.inverted()
            for v in o.data.vertices:
                p=o.matrix_world@v.co;f=max(0,min(1,(p.y+.20)/.50));p.y-=.080*f;v.co=inv@p
        for name in ['cloth_bow_front']:
            o=bpy.data.objects.get(name)
            if o:
                p=o.matrix_world.translation;p.y-=.080;o.matrix_world.translation=p
        body['reference_cab_revision']=1
    # The steering column follows the corrected cabin datum and wheel normal.
    wheel=bpy.data.objects['steering_wheel']
    wheel.matrix_world=Matrix.Translation(Vector((.37,.04+d-.10,1.235)))@Matrix.Rotation(math.atan2(.290,.235),4,'X')
    remove('steering_column')
    bar('steering_column',(.37,.23+d,1.0),(.37,.04+d-.10,1.235),.018,steel)
    # A continuous cowl follows the windscreen's lower edge and bonnet rear profile.
    remove('sculpted_cowl_','fitted_cowl','cowl_screen_seal','radiator_wing_bridge','mirror_arm','mirror_housing','mirror_glass','mirror_mount','mirror_ball','windscreen_lower_hinge','door_hinge_mount')
    rows=[]
    for i in range(33):
        t=i/32;w=.714*(1-t)+.565*t;y=BACK+(FRONT-BACK)*t;h=1.282*(1-t)+1.262*t
        row=[(-w,y,.60)]
        for j in range(81):
            u=-1+j/40;x=u*w;xx=abs(x)
            bx=abs(u)*.71
            rear=BASE if bx<=.698 else BASE+.012-math.sqrt(max(0,.012**2-(bx-.698)**2))
            r=.10
            if xx<=w-r:forward=h+.012*(1-(x/(w-r))**2)
            else:forward=h-r+math.sqrt(max(0,r*r-(xx-w+r)**2))
            z=rear*(1-t)+forward*t
            row.append((x,y,z))
        row.append((w,y,.60));rows.append(row)
    n=len(rows[0]);pts=[p for row in rows for p in row];fs=[]
    for i in range(32):
        for j in range(n):k=(j+1)%n;fs.append((i*n+j,i*n+k,(i+1)*n+k,(i+1)*n+j))
    fs += [tuple(reversed(range(n))),tuple(32*n+j for j in range(n))]
    cowl=mesh('fitted_cowl',pts,fs,paint,smooth=True)
    cowl.data.polygons[-1].use_smooth=False;cowl.data.polygons[-2].use_smooth=False
    # Internal panels must remain inside the narrowing outer skin.
    for o in list(bpy.data.objects):
        if o.name=='firewall' and o.type=='MESH':
            inv=o.matrix_world.inverted();pts=[o.matrix_world@v.co for v in o.data.vertices];width=max(p.x for p in pts)-min(p.x for p in pts)
            for v,p in zip(o.data.vertices,pts):p.x*=1.15/width;v.co=inv@p
        if o.name.startswith(('footwell_side','pedal_toeboard'))and o.type=='MESH':
            inv=o.matrix_world.inverted()
            for v in o.data.vertices:
                p=o.matrix_world@v.co
                if BACK<=p.y<=FRONT:
                    t=(p.y-BACK)/(FRONT-BACK);limit=.714*(1-t)+.565*t-.008;p.x=max(-limit,min(limit,p.x))
                v.co=inv@p
        if o.name.startswith(('cowl_wing_vent','cowl_vent_gasket','cowl_vent_hinge'))and o.type=='MESH' and not o.get('cowl_fit',False):
            inv=o.matrix_world.inverted()
            for v in o.data.vertices:
                p=o.matrix_world@v.co;t=max(0,min(1,(p.y-BACK)/(FRONT-BACK)));p.x+=math.copysign(.010*(1-t),p.x);v.co=inv@p
            o['cowl_fit']=True
    # Formed returns close the radiator-to-wing junction below each headlamp.
    G=1.512+d;W=1.613+d
    for s,side in [(-1,'left'),(1,'right')]:
        rows=[]
        for i in range(17):
            t=i/16;top=1.025*(1-t)+.925*t;row=[]
            for j in range(17):
                z=.78+(top-.78)*j/16;edge=.43+.164*max(0,min(1,(z-.78)/.19));x=s*(edge*(1-t)+.493*t)
                row.append((x,G+(W-G)*t,z))
            rows.append(row)
        pts=[p for row in rows for p in row];fs=[(i*17+j,i*17+j+1,(i+1)*17+j+1,(i+1)*17+j)for i in range(16)for j in range(16)]
        if s>0:fs=[tuple(reversed(f))for f in fs]
        mesh('radiator_wing_bridge_'+side,pts,fs,paint,solid=.005,smooth=True)
    # One windscreen datum supplies the frame, glazing, seals and wiper assemblies.
    for child in list(screen.children):
        # Wiper pivots are retained for runtime animation; their geometry is replaced.
        if child.name in {'wiper_left','wiper_right'}:
            for sub in list(child.children):bpy.data.objects.remove(sub,do_unlink=True)
        else:bpy.data.objects.remove(child,do_unlink=True)
    pos=screen.matrix_world.translation;pos.y=BACK;pos.z=1.28;screen.matrix_world.translation=pos
    screen['fold']=-1.70;screen['plane_tilt']=TILT
    outer=rounded(-.71,.71,BASE,TOP,.055,.012);inner=rounded(-.657,.657,1.382,1.812,.035)
    ring('windscreen_frame',outer,inner,paint,.018,-.042)
    ring('windscreen_glazing_seal',rounded(-.661,.661,1.378,1.816,.039),rounded(-.651,.651,1.388,1.806,.029),black,.009,-.006)
    pane=rounded(-.654,.654,1.385,1.809,.032)
    mesh('windscreen_pane',[plane(x,z,.004)for x,z in pane],[tuple(reversed(range(len(pane))))],bpy.data.materials['Windscreen glass'],screen,.004)
    # Rubber cowl seal occupies a connected seat, without protruding firewall corners.
    sealpts=[]
    for x in [-.705,-.698,0,.698,.705]:
        z=BASE if abs(x)<=.698 else BASE+.012-math.sqrt(.012**2-(abs(x)-.698)**2)
        sealpts.append((x,BACK+.020,z))
    for a,b in zip(sealpts,sealpts[1:]):bar('cowl_screen_seal',a,b,.004,black)
    for s,side in [(-1,'left'),(1,'right')]:
        bar('windscreen_lower_hinge_'+side,(s*.54,BACK,1.281),(s*.65,BACK,1.281),.014,chrome)
        cube('door_hinge_mount_'+side,(s*.729,BACK+.01,1.15),(.050,.065,.105),paint)
        cube('door_hinge_mount_lower_'+side,(s*.729,BACK+.01,.81),(.050,.065,.105),paint)
        pivot=bpy.data.objects['wiper_'+side];pivot.matrix_world=Matrix.Translation(Vector(plane(s*.27,1.363,.028)))
        def strip(name,z0,z1,width,depth,mat,off):
            a=Vector(plane(s*.27,z0,off));b=Vector(plane(s*.27,z1,off));v=b-a
            o=cube(name,(a+b)/2,(width,depth,v.length),mat,pivot,.001);o.matrix_world=Matrix.Translation((a+b)/2)@v.to_track_quat('Z','Y').to_matrix().to_4x4()
        strip('wiper_arm_'+side,1.365,1.625,.011,.004,steel,.027)
        strip('wiper_blade_'+side,1.493,1.723,.014,.006,black,.025)
        strip('wiper_blade_spine_'+side,1.508,1.708,.006,.004,steel,.029)
        bar('wiper_pivot_cap_'+side,plane(s*.27,1.363,.021),plane(s*.27,1.363,.038),.013,chrome,pivot)
    # Reference rectangular mirrors: compact stems, ball joints and mounted back plates.
    mirror_mat=bpy.data.materials.get('Mirror silver')or bpy.data.materials.new('Mirror silver');mirror_mat.use_nodes=True
    bsdf=mirror_mat.node_tree.nodes.get('Principled BSDF');bsdf.inputs['Base Color'].default_value=(.55,.61,.64,1);bsdf.inputs['Metallic'].default_value=1;bsdf.inputs['Roughness'].default_value=.045
    for s,side in [(-1,'left'),(1,'right')]:
        parent=bpy.data.objects['side_mirror_'+side]
        for child in list(parent.children):bpy.data.objects.remove(child,do_unlink=True)
        centre=Vector((s*.84,BACK-.02,1.54));parent.matrix_world=Matrix.Translation(centre)
        cube('mirror_mount_'+side,(s*.714,BACK+.012,1.24),(.018,.07,.10),steel)
        bar('mirror_arm_'+side,(s*.721,BACK+.012,1.25),(s*.79,BACK+.012,1.29),.007,steel)
        bar('mirror_arm_upper_'+side,(s*.79,BACK+.012,1.29),centre-Vector((0,0,.065)),.007,steel)
        ball('mirror_ball_'+side,centre-Vector((0,0,.065)),.014,black,parent)
        cube('mirror_housing_'+side,centre,(.130,.038,.200),black,parent,.014)
        cube('mirror_glass_'+side,centre-Vector((0,.021,0)),(.108,.004,.173),mirror_mat,parent,.010)
        for z in [1.208,1.272]:bar('mirror_mount_screw_'+side,(s*.704,BACK+.012,z),(s*.726,BACK+.012,z),.004,chrome)
    from vent_fit import fit_vents
    fit_vents()
    body['reference_details_revision']=1
    bpy.context.view_layer.update()
