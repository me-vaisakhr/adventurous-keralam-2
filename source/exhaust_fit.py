"""Narrow side-exit exhaust ahead of the rear tyre, below the running board."""
def fit_exhaust():
    import bpy,math
    from mathutils import Vector,Matrix
    body=bpy.data.objects['body'];steel=bpy.data.materials['Chassis steel'] if 'Chassis steel' in bpy.data.materials else bpy.data.objects['exhaust_muffler'].data.materials[0]
    rubber=bpy.data.materials.get('Rubber',steel)
    for o in list(bpy.data.objects):
        if o.name.startswith(('exhaust_pipe','exhaust_muffler','exhaust_hanger','exhaust_rubber','side_exhaust_outlet','muffler_end_seam')):
            bpy.data.objects.remove(o,do_unlink=True)
    def mesh(name,verts,faces,mat):
        data=bpy.data.meshes.new(name);inv=body.matrix_world.inverted();data.from_pydata([inv@Vector(v)for v in verts],[],faces);data.materials.append(mat);data.update()
        obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj);obj.parent=body
        for f in data.polygons:f.use_smooth=True
        return obj
    def pipe(name,points,radius=.018,wall=.002):
        vs=[];fs=[];n=32
        pts=[Vector(p)for p in points]
        for i,p in enumerate(pts):
            tangent=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
            u=tangent.cross(Vector((0,0,1))).normalized();v=tangent.cross(u).normalized()
            for r in [radius,radius-wall]:
                vs += [p+r*(u*math.cos(j*2*math.pi/n)+v*math.sin(j*2*math.pi/n))for j in range(n)]
        for i in range(len(pts)-1):
            for layer in [0,1]:
                a=i*2*n+layer*n;b=(i+1)*2*n+layer*n
                for j in range(n):
                    f=(a+j,a+(j+1)%n,b+(j+1)%n,b+j)
                    fs.append(f if layer==0 else tuple(reversed(f)))
        for i in [0,len(pts)-1]:
            a=i*2*n
            for j in range(n):fs.append((a+j,a+n+j,a+n+(j+1)%n,a+(j+1)%n))
        return mesh(name,vs,fs,steel)
    def cylinder(name,a,b,r,mat):
        a=Vector(a);b=Vector(b);v=b-a
        bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=r,depth=v.length)
        o=bpy.context.object;o.name=name;o.parent=body;o.matrix_world=Matrix.Translation((a+b)/2)@v.to_track_quat('Z','Y').to_matrix().to_4x4();o.data.materials.append(mat)
        for f in o.data.polygons:f.use_smooth=True
        return o
    # Continuous pipe enters the silencer, then bends outward before the wheel.
    pipe('exhaust_pipe',[(.31,.9697,.73),(.40,.50,.43),(.43,.28,.34),(.43,-.12,.34)])
    cylinder('exhaust_muffler',(.43,-.10,.34),(.43,-.44,.34),.045,steel)
    pipe('side_exhaust_outlet',[(.43,-.42,.34),(.43,-.46,.34),(.44,-.49,.34),(.47,-.52,.34),(.52,-.55,.34),(.58,-.56,.34),(.78,-.56,.34)])
    for i,y in enumerate([-.13,-.40]):
        cylinder('exhaust_hanger_bracket_'+str(i),(.43,y,.46),(.43,y,.405),.006,steel)
        cylinder('exhaust_rubber_isolator_'+str(i),(.43,y,.407),(.43,y,.383),.012,rubber)
    tip=bpy.data.objects['exhaust_tip'];tip.matrix_world.translation=Vector((.78,-.56,.34));tip['direction']='right-side ahead of rear wheel'
    bpy.context.view_layer.update()
