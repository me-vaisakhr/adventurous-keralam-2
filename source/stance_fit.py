"""Edge-mounted bonnet buffers, wing-face lamps and tyre-safe damper mounts."""
def finish_stance():
    import bpy,math
    from mathutils import Matrix,Vector
    body=bpy.data.objects['body'];hood=bpy.data.objects['bonnet'];d=(2.3114-2.032)/2
    def remove(prefixes):
        for obj in list(bpy.data.objects):
            if obj.name.startswith(prefixes):bpy.data.objects.remove(obj,do_unlink=True)
    def cube(name,pos,size,mat,parent=body,bevel=.003):
        bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.name=name;o.dimensions=size
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        o.parent=parent;o.matrix_world=Matrix.Translation(Vector(pos));o.data.materials.append(bpy.data.materials[mat])
        mod=o.modifiers.new('Manufactured corners','BEVEL');mod.width=bevel;mod.segments=3
        return o
    def bar(name,a,b,r,mat,parent):
        a=Vector(a);b=Vector(b);v=b-a
        bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=r,depth=v.length);o=bpy.context.object;o.name=name;o.parent=parent
        o.matrix_world=Matrix.Translation((a+b)/2)@v.to_track_quat('Z','Y').to_matrix().to_4x4();o.data.materials.append(bpy.data.materials[mat]);return o
    fit_bonnet_buffers()
    # Lamps bolt to the wing's downturned face, with upper edges near the wing top.
    remove(('indicator_front_','parking_front_','fender_signal_housing','front_signal_mount','front_signal_screw'))
    for s,side in [(-1,'left'),(1,'right')]:
        cube('front_signal_mount_'+side,(s*.700,1.615+d,.866),(.218,.006,.080),'Olive enamel')
        cube('fender_signal_housing_'+side,(s*.700,1.639+d,.869),(.210,.045,.074),'Rubber')
        cube('indicator_front_'+side,(s*.751,1.668+d,.869),(.090,.010,.049),'Amber lens')
        cube('parking_front_'+side,(s*.653,1.668+d,.869),(.085,.010,.049),'Headlamp glass')
        for dx in [-.095,.095]:
            for z in [.841,.897]:bar('front_signal_screw',(s*.700+dx,1.662+d,z),(s*.700+dx,1.673+d,z),.003,'Nickel hardware',body)
    # Front damper bodies previously entered the inner sidewall at steering lock.
    for s,side in [(-1,'left'),(1,'right')]:
        for prefix,x in [('shock_top_front_',.40),('shock_bottom_front_',.44)]:
            obj=bpy.data.objects[prefix+side];pos=obj.matrix_world.translation;pos.x=s*x;obj.matrix_world.translation=pos
    remove(('front_damper_mount_',))
    for s,side in [(-1,'left'),(1,'right')]:
        top=bpy.data.objects['shock_top_front_'+side].matrix_world.translation
        bottom=bpy.data.objects['shock_bottom_front_'+side].matrix_world.translation
        upper=bpy.data.objects['shock_upper_front_'+side];lower=bpy.data.objects['shock_lower_front_'+side]
        for node,pos in [(upper,top),(lower,bottom)]:
            for child in list(node.children):bpy.data.objects.remove(child,do_unlink=True)
            node.matrix_world.translation=pos
        axis=(bottom-top).normalized();length=(bottom-top).length
        bar('shock_absorber_body_front_'+side,top,top+axis*min(.19,length*.8),.025,'Rubber',upper)
        bar('shock_chrome_rod_front_'+side,bottom,bottom-axis*min(.22,length*.85),.011,'Nickel hardware',lower)
        cube('front_damper_mount_upper_'+side,(s*.405,top.y,.655),(.07,.06,.08),'Oiled chassis steel')
        bar('front_damper_mount_pin_upper_'+side,top+Vector((-.035,0,0)),top+Vector((.035,0,0)),.010,'Zinc fasteners',body)
        axle=bpy.data.objects['front_axle']
        bar('front_damper_mount_lower_'+side,(s*.42,bottom.y-.08,.367),bottom,.012,'Oiled chassis steel',axle)
        bar('front_damper_mount_pin_lower_'+side,bottom+Vector((-.025,0,0)),bottom+Vector((.025,0,0)),.010,'Zinc fasteners',axle)
    bpy.context.view_layer.update()

def fit_bonnet_buffers():
    """Small moulded rubber pucks, inset from the bonnet shoulders."""
    import bpy,math
    from mathutils import Vector
    hood=bpy.data.objects['bonnet'];d=(2.3114-2.032)/2
    for obj in list(bpy.data.objects):
        if obj.name.startswith('bonnet_screen_rest'):bpy.data.objects.remove(obj,do_unlink=True)
    y=1.42+d;t=(1.42-.35)/1.17;w=.565+.029*t;h=1.262-.014*t;r=.10-.035*t
    def skin(x):
        x=abs(x)
        if x<=w-r:return h+(.012-.006*t)*(1-(x/(w-r))**2)
        return h-r+math.sqrt(max(0,r*r-(x-w+r)**2))
    profile=[(.022,0),(.024,.003),(.025,.012),(.024,.020),(.021,.024),(.015,.026)]
    inv=hood.matrix_world.inverted();n=64
    for sign,side in [(-1,'left'),(1,'right')]:
        cx=sign*.480;base=skin(cx);pts=[]
        for radius,height in profile:
            for i in range(n):
                a=i*math.tau/n;x=cx+radius*math.cos(a);yy=y+radius*math.sin(a)
                foot=skin(x)-.0008
                blend=min(1,height/.006)
                z=foot*(1-blend)+base*blend+height
                pts.append(inv@Vector((x,yy,z)))
        faces=[tuple(reversed(range(n)))]
        for j in range(len(profile)-1):
            for i in range(n):k=(i+1)%n;faces.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
        faces.append(tuple((len(profile)-1)*n+i for i in range(n)))
        data=bpy.data.meshes.new('Moulded rubber bonnet buffer');data.from_pydata(pts,[],faces);data.materials.append(bpy.data.materials['Rubber']);data.update()
        for face in data.polygons:face.use_smooth=len(face.vertices)==4
        obj=bpy.data.objects.new('bonnet_screen_rest_'+side,data);bpy.context.collection.objects.link(obj);obj.parent=hood
    bpy.context.view_layer.update()
