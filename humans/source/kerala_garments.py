"""Original wrapped cotton garments fitted to each anatomical target."""
import bpy,math,numpy as np
from mathutils import Vector,kdtree
from mathutils.bvhtree import BVHTree

def material(name,color,metal=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.88;p.inputs['Metallic'].default_value=metal
 return m

def create_garments(body,rig,baseline,variants,body_ids,outer_baseline,outer_variants):
 layers={id(baseline):outer_baseline}
 for key,value in variants.items():layers[id(value)]=outer_variants[key]
 cotton=material('Unbleached Kerala cotton',(.82,.79,.69));gold=material('Kasavu woven border',(.55,.37,.12),.12);hair=material('Moustache hair',(.025,.018,.012))
 physical=baseline.reshape(-1,3)[body_ids];h=physical[:,2].max();waist=.575*h;hem=.046*h
 shoulder_group=body.vertex_groups.get('joint-l-shoulder')
 shoulder_ids=[v.index for v in body.data.vertices if shoulder_group and any(g.group==shoulder_group.index for g in v.groups)]
 central_ids=[i for i in body_ids if sum(g.weight for g in body.data.vertices[i].groups if body.vertex_groups[g.group].name in ['pelvis','spine_01','spine_02','spine_03'])>.55]
 def profile(arr):
  points=arr.reshape(-1,3)[body_ids];height=points[:,2].max();z=.57*height
  central=arr.reshape(-1,3)[central_ids]
  band=central[abs(central[:,2]-z)<.025]
  return central,height,float(max(abs(band[:,0]).max(),.14)),float(max((band[:,1].max()-band[:,1].min())*.5,.095)),float((band[:,1].max()+band[:,1].min())*.5)
 def mundu(arr):
  points,height,wx,wy,cy=profile(arr);result=[]
  for row in range(49):
   t=row/48;z=height*(.046+.529*t)
   rx=wx+.014+.025*(1-t)+.022*math.sin(math.pi*t)
   ry=wy+.017+.055*(1-t)+.017*math.sin(math.pi*t)
   for col in range(97):
    theta=-.25+col/96*(2*math.pi+1.20)
    # Fabric gathers into a small family of front pleats, not regular corrugations.
    front=math.exp(-((theta-2*math.pi)/.55)**2)
    fold=(.013*math.sin(theta*26)+.006*math.sin(theta*13))*(.35+.65*(1-t))*front
    fold+=.003*math.sin(theta*7+1.3)*math.sin(math.pi*t)
    overlap=.008 if theta>2*math.pi-.25 else 0
    # Rolled waistband and hem use actual turned edges.
    turned=.003*math.cos(t*math.pi*48) if row in [0,1,47,48] else 0
    result.append((math.sin(theta)*(rx+fold+overlap+turned),cy-math.cos(theta)*(ry+fold+overlap+turned),z-.006*math.sin(theta*2)*(1-t)))
  return result
 def drape(arr):
  points,height,wx,wy,cy=profile(arr);result=[]
  points=layers[id(arr)].reshape(-1,3)
  joint=arr.reshape(-1,3)[shoulder_ids].mean(axis=0) if shoulder_ids else np.array([wx,.0,height*.79])
  shoulder_x=float(joint[0])-.012;shoulder_z=float(joint[2])+.018;shoulder_y=float(joint[1])
  for row in range(81):
   t=row/80
   if t<.48:
    k=t/.48;z=height*.568+(shoulder_z-height*.568)*k
    right=-(wx+.025)*(1-k**3)+(shoulder_x-.075)*k**3
    left=(wx+.025)*(1-k)+(shoulder_x+.075)*k
    front=True
   elif t<.58:
    k=(t-.48)/.10;z=shoulder_z+.015*math.sin(math.pi*k);right=shoulder_x-.075;left=shoulder_x+.075;front=None
   else:
    k=(t-.58)/.42;z=shoulder_z+(height*.455-shoulder_z)*k
    right=shoulder_x-.075-.04*k;left=shoulder_x+.075+.04*k;front=False
   for col in range(33):
    u=col/32;x=right+(left-right)*u
    near=points[abs(points[:,2]-z)<.05]
    if front is not None and len(near):near=near[near[:,1]<cy] if front else near[near[:,1]>=cy]
    if front is None:y=shoulder_y-.085+.17*((t-.48)/.10)
    elif len(near):
     distance=(near[:,0]-x)**2+(near[:,2]-z)**2
     order=np.argsort(distance)[:8];weights=1/(distance[order]+.00005)
     y=float(np.sum(near[order,1]*weights)/weights.sum())+(-.025 if front else .025)
    else:y=cy-wy-.025 if front else cy+wy+.025
    # Long, loose folds collect toward the pinned shoulder and fall down the back.
    y+=math.sin(u*math.pi*6)*(.003+.004*abs(t-.53))
    z+=.003*math.sin(u*math.pi*4)*math.sin(math.pi*min(1,t/.48)) if front is True else 0
    result.append((x,y,z))
  shaped=np.array(result).reshape(81,33,3)
  for _ in range(5):
   depth=shaped[:,:,1].copy()
   shaped[1:-1,1:-1,1]=(depth[1:-1,1:-1]*4+depth[:-2,1:-1]+depth[2:,1:-1]+depth[1:-1,:-2]+depth[1:-1,2:])/8
  return shaped.reshape(-1,3).tolist()
 # Fit a small optional moustache to the actual lip region, not a generic head position.
 lip_ids=set()
 for polygon in body.data.polygons:
  if polygon.material_index<len(body.data.materials) and 'lips' in body.data.materials[polygon.material_index].name.lower():lip_ids.update(polygon.vertices)
 lip_ids=list(lip_ids)
 body_allowed=set(body_ids)
 physical_faces=[tuple(p.vertices)for p in body.data.polygons if all(i in body_allowed for i in p.vertices)]
 face_trees={}
 def moustache(arr):
  points=arr.reshape(-1,3);lips=points[lip_ids] if lip_ids else points[body_ids][points[body_ids][:,2]>.82*h]
  z=float(lips[:,2].max())+.001;half=min(.037,float(abs(lips[:,0]).max())*.90);result=[]
  for row in range(4):
   for col in range(33):
    x=-half+2*half*col/32
    near=points[body_ids];near=near[(abs(near[:,0]-x)<.008)&(abs(near[:,2]-z)<.014)]
    y=float(near[:,1].min())-.0015 if len(near) else float(lips[:,1].min())-.001
    thickness=.002+.006*(1-(abs(x)/max(half,.001))**1.5)
    surface_z=z+row/3*thickness-.0035*abs(x)/max(half,.001)
    if id(arr) not in face_trees:face_trees[id(arr)]=BVHTree.FromPolygons(points.tolist(),physical_faces,all_triangles=False)
    hit,normal,_,_=face_trees[id(arr)].ray_cast(Vector((x,-2,surface_z)),Vector((0,1,0)),4)
    result.append(tuple(hit+normal*.0004) if hit is not None else (x,y,surface_z))
  return result
 from cloth_drape import add_colliders,bake_drape
 outer=next(o for o in bpy.data.objects if o.name=='EverydayClothes')
 helpers=add_colliders(body,baseline,body_ids,outer,outer_baseline)
 def surface(name,fn,rows,cols,materials,border):
  points=fn(baseline);faces=[];indices=[]
  for row in range(rows-1):
   for col in range(cols-1):faces.append((row*cols+col,row*cols+col+1,(row+1)*cols+col+1,(row+1)*cols+col));indices.append(border(row,col))
  mesh=bpy.data.meshes.new(name);mesh.from_pydata(points,[],faces);mesh.update();obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj);obj.parent=rig
  for mat in materials:mesh.materials.append(mat)
  uv=mesh.uv_layers.new(name='ClothUV')
  for poly,index in zip(mesh.polygons,indices):
   poly.material_index=index;poly.use_smooth=True
   for loop_index in poly.loop_indices:
    index=mesh.loops[loop_index].vertex_index;uv.data[loop_index].uv=(index%cols/(cols-1),index//cols/(rows-1))
  # Follow the torso around the waist; retain gentle leg response in the lower wrap.
  groups={name:obj.vertex_groups.new(name=name)for name in ['pelvis','thigh_l','thigh_r','spine_01','spine_02','spine_03','clavicle_l','head']}
  tree=kdtree.KDTree(len(body.data.vertices))
  for v in body.data.vertices:tree.insert(Vector(baseline.reshape(-1,3)[v.index]),v.index)
  tree.balance()
  for vertex in mesh.vertices:
   if name=='Mundu':
    t=max(0,min(1,(vertex.co.z-hem)/(waist-hem)));leg=.08*(1-t)
    groups['pelvis'].add([vertex.index],1-leg,'REPLACE')
    left=.5+.5*math.tanh(vertex.co.x/.04)
    groups['thigh_l'].add([vertex.index],leg*left,'REPLACE');groups['thigh_r'].add([vertex.index],leg*(1-left),'REPLACE')
   elif name=='Moustache':groups['head'].add([vertex.index],1,'REPLACE')
   else:
    z=vertex.co.z/h
    if z<.63:
     t=max(0,min(1,(z-.53)/.10));groups['pelvis'].add([vertex.index],1-t,'REPLACE');groups['spine_01'].add([vertex.index],t,'REPLACE')
    elif z<.74:
     t=(z-.63)/.11;groups['spine_01'].add([vertex.index],1-t,'REPLACE');groups['spine_03'].add([vertex.index],t,'REPLACE')
    else:groups['spine_03'].add([vertex.index],1,'REPLACE')
  modifier=obj.modifiers.new('Garment rig','ARMATURE');modifier.object=rig
  delta=np.zeros((len(points),3),dtype=np.float32)
  # Preserve the tailored shoulder pleats: unconstrained settling collapses
  # this narrow bridge into a crumpled bib and pulls it off the shoulder.
  if name=='Mundu':
   helpers[1].modifiers['Cloth contact'].show_viewport=False
   delta=bake_drape(obj,rows,cols,name)*.35
   # Retain broad gravity folds without transferring collision-shell pinches.
   settled=(np.array(points,dtype=np.float32)+delta).reshape(rows,cols,3)
   for _ in range(4):
    old=settled.copy()
    settled[2:-2,2:-2]=(old[2:-2,2:-2]*4+old[1:-3,2:-2]+old[3:-1,2:-2]+old[2:-2,1:-3]+old[2:-2,3:-1])/8
   delta=settled.reshape(-1,3)-np.array(points,dtype=np.float32)
  base=(np.array(points,dtype=np.float32)+delta).reshape(-1)
  mesh.vertices.foreach_set('co',base);mesh.update()
  _,base_h,base_wx,base_wy,_=profile(baseline)
  morphs={}
  for key,array in variants.items():
   _,height,wx,wy,_=profile(array)
   morphs[key]=(np.array(fn(array),dtype=np.float32)+delta*np.array([wx/base_wx,wy/base_wy,height/base_h])).astype(np.float32).reshape(-1)
  return obj,base,morphs
 result=[surface('Mundu',mundu,49,97,[cotton,gold],lambda r,c:1 if r==0 or c>94 else 0),surface('Neriyathu',drape,81,33,[cotton,gold],lambda r,c:1 if c in [0,31] or r>77 else 0),surface('Moustache',moustache,4,33,[hair],lambda r,c:0)]
 for obj in helpers:bpy.data.objects.remove(obj,do_unlink=True)
 return result
