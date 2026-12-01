"""Offline cotton/body collision trial. No production cache is overwritten."""
import bpy,sys,json,array,copy,math,time
from pathlib import Path
from mathutils import Vector,Quaternion
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose,create_action
from continuous_wrap import make_full_wrap
rig,body,shirt,clips,height,scene,cam=prepare_actor();label=sys.argv[sys.argv.index('--clip')+1]if '--clip'in sys.argv else 'Jog';mode=sys.argv[sys.argv.index('--mode')+1]if '--mode'in sys.argv else 'long';clip=json.loads((R/'assets/contact-vault-motion.json').read_text())if label=='Vault'and '--contact-vault'in sys.argv else next(c for c in clips if c['label']==label);standing=next(c for c in clips if c['label']=='Standing')['frames'][0]
for obj in list(bpy.data.objects):
 for modifier in obj.modifiers:
  if modifier.type in ['COLLISION','CLOTH']:obj.modifiers.remove(modifier)
apply_pose(rig,standing);bpy.context.view_layer.update();
cloth,solver,cols,rows=make_full_wrap(rig,body,height)
if mode=='folded':
 from mathutils.bvhtree import BVHTree
 tree=BVHTree.FromPolygons([v.co.copy()for v in body.data.vertices],[list(f.vertices)for f in body.data.polygons]);waist=height*.574;drop=height*(.574-.060);basis=cloth.data.shape_keys.key_blocks[0];target=cloth.data.shape_keys.key_blocks[1]
 for row in range(rows):
  t=row/(rows-1);depth=2*t if t<=.5 else 2*(1-t);returned=max(0,2*t-1)
  for col in range(cols):
   k=row*cols+col;u=col/(cols-1);angle=-1.75+(math.tau+.18+1.75)*u;gather=(abs(u-.5)*2)**8*returned**3;short=(angle+math.pi)%math.tau-math.pi;angle-=short*gather
   layer=.008*u+.005*min(1,returned/.10);radius_x=.235+layer;radius_y=.195+layer;z=waist-drop*.5*depth;q=Vector((radius_x*math.sin(angle),-.012-radius_y*math.cos(angle),z));basis.data[k].co=q;point=q.copy();weight=max(0,1-depth/.13)
   if weight>0:
    direction=Vector((math.sin(angle),-math.cos(angle),0));hit,_,_,_=tree.ray_cast(Vector((0,-.012,z)),direction,1)
    if hit is not None:point=point.lerp(hit+direction*(.006+.004*u+.006*returned+.010*gather),weight)
   target.data[k].co=point
 pins=cloth.vertex_groups['Waist friction approximation']
 for col in range(cols):pins.add([(rows-1)*cols+col],1.0 if col<3 or col>=cols-3 else .15,'REPLACE')
 for col in range(cols):pins.add([(rows-2)*cols+col],.3 if col<3 or col>=cols-3 else .05,'REPLACE')
 cloth.data.update()
if '--skin-waist'in sys.argv:
 from mathutils.bvhtree import BVHTree
 from mathutils.geometry import barycentric_transform
 body.data.calc_loop_triangles();triangles=[tuple(t.vertices)for t in body.data.loop_triangles];tree=BVHTree.FromPolygons([v.co.copy()for v in body.data.vertices],triangles,all_triangles=True);pin=cloth.vertex_groups.get(solver.settings.vertex_group_mass);deform={g.index:g.name for g in body.vertex_groups if g.name in rig.data.bones};target=cloth.data.shape_keys.key_blocks[1]
 for v in cloth.data.vertices:
  try:weight=pin.weight(v.index)
  except RuntimeError:continue
  if weight<.1:continue
  hit,_,face,_=tree.find_nearest(target.data[v.index].co)
  if hit is None:continue
  ids=triangles[face];a,b,c=[body.data.vertices[i].co for i in ids];weights=barycentric_transform(hit,a,b,c,Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1)));combined={}
  for i,w in zip(ids,weights):
   for g in body.data.vertices[i].groups:
    if g.group in deform:combined[deform[g.group]]=combined.get(deform[g.group],0)+max(0,w)*g.weight
  for g in cloth.vertex_groups:
   if g.name in rig.data.bones:g.remove([v.index])
  total=sum(combined.values());assert total>.01,'Waist pin lost its body binding'
  for name,w in combined.items():
   group=cloth.vertex_groups.get(name)or cloth.vertex_groups.new(name=name)
   if w>0:group.add([v.index],w/total,'REPLACE')
solver.settings.quality=20;solver.settings.mass=.15;solver.settings.tension_stiffness=60;solver.settings.compression_stiffness=60;solver.settings.shear_stiffness=35;solver.settings.bending_stiffness=.08;solver.settings.air_damping=4;solver.collision_settings.collision_quality=8;solver.collision_settings.distance_min=.003;solver.collision_settings.self_distance_min=.002;solver.collision_settings.self_friction=4
body.modifiers.new('Actual rendered body contacts','COLLISION');body.collision.thickness_outer=.003;body.collision.thickness_inner=.001;body.collision.cloth_friction=5
bpy.ops.mesh.primitive_plane_add(size=20,location=(0,0,0));floor=bpy.context.object;floor.name='Physical cloth ground';floor.modifiers.new('Ground collision','COLLISION');floor.collision.thickness_outer=.002
table_collision=None
if label=='Vault':
 bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,.728));table=bpy.context.object;table.name='Physical vault table';table.dimensions=(1.1,.45,.044);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);table_collision=table.modifiers.new('Vault surface contact','COLLISION');table_collision.show_viewport=False;table.collision.thickness_outer=.002
frames=[copy.deepcopy(standing)for _ in range(100)]
for i in range(1,61):
 t=i/60;t=t*t*t*(10+t*(-15+6*t));target=clip['frames'][0];frames.append({n:{'q':list(Quaternion(standing[n]['q']).slerp(Quaternion(target[n]['q']),t)),'p':list(Vector(standing[n]['p']).lerp(Vector(target[n]['p']),t))}for n in standing})
if label=='Jog':
 frames.extend(copy.deepcopy(clip['frames'][:-1]));frames.extend(copy.deepcopy(clip['frames'][:-1]));start=len(frames)+1;frames.extend(copy.deepcopy(clip['frames']))
else:start=len(frames)+1;frames.extend(copy.deepcopy(clip['frames']))
create_action(rig,{'label':'Physical '+label,'frames':frames,'provenance':'Authored pre-roll + original action'});scene.frame_start=1;scene.frame_end=len(frames);scene.render.fps=60;solver.point_cache.frame_start=1;solver.point_cache.frame_end=len(frames);output=array.array('f');began=time.monotonic()
for frame in range(1,len(frames)+1):
 if table_collision and frame==start:table_collision.show_viewport=True
 scene.frame_set(frame);bpy.context.view_layer.update();ev=cloth.evaluated_get(bpy.context.evaluated_depsgraph_get());mesh=ev.to_mesh()
 if frame>=start:
  points=[cloth.matrix_world@v.co for v in mesh.vertices];assert all(math.isfinite(v)and abs(v)<3 for p in points for v in p),'Unstable cloth candidate';output.extend(v for p in points for v in(p.x,p.z,-p.y))
 ev.to_mesh_clear()
 if frame%20==0:print('PHYSICAL_CLOTH',label,frame,len(frames),'seconds',round(time.monotonic()-began,1),flush=True)
folder=R/'assets/physical-contacts';folder.mkdir(exist_ok=True);name=label.lower()+'-'+mode+'.bin';(folder/name).write_bytes(output.tobytes());meta=json.loads((R/'assets/wardrobe'/f'{label}-{mode}.json').read_text());meta.update(cols=cols,rows=rows,inner_columns=0,file='physical-contacts/'+name,construction='physical-folded-open-wrap'if mode=='folded'else 'single-rectangular-wrap',solver='Offline Blender cotton with actual rendered body and self collision',experimental=True,physics_quality=20,physics_collision_quality=8);meta['contact_motion']=('--contact-vault'in sys.argv);meta['skin_waist_binding']=('--skin-waist'in sys.argv);meta.pop('fold_variants',None);(folder/f'{label}-{mode}.json').write_text(json.dumps(meta,indent=2));print('PHYSICAL_CONTACT_CLOTH_READY',label,flush=True)
