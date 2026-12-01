"""Align the bonnet nose with a continuous pressed radiator face."""
def finish_front():
    import bpy,math
    from mathutils import Vector
    body=bpy.data.objects['body']
    d=(2.3114-2.032)/2
    for obj in bpy.data.objects:
        if obj.name.startswith('bonnet_screen_rest'):
            p=obj.matrix_world.translation;p.y=.88+d;p.z=1.270;obj.matrix_world.translation=p
    bpy.data.objects['windscreen']['fold']=-1.78
    plate_mesh=bpy.data.objects['pressed_grille'].data
    for polygon in plate_mesh.polygons:polygon.use_smooth=False
    if plate_mesh.has_custom_normals:plate_mesh.normals_split_custom_set([(0,0,0)]*len(plate_mesh.loops))
    if body.get('front_apron_revision',0)<1:
        for name in ['front_inner_apron_left','front_inner_apron_right']:
            obj=bpy.data.objects[name];world=obj.matrix_world.copy();inv=world.inverted()
            for v in obj.data.vertices:
                p=world@v.co;p.y=.345+d+(p.y-.345-d)*(1.510-.345)/(1.59-.345);v.co=inv@p
        body['front_apron_revision']=1
    if body.get('front_fit_revision',0)>=1:
        reference_front()
        return
    d=(2.3114-2.032)/2
    deps=bpy.context.evaluated_depsgraph_get()
    hood_prefix=('bonnet_steel_skin','bonnet_front_return','bonnet_rolled_lower_hem','bonnet_inner_lip','bonnet_side_crease','bonnet_fender_seal')
    lamp_prefix=('headlamp_','headlight_')
    face_prefix=('pressed_grille','grille_fastener','grille_badge')
    for obj in list(bpy.data.objects):
        kind='hood' if obj.name.startswith(hood_prefix) else 'lamp' if obj.name.startswith(lamp_prefix) else 'face' if obj.name.startswith(face_prefix) else None
        if kind is None or obj.type not in {'MESH','CURVE','FONT'}:continue
        mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(deps));world=obj.matrix_world.copy();inv=world.inverted()
        for v in mesh.vertices:
            p=world@v.co
            if kind=='hood':
                t=max(0,min(1,(p.y-d-.35)/1.17))
                p.x *= (.565+.029*t)/(.565-.014*t)
                p.z -= .008*t*max(0,min(1,(p.z-1.142)/.10))
            else:
                if kind=='lamp' or obj.name=='pressed_grille':
                    cx=math.copysign(.475,p.x);r=math.hypot(p.x-cx,p.z-1.123)
                    if kind=='lamp' or r<.115:
                        p.x=cx+(p.x-cx)*.91;p.z=1.098+(p.z-1.123)*.91
                p.y += .048
            v.co=inv@p
        name=obj.name;parent=obj.parent;matrix=obj.matrix_world.copy();bpy.data.objects.remove(obj,do_unlink=True)
        new=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(new);new.parent=parent;new.matrix_world=matrix
    # Catch hooks and windscreen rubber rests remain seated on the revised skin.
    for obj in bpy.data.objects:
        if obj.name.startswith(('bonnet_latch_base','bonnet_latch_hook','bonnet_latch','latch_ring')):
            p=obj.matrix_world.translation;t=max(0,min(1,(p.y-d-.35)/1.17));p.x*= (.565+.029*t)/(.565-.014*t);obj.matrix_world.translation=p

    body['front_fit_revision']=1
    bpy.context.view_layer.update()
    reference_front()

def reference_front():
    """One bonnet/grille shoulder profile, based on the supplied cream Jeep photo."""
    import bpy,math
    from mathutils import Vector
    body=bpy.data.objects['body'];hood=bpy.data.objects['bonnet']
    if body.get('reference_front_revision',0)>=1:return
    d=(2.3114-2.032)/2;paint=bpy.data.materials['Olive enamel']
    def profile(t):
        y=.35+1.17*t+d;w=.565+.029*t;h=1.262-.014*t;r=.10-.035*t
        pts=[(-w,y,.933),(-w,y,h-r)]
        for i in range(1,17):
            a=math.pi-i*math.pi/32;pts.append((-w+r+r*math.cos(a),y,h-r+r*math.sin(a)))
        for i in range(1,25):
            x=-w+r+(2*w-2*r)*i/25;pts.append((x,y,h+(.012-.006*t)*(1-(x/(w-r))**2)))
        for i in range(17):
            a=math.pi/2-i*math.pi/32;pts.append((w-r+r*math.cos(a),y,h-r+r*math.sin(a)))
        pts.append((w,y,.933));return pts
    for name in ['bonnet_steel_skin','bonnet_front_return']:
        old=bpy.data.objects.get(name)
        if old:bpy.data.objects.remove(old,do_unlink=True)
    rows=[profile(i/40)for i in range(41)];n=len(rows[0]);world=[p for row in rows for p in row];inv=hood.matrix_world.inverted()
    mesh=bpy.data.meshes.new('Matched bonnet crown');mesh.from_pydata([inv@Vector(p)for p in world],[],[(i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j)for i in range(40)for j in range(n-1)]);mesh.materials.append(paint);mesh.update()
    obj=bpy.data.objects.new('bonnet_steel_skin',mesh);bpy.context.collection.objects.link(obj);obj.parent=hood
    for p in mesh.polygons:p.use_smooth=True
    mod=obj.modifiers.new('Steel skin','SOLIDIFY');mod.thickness=.004
    mod=obj.modifiers.new('Rolled skin edge','BEVEL');mod.width=.002;mod.segments=3
    curve=bpy.data.curves.new('Matched bonnet nose return','CURVE');curve.dimensions='3D';curve.bevel_depth=.0045;curve.bevel_resolution=3
    spline=curve.splines.new('POLY');pts=profile(1);spline.points.add(len(pts)-1)
    for v,p in zip(spline.points,pts):v.co=(*(inv@Vector(p)),1)
    obj=bpy.data.objects.new('bonnet_front_return',curve);bpy.context.collection.objects.link(obj);obj.parent=hood;curve.materials.append(paint)
    # Restore more bezel area, while retaining metal above and outside the lamps.
    for obj in list(bpy.data.objects):
        lamp=obj.name.startswith(('headlamp_','headlight_'));plate=obj.name=='pressed_grille'
        if not(lamp or plate)or obj.type!='MESH':continue
        world=obj.matrix_world.copy();inv=world.inverted()
        for v in obj.data.vertices:
            p=world@v.co;cx=math.copysign(.475,p.x);r=math.hypot(p.x-cx,p.z-1.098)
            if lamp or r<.106:
                p.x=cx+(p.x-cx)*(.98/.91);p.z=1.093+(p.z-1.098)*(.98/.91)
            if plate and p.z<.97 and abs(p.x)>.33:
                width=.43+.164*max(0,min(1,(p.z-.78)/.19))
                p.x=math.copysign(.33+(abs(p.x)-.33)*(width-.33)/(.594-.33),p.x)
            v.co=inv@p
        if obj.data.has_custom_normals:obj.data.normals_split_custom_set([(0,0,0)]*len(obj.data.loops))
    body['reference_front_revision']=1
    bpy.context.view_layer.update()
