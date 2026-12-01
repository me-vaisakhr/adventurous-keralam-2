"""Preserve exterior assemblies and provide enough geometry for visible crush damage."""
def prepare_damage_surfaces():
 import bpy,bmesh
 from mathutils import Vector
 # Keep each lamp's fine ribs with its own side, so a broken lamp can lose them.
 for side,sign in [('left',-1),('right',1)]:
  pieces=[o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('headlight_glass_rib') and (o.matrix_world@sum((v.co for v in o.data.vertices),Vector())/max(1,len(o.data.vertices))).x*sign>0]
  if pieces:
   bpy.ops.object.select_all(action='DESELECT')
   for o in pieces:o.select_set(True)
   bpy.context.view_layer.objects.active=pieces[0];bpy.ops.object.join();pieces[0].name='headlamp_ribs_'+side
 for prefix,target in [('headlamp_rim','headlamp_bezel'),('headlamp_pressed_seat','headlamp_seat'),('headlight_reflector','headlamp_reflector')]:
  for o in list(bpy.data.objects):
   if o.type=='MESH' and o.name.startswith(prefix):
    centre=sum((o.matrix_world@v.co for v in o.data.vertices),Vector())/max(1,len(o.data.vertices))
    o.name=target+('_left' if centre.x<0 else '_right')
 targets=('front_bumper','rear_bumper','pressed_grille','formed_front_fender','fender_front_roll','fender_front_return','bonnet_steel_skin','bonnet_front_return','shaped_rear_quarter','tailgate_panel','windscreen_frame','hood_bow','hood_longitudinal_rail','canvas_roof')
 bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get()
 for o in list(bpy.data.objects):
  if o.type!='MESH' or not o.name.startswith(targets) or o.get('damage_surface',False):continue
  mesh=bpy.data.meshes.new_from_object(o.evaluated_get(deps));o.modifiers.clear();o.data=mesh
  bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.triangulate(bm,faces=list(bm.faces))
  for iteration in range(8):
   edges=[e for e in bm.edges if e.calc_length()>.105]
   if not edges or len(bm.faces)>45000:break
   bmesh.ops.subdivide_edges(bm,edges=edges,cuts=1,use_grid_fill=True)
  bm.normal_update();bm.to_mesh(mesh);bm.free();mesh.update();o['damage_surface']=True
 repair_damage_normals()
 bpy.context.view_layer.update()


def repair_damage_normals():
 """Subdivision must not interpolate baked custom loop normals across new faces."""
 import bpy
 bpy.ops.object.select_all(action='DESELECT')
 for obj in bpy.data.objects:
  if obj.type!='MESH' or not obj.get('damage_surface',False):continue
  bpy.context.view_layer.objects.active=obj;obj.select_set(True)
  if obj.data.has_custom_normals:bpy.ops.mesh.customdata_custom_splitnormals_clear()
  modifier=obj.modifiers.new('Rebuilt sheet normals','WEIGHTED_NORMAL')
  modifier.keep_sharp=True
  bpy.ops.object.modifier_apply(modifier=modifier.name)
  obj.select_set(False)
 bpy.context.view_layer.update()
