"""Attach the bay fittings to real sockets and discard obsolete floating hood stops."""
def fit_engine_bay():
 import bpy,math
 from mathutils import Vector,Matrix
 body=bpy.data.objects['body'];engine=bpy.data.objects['engine_assembly'];d=(2.3114-2.032)/2
 steel=bpy.data.materials['Oiled chassis steel'];rubber=bpy.data.materials['Rubber'];alloy=bpy.data.materials['Aged aluminium'] if 'Aged aluminium'in bpy.data.materials else bpy.data.objects['rocker_cover'].data.materials[0];chrome=bpy.data.materials['Nickel hardware']
 for o in list(bpy.data.objects):
  if o.name.startswith(('bonnet_buffer','bay_joint_','bay_filter_','air_intake_hose')):bpy.data.objects.remove(o,do_unlink=True)
 def point(p):return Vector((p[0],p[1]+d,p[2]))
 def bar(name,a,b,r,mat,parent=engine):
  a=point(a);b=point(b);v=b-a;bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=r,depth=v.length)
  o=bpy.context.object;o.name=name;o.parent=parent;o.matrix_world=Matrix.Translation((a+b)/2)@v.to_track_quat('Z','Y').to_matrix().to_4x4();o.data.materials.append(mat)
  for f in o.data.polygons:f.use_smooth=True
  return o
 def box(name,p,size,mat):
  bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.name=name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.parent=body;o.matrix_world=Matrix.Translation(point(p));o.data.materials.append(mat)
  mod=o.modifiers.new('Cast edge','BEVEL');mod.width=.004;mod.segments=3
 bar('bay_joint_radiator_upper',(0,1.348,1.14),(0,1.285,1.14),.026,alloy,body)
 bar('bay_joint_radiator_lower',(.26,1.348,.76),(.26,1.278,.76),.023,alloy,body)
 bar('bay_joint_thermostat',(.08,1.04,1.005),(.08,1.02,1.083),.029,alloy)
 bar('bay_joint_water_pump',(.16,.88,.71),(.215,.88,.71),.024,alloy)
 bar('bay_joint_oil_filler',(0,.63,1.092),(0,.63,1.126),.027,alloy)
 for i,y in enumerate([.57,.73,.9,1.05]):bar('bay_joint_rocker_bolt_'+str(i),(0,y,1.088),(0,y,1.114),.0045,chrome)
 box('bay_filter_saddle',(-.40,.99,.886),(.21,.15,.024),steel)
 bar('bay_filter_brace',(-.487,.99,.79),(-.33,.99,.887),.008,steel,body)
 for y in [.945,1.035]:bar('bay_filter_mount_bolt',(-.487,y,.88),(-.487,y,.904),.006,chrome,body)
 # The air hose feeds a side intake port, not the middle of the rocker cover.
 points=[point(p)for p in [(-.245,.99,1.08),(-.20,.94,1.13),(-.155,.87,1.10),(-.185,.80,1.01)]]
 curve=bpy.data.curves.new('Fitted air intake hose','CURVE');curve.dimensions='3D';curve.bevel_depth=.032;curve.bevel_resolution=4;curve.resolution_u=16
 path=curve.splines.new('BEZIER');path.bezier_points.add(len(points)-1)
 inv=body.matrix_world.inverted()
 for p,co in zip(path.bezier_points,points):p.co=inv@co;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
 o=bpy.data.objects.new('air_intake_hose',curve);bpy.context.collection.objects.link(o);o.parent=body;curve.materials.append(rubber)
 bar('bay_joint_intake_port',(-.15,.80,.99),(-.203,.80,1.012),.030,alloy)
 # Metal bands physically surround the hose ends; short sleeved sockets overlap.
 for name,a,b,r in [('upper',(0,1.306,1.14),(0,1.316,1.14),.033),('intake',(-.191,.795,1.007),(-.185,.808,1.014),.033)]:bar('bay_joint_hose_band_'+name,a,b,r,chrome)
 bpy.context.view_layer.update()
