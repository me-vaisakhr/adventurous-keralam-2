"""Actual torso/underlayer/shirt intersections at the front fold.

Intentional finger grips and sleeves are excluded; the full body is retained.
The garment and torso meshes use the exact native cloth triangle diagonal.
"""
import sys,json,array,argparse
from pathlib import Path
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from dressing_assets import shirt_access,shorts_underlayer
from shirt_variants import make_shirt_variants
parser=argparse.ArgumentParser();parser.add_argument('--folder',default='dressing',choices=['dressing','dressing-guides']);parser.add_argument('--step',type=int,default=6);args=parser.parse_args(sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else [])
rig,body,shirt,*_=prepare_actor();shorts=shorts_underlayer(body,rig);shirts=[shirt,*make_shirt_variants(shirt,rig)];keys=[shirt_access(obj)for obj in shirts]
def torso_tree(obj):
 ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get());arms={g.index for g in obj.vertex_groups if g.name.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'))};allowed={v.index for v in obj.data.vertices if sum(g.weight for g in v.groups if g.group in arms)<.15}
 # Subdivision changes shirt topology; interpolated weights on evaluated verts
 # determine torso membership rather than indices from the source mesh.
 allowed={v.index for v in ev.data.vertices if sum(g.weight for g in v.groups if g.group in arms)<.15};faces=[list(p.vertices)for p in ev.data.polygons if all(i in allowed for i in p.vertices)]
 return BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],faces)
stats={'samples':0,'skin':0,'shorts':0,'shirt':0};examples=[];by_frame=[];example_keys=set()
for label in ['Fold','Unfold']:
 d=json.loads((R/'assets'/args.folder/f'{label}.json').read_text());motion=json.loads((R/'assets'/args.folder/f'{label}-motion.json').read_text());a=array.array('f');a.frombytes((R/'assets'/d['file']).read_bytes());cols=d['cols'];rows=d['rows'];stride=cols*rows*3;faces=[]
 for r in range(rows-1):
  for c in range(cols-1):
   i=r*cols+c;faces.extend([(i,i+1,i+1+cols),(i,i+1+cols,i+cols)])
 samples=sorted({*range(114 if label=='Fold'else 0,d['frames'],args.step),d['frames']-1})
 for f in samples:
  apply_pose(rig,motion['frames'][f])
  for key in keys:key.value=d['shirt_lift'][f];key.id_data.key_blocks['DressingTuck'].value=d['shirt_tuck'][f]
  bpy.context.view_layer.update();points=[Vector((a[f*stride+i],-a[f*stride+i+2],a[f*stride+i+1]))for i in range(0,stride,3)];roi=[face for face in faces if any(abs(points[i].x-.012)<.24 and points[i].z>.48 and points[i].y<-.05 for i in face)];cloth=BVHTree.FromPolygons(points,roi,all_triangles=True,epsilon=1e-8)
  frame_stats={'clip':label,'frame':f,'skin':0,'shorts':0,'shirt':0}
  for name,obj in [('skin',body),('shorts',shorts),*[('shirt',obj)for obj in shirts]]:
   hits=cloth.overlap(torso_tree(obj));stats[name]+=len(hits)
   frame_stats[name]+=len(hits);example_key=(label,name,obj.name)
   if hits and example_key not in example_keys:
    example_keys.add(example_key)
    center=sum((points[i]for i in roi[hits[0][0]]),Vector())/3;examples.append({'clip':label,'frame':f,'type':name,'object':obj.name,'pairs':len(hits),'point':list(center)})
  by_frame.append(frame_stats)
  stats['samples']+=1
(R/'review'/f'tuck21-{args.folder}-surfaces.json').write_text(json.dumps({'stats':stats,'examples':examples,'by_frame':by_frame},indent=2));print('TUCK_SURFACES',args.folder,stats,examples,flush=True);assert not(stats['skin']or stats['shorts']or stats['shirt']),'Front fold intersects the torso or shirt';print('TUCK_SURFACES_PASS',flush=True)
