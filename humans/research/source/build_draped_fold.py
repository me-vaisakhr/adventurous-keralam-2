import bpy,sys,json,array,math,copy
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from shirt_front_tuck import tuck_shirt_front
from draped_fold import make_front_drape,neutral_inner
from scene_setup import material
rig,body,shirt,clips,height,scene,cam=prepare_actor();tuck_shirt_front(shirt)
from actor_finish import lower_garment_collider
collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height)
cols=97;rows=49;count=cols*rows;stride=count*3
base=array.array('f');base.frombytes((ROOT/'source/draped-inner-motion.bin').read_bytes())
arm_groups={g.index for g in shirt.vertex_groups if g.name.startswith(('upperarm_','lowerarm_','hand_'))}
def tree_of(obj,torso=False):
 ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());faces=[list(p.vertices)for p in ev.data.polygons if not torso or all(sum(g.weight for g in ev.data.vertices[i].groups if g.group in arm_groups)<.20 for i in p.vertices)]
 return BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],faces)
metadata=json.loads((ROOT/'assets/cloth-clips.json').read_text());new=[]
for label in ['Standing','Jog']:
 clip=next(c for c in clips if c['label']==label);buffers={s:array.array('f')for s in ['pouch','gathered']}
 for frame,pose in enumerate(clip['frames']):
  apply_pose(rig,pose);bpy.context.view_layer.update();body_tree=tree_of(collider);shirt_tree=tree_of(shirt,True)
  center=rig.pose.bones['pelvis'].head.copy();rotation=rig.pose.bones['pelvis'].matrix.to_quaternion()@rig.data.bones['pelvis'].matrix_local.to_quaternion().inverted();forward=rotation@Vector((0,-1,0));yaw=math.atan2(forward.x,-forward.y)
  if label=='Standing':inner,waist=neutral_inner(cols,rows,height,center,body_tree)
  else:
   inner=[Vector((base[frame*stride+i],-base[frame*stride+i+2],base[frame*stride+i+1]))for i in range(0,stride,3)]
   waist=sum(inner[c].z for c in range(65))/65
  for style in buffers:
   points=make_front_drape(inner,cols,rows,center,yaw,waist,body_tree,shirt_tree,style)
   buffers[style].extend(v for p in points for v in [p.x,p.z,-p.y])
   if label=='Standing'and frame==0 and '--no-renders' not in sys.argv:
    faces=[]
    for row in range(rows-1):
     for col in range(cols-1):
      if col==64:continue
      a=row*cols+col;faces.append((a,a+1,a+1+cols,a+cols))
     a=row*cols+64;b=row*cols;faces.append((a,b,b+cols,a+cols))
    mesh=bpy.data.meshes.new('Reference drape '+style);mesh.from_pydata(points,[],faces);mesh.update();obj=bpy.data.objects.new('Reference drape '+style,mesh);bpy.context.collection.objects.link(obj)
    mesh.materials.append(material('Ivory cotton',(.86,.845,.79)));mesh.materials.append(material('Free edge kara',(.055,.075,.105)if style=='pouch'else(.58,.43,.17)))
    for p in mesh.polygons:
     p.use_smooth=True;c=p.vertices[0]%cols;r=p.vertices[0]//cols;p.material_index=1 if(c>=65 and(c<67 or r>=rows-2))else 0
    solid=obj.modifiers.new('Cotton thickness','SOLIDIFY');solid.thickness=.0008
    for view,loc in [('front',(0,-4,1.2)),('side',(4,-.3,1.2)),('back',(0,4,1.2))]:
     cam.location=loc;cam.rotation_euler=(Vector((0,0,.86))-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(ROOT/'review'/f'reference-{style}-standing-{view}.png');bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(obj,do_unlink=True)
  if frame%12==0:print('DRAPE_FRAME',label,frame,flush=True)
 files={}
 for style,values in buffers.items():
  values[-stride:]=values[:stride];filename=label.lower()+'-'+style+'.bin';(ROOT/'assets'/filename).write_bytes(values.tobytes());raw=ROOT/'source/pre-surface-repair';raw.mkdir(exist_ok=True);(raw/filename).write_bytes(values.tobytes());files[style]=filename
 filename=label.lower()+'-cloth.bin';(ROOT/'assets'/filename).write_bytes(buffers['pouch'].tobytes())
 info={'label':label,'file':filename,'cols':cols,'rows':rows,'frames':len(clip['frames']),'duration':(len(clip['frames'])-1)/60,'inner_columns':65,'folded':True,'construction':'reference-front-drape','kara_at_start':True,'fold_variants':files,'seam_rms':0,'drape_revision':'07: front pouch and gathered tuck; no waist ring'}
 new.append(info)
metadata=[c for c in metadata if c['label']not in ['Jog','Standing']]+new;metadata.sort(key=lambda c:['Walk','Jog','Standing','Chair','Floor','Jump','Vault'].index(c['label']))
(ROOT/'assets/cloth-clips.json').write_text(json.dumps(metadata,indent=2))
print('DRAPED_FOLD_READY',flush=True)
