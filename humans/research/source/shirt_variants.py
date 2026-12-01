"""Tailored sleeve variants from the original skinned, UV-mapped shirt."""
import bpy,bmesh,math
from mathutils import Vector
from scene_setup import material

STYLES=[('StudyShirtRolled','rolled'),('StudyShirtShort','short')]

def make_shirt_variants(shirt,rig):
 variants=[]
 for name,style in STYLES:
  obj=shirt.copy();obj.data=shirt.data.copy();obj.name=name;bpy.context.collection.objects.link(obj)
  lining=obj.data.materials[0].copy()if style=='rolled'else material(name+' cotton hem lining',(.105,.12,.145),.95)
  lining.name=name+' same-fabric cuff'if style=='rolled'else name+' turned hem'
  obj.data.materials.append(lining);lining_index=len(obj.data.materials)-1
  bm=bmesh.new();bm.from_mesh(obj.data);deform=bm.verts.layers.deform.verify()
  for side in ['l','r']:
   bone=rig.data.bones[('upperarm_'if style=='short'else 'lowerarm_')+side]
   axis=(bone.tail_local-bone.head_local).normalized()
   center=bone.head_local.lerp(bone.tail_local,.72 if style=='short'else .21)
   arm_groups={g.index for g in obj.vertex_groups if g.name in ['upperarm_'+side,'lowerarm_'+side,'hand_'+side]or g.name.startswith(tuple(f+'_'for f in ['index','middle','ring','pinky','thumb']))}
   sign=1 if side=='l'else -1
   def sleeve(v):return v.co.x*sign>.22 and sum(w for g,w in v[deform].items()if g in arm_groups)>.35
   eligible={v for v in bm.verts if sleeve(v)}
   geometry=list(eligible)+[e for e in bm.edges if all(v in eligible for v in e.verts)]+[f for f in bm.faces if all(v in eligible for v in f.verts)]
   bmesh.ops.bisect_plane(bm,geom=geometry,dist=.000001,plane_co=center,plane_no=axis,clear_inner=False,clear_outer=False)
   remove=[v for v in bm.verts if sleeve(v)and (v.co-center).dot(axis)>.00001]
   bmesh.ops.delete(bm,geom=remove,context='VERTS')
   edges=[e for e in bm.edges if e.is_boundary and all(sleeve(v)and abs((v.co-center).dot(axis))<.0001 for v in e.verts)]
   assert len(edges)>=6,(name,side,'Incomplete sleeve cuff',len(edges))
   # Turned short hem: narrow inward return. Rolled sleeve: an outer lip,
   # a broad doubled band, then a second small turn at its upper edge.
   stages=[(.002,.006),(.004,.002),(.036,0),(.004,-.003),(-.004,-.003)]if style=='rolled'else [(.002,.0015),(.008,-.0025)]
   if style=='rolled':
    # Slight gathering above the roll; the cuff is doubled fabric, not a
    # contrasting flat bracelet on an otherwise cut-off sleeve.
    for v in bm.verts:
     depth=(center-v.co).dot(axis)
     if sleeve(v)and 0<depth<.075:
      delta=v.co-center;radial=delta-axis*delta.dot(axis)
      if radial.length>.00001:v.co+=radial.normalized()*.003*math.sin(math.pi*depth/.075)**2
   uv_layer=bm.loops.layers.uv.active
   cuff_uv={v:next((loop[uv_layer].uv.copy()for f in v.link_faces for loop in f.loops if loop.vert==v),Vector((0,0)))for e in edges for v in e.verts}
   for stage,(along,radial_amount) in enumerate(stages):
    result=bmesh.ops.extrude_edge_only(bm,edges=edges)
    new_verts=[v for v in result['geom']if isinstance(v,bmesh.types.BMVert)]
    for v in new_verts:
     delta=v.co-center;radial=delta-axis*delta.dot(axis)
     if radial.length>.00001:
      v.co+=radial.normalized()*radial_amount
      if style=='rolled'and stage==0:
       angle=math.atan2(radial.z,radial.y)
       v.co+=radial.normalized()*(.0015*math.sin(angle*3+.7*sign))
       v.co+=axis*(.003*math.sin(angle*2+.4*sign))
     v.co-=axis*along
    new_set=set(new_verts)
    for v in new_verts:
     parent=next((edge.other_vert(v)for edge in v.link_edges if edge.other_vert(v)not in new_set and edge.other_vert(v)in cuff_uv),None)
     if parent is not None:cuff_uv[v]=cuff_uv[parent].copy()
    edges=[e for e in result['geom']if isinstance(e,bmesh.types.BMEdge)and all(v in new_set for v in e.verts)]
    for f in result['geom']:
     if isinstance(f,bmesh.types.BMFace):
      f.material_index=lining_index;f.smooth=True
      for loop in f.loops:
       if loop.vert in cuff_uv:loop[uv_layer].uv=cuff_uv[loop.vert]
   print('SLEEVE_CUFF',name,side,'edge_segments',len(edges),flush=True)
  bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(obj.data);bm.free();obj.data.update()
  # Sleeve changes must not alter the torso, collar, placket or mundu fit.
  original={tuple(round(x,6)for x in v.co)for v in shirt.data.vertices if abs(v.co.x)<.20}
  actual={tuple(round(x,6)for x in v.co)for v in obj.data.vertices if abs(v.co.x)<.20}
  assert original==actual,(name,'Torso changed')
  for v in obj.data.vertices:
   total=sum(g.weight for g in v.groups)
   assert abs(total-1)<.015,(name,'Unbound cuff vertex',v.index,total)
  variants.append(obj)
  print('SHIRT_VARIANT_READY',name,len(obj.data.vertices),flush=True)
 return variants
