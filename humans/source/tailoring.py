"""Original close-fitted blouse and garment-specific pattern finishing."""
import bpy,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def fitted_blouse(body,rig,base,variants,body_ids):
 xyz=base.reshape(-1,3);h=float(xyz[body_ids,2].max());allowed=set(body_ids)
 shoulder={side:np.array(rig.data.bones['upperarm_'+side].head_local)for side in ['l','r']}
 elbow={side:np.array(rig.data.bones['lowerarm_'+side].head_local)for side in ['l','r']}
 def keep(i):
  p=xyz[i];x,y,z=p
  if z<h*.635:return False
  # Scoop front and back necklines, with actual shoulder coverage at either side.
  neckline=h*(.795+.060*min(1,(abs(x)/(.070*h))**1.6)) if y<0 else h*(.820+.035*min(1,(abs(x)/(.065*h))**1.6))
  if z>neckline:return False
  for side in ['l','r']:
   axis=elbow[side]-shoulder[side];t=np.dot(p-shoulder[side],axis)/np.dot(axis,axis)
   arm_weight=sum(g.weight for g in body.data.vertices[i].groups if body.vertex_groups[g.group].name in ['upperarm_'+side,'lowerarm_'+side,'hand_'+side])
   if arm_weight>.35 and t>.48:return False
  return True
 ids={i for i in body_ids if keep(i)}
 faces=[tuple(p.vertices)for p in body.data.polygons if all(i in ids for i in p.vertices)]
 print('BLOUSE_PATTERN',h,len(ids),len(faces),flush=True)
 assert len(faces)>100,'Blouse surface selection is empty'
 used=sorted({i for f in faces for i in f});lookup={old:new for new,old in enumerate(used)}
 edge_count={}
 for face in faces:
  for a,b in zip(face,face[1:]+face[:1]):
   edge=tuple(sorted((a,b)));edge_count[edge]=edge_count.get(edge,0)+1
 boundary={}
 for (a,b),count in edge_count.items():
  if count==1:
   boundary.setdefault(lookup[a],[]).append(lookup[b]);boundary.setdefault(lookup[b],[]).append(lookup[a])
 body_faces=[tuple(p.vertices)for p in body.data.polygons if all(i in allowed for i in p.vertices)]
 def coords(values):
  points=values.reshape(-1,3);normals=np.zeros_like(points)
  for face in body.data.polygons:
   ii=list(face.vertices)
   if not all(i in allowed for i in ii):continue
   n=np.cross(points[ii[1]]-points[ii[0]],points[ii[2]]-points[ii[0]])
   for i in ii:normals[i]+=n
  normals/=np.maximum(np.linalg.norm(normals,axis=1)[:,None],1e-9)
  result=points[used]+normals[used]*.009
  tree=BVHTree.FromPolygons(points.tolist(),body_faces,all_triangles=False)
  for _ in range(4):
   old=result.copy()
   for i,neighbors in boundary.items():
    if len(neighbors)!=2:continue
    candidate=old[i]*.5+(old[neighbors[0]]+old[neighbors[1]])*.25
    hit,normal,_,_=tree.find_nearest(Vector(candidate))
    if hit is not None:result[i]=np.array(hit)+np.array(normal)*.009
  return result.astype(np.float32).reshape(-1)
 mesh=bpy.data.meshes.new('Fitted blouse pattern');mesh.from_pydata(coords(base).reshape(-1,3).tolist(),[],[tuple(lookup[i]for i in f)for f in faces]);mesh.update()
 obj=bpy.data.objects.new('TailoredBlouse',mesh);bpy.context.collection.objects.link(obj);obj.parent=rig
 groups={n:obj.vertex_groups.new(name=n)for n in rig.data.bones.keys()}
 for j,i in enumerate(used):
  for group in body.data.vertices[i].groups:
   name=body.vertex_groups[group.group].name
   if name in groups:groups[name].add([j],group.weight,'REPLACE')
 modifier=obj.modifiers.new('Blouse rig','ARMATURE');modifier.object=rig
 mat=bpy.data.materials.new('Tailored cotton blouse');mat.diffuse_color=(.27,.035,.055,1);mat.use_nodes=True
 mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.27,.035,.055,1)
 mat.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.9
 mesh.materials.append(mat)
 return obj,coords(base),{k:coords(v)for k,v in variants.items()}

def untucked_shirt(old,rig,base,variants,height):
 """Retain the detailed shirt upper, remove trouser/belt UVs and sew a new hem."""
 xyz=base.reshape(-1,3)
 def keep(i):
  p=xyz[i]
  arms=sum(g.weight for g in old.data.vertices[i].groups if old.vertex_groups[g.group].name.startswith(('upperarm_','lowerarm_','hand_')))
  return p[2]>=height*.645 or arms>.35
 polygons=[p for p in old.data.polygons if all(keep(i)for i in p.vertices)]
 used=sorted({i for p in polygons for i in p.vertices});lookup={i:j for j,i in enumerate(used)}
 faces=[tuple(lookup[i]for i in p.vertices)for p in polygons]
 uv_layer=old.data.uv_layers.active
 face_uvs=[[tuple(uv_layer.data[k].uv)for k in p.loop_indices]for p in polygons]
 edge_count={};edge_direction={};vertex_uv={}
 for face,uvs in zip(faces,face_uvs):
  for v,uv in zip(face,uvs):vertex_uv[v]=uv
  for a,b in zip(face,face[1:]+face[:1]):
   edge=tuple(sorted((a,b)));edge_count[edge]=edge_count.get(edge,0)+1;edge_direction[edge]=(a,b)
 hem_edges=[edge_direction[e]for e,count in edge_count.items()if count==1 and all(xyz[used[v],2]<height*.70 and abs(xyz[used[v],0])<height*.18 for v in e)]
 hem_ids=sorted({v for edge in hem_edges for v in edge});assert len(hem_ids)>10,'Shirt hem loop missing'
 rings=[{v:v for v in hem_ids}]
 source_ids=used.copy()
 for step in range(1,4):
  ring={}
  for v in hem_ids:ring[v]=len(source_ids);source_ids.append(used[v])
  for a,b in hem_edges:
   faces.append((rings[-1][b],rings[-1][a],ring[a],ring[b]))
   ua,ub=vertex_uv[a],vertex_uv[b]
   face_uvs.append([ub,ua,(ua[0],ua[1]+.002*step),(ub[0],ub[1]+.002*step)])
  rings.append(ring)
 def coords(values):
  source=values.reshape(-1,3);result=source[source_ids].copy()
  for v in hem_ids:
   top=source[used[v]].copy();morph_height=top[2]-xyz[used[v],2]
   top[2]=height*.65+morph_height;result[v]=top
   radial=Vector((top[0],top[1],0));radial.normalize()
   for step in range(1,4):
    t=step/3;point=top.copy();point[2]-=height*.105*t
    point[0]+=radial.x*.024*t;point[1]+=radial.y*.024*t
    result[rings[step][v]]=point
  return result.astype(np.float32).reshape(-1)
 mesh=bpy.data.meshes.new('Untucked shirt pattern');mesh.from_pydata(coords(base).reshape(-1,3).tolist(),[],faces);mesh.update()
 obj=bpy.data.objects.new('TailoredShirt',mesh);bpy.context.collection.objects.link(obj);obj.parent=rig
 for mat in old.data.materials:mesh.materials.append(mat)
 uv=mesh.uv_layers.new(name='ShirtUV')
 for poly,uvs in zip(mesh.polygons,face_uvs):
  for k,value in zip(poly.loop_indices,uvs):uv.data[k].uv=value
 groups={name:obj.vertex_groups.new(name=name)for name in rig.data.bones.keys()}
 for j,i in enumerate(source_ids):
  for g in old.data.vertices[i].groups:
   name=old.vertex_groups[g.group].name
   if name in groups:groups[name].add([j],g.weight,'REPLACE')
 modifier=obj.modifiers.new('Shirt rig','ARMATURE');modifier.object=rig
 return obj,coords(base),{k:coords(v)for k,v in variants.items()}
