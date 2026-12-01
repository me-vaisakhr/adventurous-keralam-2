"""Hinged cowl ventilation flaps and recessed air openings."""
def fit_vents():
    import bpy,math
    from mathutils import Vector,Matrix
    body=bpy.data.objects['body'];cowl=bpy.data.objects['fitted_cowl'];d=(2.3114-2.032)/2;back=.16+d
    steel=bpy.data.materials['Oiled chassis steel']
    def width(y):return .714-.149*(y-back)/.19
    # Punch both side openings. The cowl is rebuilt before this function runs.
    bpy.ops.mesh.primitive_cube_add(size=1)
    cutter=bpy.context.object;cutter.name='vent_opening_tool';cutter.dimensions=(2.0,.082,.144);cutter.location=(0,.225+d,.96)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bpy.context.view_layer.update();mod=cowl.modifiers.new('Open cowl ventilation passages','BOOLEAN');mod.operation='DIFFERENCE';mod.solver='EXACT';mod.object=cutter
    bpy.context.view_layer.objects.active=cowl;bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(cutter,do_unlink=True)
    for o in list(bpy.data.objects):
        if o.name.startswith('cowl_vent_duct'):bpy.data.objects.remove(o,do_unlink=True)
    for s,side in [(-1,'left'),(1,'right')]:
        name='cowl_vent_'+side;pivot=bpy.data.objects.get(name)
        if pivot is None:pivot=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(pivot);pivot.parent=body
        pos=Vector((s*(width(.18+d)+.008),.18+d,.96));pivot.matrix_world=Matrix.Translation(pos);pivot['open_angle']=-s*.95
        for obj in list(bpy.data.objects):
            if not obj.name.startswith(('cowl_wing_vent','cowl_vent_gasket'))or obj.type!='MESH':continue
            pts=[obj.matrix_world@v.co for v in obj.data.vertices]
            if not pts or (sum(p.x for p in pts)/len(pts))*s<0:continue
            world=obj.matrix_world.copy();obj.parent=pivot;obj.matrix_world=world
        # A thin dark duct liner behind the aperture hides unrelated engine detail.
        y0=.184+d;y1=.266+d;z0=.888;z1=1.032
        outer=[(s*(width(y)+.001),y,z)for y,z in [(y0,z0),(y1,z0),(y1,z1),(y0,z1)]]
        inner=[(s*(width(y)-.018),y,z)for y,z in [(y0,z0),(y1,z0),(y1,z1),(y0,z1)]]
        pts=outer+inner;fs=[(i,(i+1)%4,(i+1)%4+4,i+4)for i in range(4)]+[(4,5,6,7)]
        if s<0:fs=[tuple(reversed(f))for f in fs]
        inv=body.matrix_world.inverted();data=bpy.data.meshes.new('Vent recess');data.from_pydata([inv@Vector(p)for p in pts],[],fs);data.materials.append(steel);data.update()
        obj=bpy.data.objects.new('cowl_vent_duct_'+side,data);bpy.context.collection.objects.link(obj);obj.parent=body
        mod=obj.modifiers.new('Duct sheet thickness','SOLIDIFY');mod.thickness=.002
    bpy.context.view_layer.update()
