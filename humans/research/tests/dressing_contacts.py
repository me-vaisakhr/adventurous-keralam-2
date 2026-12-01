"""Actual skin, underlayer, shirt and nonadjacent sheet intersections."""
import bpy,sys,json,array,argparse
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from dressing_assets import shirt_access,shorts_underlayer
from shirt_variants import make_shirt_variants
parser=argparse.ArgumentParser();parser.add_argument('--step',type=int,default=12);parser.add_argument('--clip',choices=['Wear','Fold','Unfold']);args=parser.parse_args(sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else [])
rig,body,shirt,clips,h,scene,cam=prepare_actor();shorts=shorts_underlayer(body,rig);shirts=[shirt,*make_shirt_variants(shirt,rig)];keys=[shirt_access(s)for s in shirts];failures=[];stats={'samples':0,'skin':0,'shorts':0,'shirt':0,'self':0};skin_polys=[tuple(p.vertices)for p in body.data.polygons]
def mesh_tree(obj):
 ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());mesh=ev.to_mesh();points=[v.co.copy()for v in mesh.vertices];polys=[tuple(p.vertices)for p in mesh.polygons];objtree=BVHTree.FromPolygons(points,polys);ev.to_mesh_clear();return objtree,points,polys
for label in ([args.clip]if args.clip else ['Wear','Fold','Unfold']):
 d=json.loads((R/'assets/dressing'/f'{label}.json').read_text());clip=json.loads((R/'assets/dressing'/f'{label}-motion.json').read_text());raw=array.array('f');raw.frombytes((R/'assets'/d['file']).read_bytes());cols=d['cols'];rows=d['rows'];count=cols*rows;stride=count*3;faces=[(j*cols+i,j*cols+i+1,(j+1)*cols+i+1,(j+1)*cols+i)for j in range(rows-1)for i in range(cols-1)];face_sets=[set(p)for p in faces]
 for frame in sorted({*range(0,d['frames'],args.step),d['frames']-1}):
  apply_pose(rig,clip['frames'][frame])
  for key in keys:
   key.value=d['shirt_lift'][frame];key.id_data.key_blocks['DressingTuck'].value=d.get('shirt_tuck',[0]*d['frames'])[frame]
  bpy.context.view_layer.update();start=frame*stride;points=[Vector((raw[start+i],-raw[start+i+2],raw[start+i+1]))for i in range(0,stride,3)];cloth=BVHTree.FromPolygons(points,faces);sample={'skin':0,'shorts':0,'shirt':0,'self':0}
  for name,obj in [('skin',body),('shorts',shorts),*[("shirt",s)for s in shirts]]:
   tree,skin,polys=mesh_tree(obj);hits=cloth.overlap(tree);sample[name]+=len(hits)
   if hits and len(failures)<12:
    a,b=hits[0];center=sum((points[i]for i in faces[a]),Vector())/4;failures.append((label,frame,name,obj.name,len(hits),list(center)))
  sample['self']=sum(1 for a,b in cloth.overlap(cloth)if a<b and not(face_sets[a]&face_sets[b]))
  if sample['self']and len(failures)<12:failures.append((label,frame,'self',sample['self']))
  stats['samples']+=1
  for k in sample:stats[k]+=sample[k]
  if any(sample.values()):print('DRESSING_INTERSECTIONS',label,frame,sample,flush=True)
 print('DRESSING_CONTACT_CLIP',label,stats,flush=True)
(R/'review/dressing-contact-audit.json').write_text(json.dumps({'stats':stats,'examples':failures},indent=2));print('DRESSING_CONTACT_STATS',stats,'examples',failures,flush=True);assert not any(stats[k]for k in ['skin','shorts','shirt','self']),'Dressing surfaces still intersect';print('DRESSING_CONTACTS_PASS',flush=True)
