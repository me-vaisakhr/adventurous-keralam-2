"""Carry the canopy to the back of the fixed rear body corners."""
def extend_rear_canopy(extension=.050):
    import bpy
    from mathutils import Vector
    d=(2.3114-2.032)/2;start=-1.25-d;full=-1.51-d
    roots={'hood_frame','curtain_left','curtain_right','curtain_rear','curtain_roll_left','curtain_roll_right','curtain_roll_rear','roof_front_header'}
    def family(obj):
        while obj:
            if obj.name in roots:return True
            obj=obj.parent
        return False
    def weight(y):
        t=max(0,min(1,(start-y)/(start-full)))
        return t*t*(3-2*t)
    for obj in list(bpy.data.objects):
        if obj.type=='EMPTY':
            if obj.name!='cloth_bow_rear':continue
            old=float(obj.get('rear_canvas_extension_m',0));delta=extension-old
            if abs(delta)<1e-8:continue
            p=obj.matrix_world.translation;p.y-=delta*weight(p.y);obj.matrix_world.translation=p;obj['rear_canvas_extension_m']=extension
            continue
        if obj.type!='MESH' or not(family(obj)or obj.name=='canvas_roof'or obj.name.startswith('hood_bow_socket')):continue
        old=float(obj.get('rear_canvas_extension_m',0));delta=extension-old
        if abs(delta)<1e-8:continue
        world=obj.matrix_world.copy();inv=world.inverted();pts=[world@v.co for v in obj.data.vertices]
        rigid=obj.name.startswith(('hood_bow','canvas_tie_tab'))
        common=weight(sum(p.y for p in pts)/len(pts)) if rigid and pts else 0
        for v,p in zip(obj.data.vertices,pts):
            p.y-=delta*(common if rigid else weight(p.y));v.co=inv@p
        obj['rear_canvas_extension_m']=extension
    bpy.context.view_layer.update()

def split_rear_rollup():
    """Keep corner jambs/header fitted while only the central rear flap rolls."""
    import bpy
    from mathutils import Vector
    body=bpy.data.objects['body'];rear=bpy.data.objects['curtain_rear']
    header=bpy.data.objects['roof_front_header']
    if bpy.data.objects.get('rear_canvas_surround'):return
    fixed=bpy.data.objects.new('rear_canvas_surround',None)
    bpy.context.collection.objects.link(fixed);fixed.parent=header
    bpy.context.view_layer.update()
    half=.565;top=1.3+(1.80-1.3)*.91
    # Clip a polygon into the moving opening and its permanent surround.
    def clip(poly,axis,limit,sign):
        inside=[];outside=[]
        if not poly:return inside,outside
        for a,b in zip(poly,poly[1:]+poly[:1]):
            da=sign*(a[axis]-limit);db=sign*(b[axis]-limit)
            (inside if da>=-1e-9 else outside).append(a)
            if (da>1e-9 and db< -1e-9)or(da< -1e-9 and db>1e-9):
                p=a+(b-a)*(da/(da-db));inside.append(p);outside.append(p)
        return inside,outside
    deps=bpy.context.evaluated_depsgraph_get()
    for obj in list(rear.children_recursive):
        if obj.type not in {'MESH','CURVE'}:continue
        mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
        world=obj.matrix_world.copy();moving=[];stationary=[]
        for face in mesh.polygons:
            polygon=[world@mesh.vertices[i].co for i in face.vertices]
            for axis,limit,sign in [(0,-half,1),(0,half,-1),(2,top,-1)]:
                polygon,remainder=clip(polygon,axis,limit,sign)
                if len(remainder)>=3:stationary.append((remainder,face.material_index))
            if len(polygon)>=3:moving.append((polygon,face.material_index))
        def make(name,polygons,parent):
            if not polygons:return
            verts=[];faces=[];materials=[];inv=parent.matrix_world.inverted()
            for poly,mat in polygons:
                start=len(verts);verts.extend(inv@p for p in poly)
                faces.append(tuple(range(start,len(verts))));materials.append(mat)
            data=bpy.data.meshes.new(name);data.from_pydata(verts,[],faces);data.update()
            for mat in mesh.materials:data.materials.append(mat)
            node=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(node);node.parent=parent
            for face,mat in zip(data.polygons,materials):face.material_index=mat;face.use_smooth=True
            node['rear_canvas_extension_m']=.050
        name=obj.name;bpy.data.objects.remove(obj,do_unlink=True)
        make(name,moving,rear);make('fixed_'+name,stationary,fixed)
        bpy.data.meshes.remove(mesh)
    # The rolled bundle fits the central flap rather than spanning the corners.
    roll=bpy.data.objects['curtain_roll_rear']
    for obj in roll.children_recursive:
        if obj.type!='MESH':continue
        world=obj.matrix_world.copy();inv=world.inverted()
        for v in obj.data.vertices:
            p=world@v.co;p.x*=1.13/1.46;v.co=inv@p
    bpy.context.view_layer.update()
