"""Offline cloth dynamics for an independently selected full or folded mundu."""
import bpy,sys,json,math,array,argparse,copy,hashlib
from pathlib import Path
from mathutils import Vector,Quaternion
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose,create_action
from actor_finish import lower_garment_collider
parser=argparse.ArgumentParser();parser.add_argument('--cloth-loops',type=int,default=3);parser.add_argument('--secured',action='store_true');parser.add_argument('--clip',required=True);parser.add_argument('--garment',choices=['long','folded'],required=True);args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
rig,body,shirt,clips,height,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']==args.clip);standing=copy.deepcopy(next(c for c in clips if c['label']=='Standing')['frames'][0]);apply_pose(rig,clip['frames'][0]);bpy.context.view_layer.update();first_root=rig.pose.bones['pelvis'].head.copy();apply_pose(rig,standing);bpy.context.view_layer.update();pelvis=rig.pose.bones['pelvis'];offset=Vector((first_root.x-pelvis.head.x,first_root.y-pelvis.head.y,0));m=pelvis.matrix.copy();m.translation+=offset;pelvis.matrix=m;bpy.context.view_layer.update();standing['pelvis']['p']=list(pelvis.location);collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height)
# The support props used by the character are the same surfaces used by cloth.
def box(name,center,size):
 bpy.ops.mesh.primitive_cube_add(size=1,location=center);obj=bpy.context.object;obj.name=name;obj.scale=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);obj.modifiers.new('Fabric support','COLLISION');obj.collision.thickness_outer=.003;obj.collision.cloth_friction=6;obj.hide_render=True
prop=clip.get('prop',{})
if prop.get('kind')in ['chair','table']:
 x,z,ny=prop['position'];y=-ny;w=prop.get('width',.52);d=prop.get('depth',.48);box('Seat or table top',(x,y,z-.022),(w,d,.044))
 for sx in [-1,1]:
  for sy in [-1,1]:box('Support leg',(x+sx*(w/2-.04),y+sy*(d/2-.04),z/2-.025),(.045,.045,z))
 if prop['kind']=='chair':box('Chair back',(x,y+d/2-.025,z+.26),(w,.035,.52))
folded=args.garment=='folded';inner_columns=0
if args.secured:
 from secured_wrap import make_secured_wrap
 obj,cloth,cols,rows,inner_columns=make_secured_wrap(rig,collider,height,folded,offset)
else:
 cols=65;rows=41;waist=height*.574;hem=height*(.315 if args.garment=='folded'else .060);folded=args.garment=='folded';ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons]);points=[];targets=[]
 for row in range(rows):
  t=row/(rows-1);depth=2*t if folded and t<=.5 else 2*(1-t)if folded else t;returned=max(0,2*t-1)if folded else 0;z=waist-(waist-hem)*depth
  for col in range(cols):
   u=col/(cols-1);angle=-1.5+(math.tau+1.52)*u;direction=Vector((math.sin(angle),-math.cos(angle),0));radius=math.hypot(.235*direction.x,.195*direction.y)+.009*u+.009*returned;point=Vector((radius*direction.x+offset.x,radius*direction.y-.012+offset.y,z));target=point.copy()
   if folded and t>.5:
    sag=.065*(1-math.exp(-((u-1)/.10)**2));point.z-=sag*returned;target.z=point.z
   gather=1-max(0,min(1,row/4));gather=gather*gather*(3-2*gather)
   if gather>0:
    hit,_,_,_=tree.ray_cast(Vector((offset.x,offset.y-.012,z)),direction,.6)
    if hit is not None:target=target.lerp(hit+direction*(.006+.009*u),gather)
   points.append(point);targets.append(target)
 # Bind garment coordinates in the current inspection pose so the armature
 # does not apply its standing pelvis offset twice.
 deform=rig.pose.bones['pelvis'].matrix@rig.data.bones['pelvis'].matrix_local.inverted();inverse=deform.inverted();points=[inverse@p for p in points];targets=[inverse@p for p in targets]
 faces=[]
 for row in range(rows-1):
  for col in range(cols-1):
   a=row*cols+col;faces.append((a+cols,a+cols+1,a+1,a))
 mesh=bpy.data.meshes.new('Unsewn wrapped cotton pattern');mesh.from_pydata(points,[],faces);mesh.update();obj=bpy.data.objects.new('Dynamic mundu',mesh);bpy.context.collection.objects.link(obj);group=obj.vertex_groups.new(name='pelvis');group.add(list(range(len(points))),1,'REPLACE');arm=obj.modifiers.new('Waist transport','ARMATURE');arm.object=rig
 obj.shape_key_add(name='Rectangular cotton');key=obj.shape_key_add(name='Secured waist')
 for i,p in enumerate(targets):key.data[i].co=p
 key.value=0;key.keyframe_insert('value',frame=1);key.value=1;key.keyframe_insert('value',frame=75)
 pin=obj.vertex_groups.new(name='Tucked cotton');pin.add(list(range(cols)),1,'REPLACE');pin.add(list(range(cols,cols*2)),.65,'REPLACE');pin.add(list(range(cols*2,cols*3)),.15,'REPLACE')
 if folded:
  for row,weight in [(rows-1,1),(rows-2,.65)]:
   pin.add([row*cols+c for c in list(range(3))+list(range(cols-4,cols))],weight,'REPLACE')
 cloth=obj.modifiers.new('Cotton dynamics','CLOTH');s=cloth.settings;s.quality=12 if args.clip=='Vault'else 8;s.mass=.12;s.tension_stiffness=30;s.compression_stiffness=25;s.shear_stiffness=15;s.bending_stiffness=.035;s.vertex_group_mass=pin.name;s.pin_stiffness=40;s.air_damping=5;s.tension_damping=10;s.compression_damping=10;s.shear_damping=10;c=cloth.collision_settings;c.use_collision=True;c.distance_min=.004;c.collision_quality=6;c.use_self_collision=True;c.self_distance_min=.0025;c.self_friction=4
# Settle, transport into the first action pose, then simulate the action itself.
warm=90;transport=45;hold=20;prefix=[]
for frame in range(warm):prefix.append(copy.deepcopy(standing))
for frame in range(transport):
 t=(frame+1)/transport;t=t*t*(3-2*t);prefix.append({n:{'q':list(Quaternion(v['q']).slerp(Quaternion(clip['frames'][0][n]['q']),t)),'p':list(Vector(v['p']).lerp(Vector(clip['frames'][0][n]['p']),t))}for n,v in standing.items()})
prefix += [copy.deepcopy(clip['frames'][0])for _ in range(hold)];loop=clip.get('loop',clip['label']in ['Walk','Jog','Standing']);n=len(clip['frames'])-1
if loop and n>1:poses=prefix+clip['frames'][:-1]*args.cloth_loops+[clip['frames'][0]];start=len(prefix)+(args.cloth_loops-1)*n
else:poses=prefix+clip['frames'];start=len(prefix)
rig.animation_data_clear();create_action(rig,{'label':'Cloth simulation','frames':poses});scene.frame_start=1;scene.frame_end=len(poses);cloth.point_cache.frame_start=1;cloth.point_cache.frame_end=len(poses);scene.frame_set(1);cache=[]
for i in range(len(poses)):
 scene.frame_set(i+1);evaluated=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());coords=[evaluated.matrix_world@v.co for v in evaluated.data.vertices]
 if i>=start:cache.append([v for p in coords for v in [p.x,p.z,-p.y]])
 if i%30==0:
  extent=max(abs(v)for p in coords for v in p);print('COTTON_SIM',args.clip,args.garment,i,len(poses),'extent',round(extent,3),flush=True);assert math.isfinite(extent)and extent<4,'Cloth dynamics exploded'
values=array.array('f',(v for frame in cache for v in frame));stride=cols*rows*3
if loop:
 drift=[values[(len(cache)-1)*stride+k]-values[k]for k in range(stride)];rms=(sum(v*v for v in drift)/(cols*rows))**.5;print('COTTON_LOOP_DRIFT',rms,flush=True)
 assert rms<.05,'Cloth cycle has not settled'
 for frame in range(len(cache)):
  t=frame/(len(cache)-1)
  for k,d in enumerate(drift):values[frame*stride+k]-=t*d
 values[-stride:]=values[:stride]
assert len(cache)==len(clip['frames']),(len(cache),len(clip['frames']))
folder=ROOT/'assets/wardrobe';folder.mkdir(exist_ok=True);file=f'{args.clip.lower()}-{args.garment}.bin';(folder/file).write_bytes(values.tobytes());raw=ROOT/'source/wardrobe-raw';raw.mkdir(exist_ok=True);(raw/file).write_bytes(values.tobytes());info={'label':clip['label'],'file':'wardrobe/'+file,'cols':cols,'rows':rows,'frames':len(cache),'duration':(len(cache)-1)/60,'folded':folded,'inner_columns':inner_columns,'kara_at_start':False,'secured_wrap':args.secured,'construction':'simulated-folded-wrap'if folded else 'single-rectangular-wrap','loop':loop,'solver':'Blender offline cloth/body/self/support collisions','motion_digest':hashlib.sha256(json.dumps(clip['frames'],separators=(',',':')).encode()).hexdigest()};(folder/f'{args.clip}-{args.garment}.json').write_text(json.dumps(info,indent=2));print('WARDROBE_SIM_READY',args.clip,args.garment,flush=True)
