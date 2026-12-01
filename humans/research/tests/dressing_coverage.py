"""Rendered garment must occlude the actual pelvis and upper thighs from every side.

Ignore hands and arms (intentional gripping); never count shorts as coverage.
"""
import bpy,sys,json,array,math,argparse
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
parser=argparse.ArgumentParser();parser.add_argument('--guides',action='store_true');parser.add_argument('--waist',action='store_true');parser.add_argument('--tuck-seam',action='store_true');args=parser.parse_args(sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else [])
if args.tuck_seam:args.waist=True
folder='dressing-guides'if args.guides else 'dressing'
from prepare_actor import prepare_actor
from dressing_assets import shirt_access
from recorded_motion import apply_pose
rig,body,shirt,_,_,_,_=prepare_actor();lift=shirt_access(shirt);tuck=shirt.data.shape_keys.key_blocks['DressingTuck'];arms={g.index for g in body.vertex_groups if g.name.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'))};allowed={v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in arms)<.25 and v.co.z<(1.14 if args.waist else .97)};body_faces=[list(p.vertices)for p in body.data.polygons if all(i in allowed for i in p.vertices)];failures=[];tested=0
for label in ['Wear','Fold','Unfold']:
 d=json.loads((R/'assets'/folder/f'{label}.json').read_text());motion=json.loads((R/'assets'/folder/f'{label}-motion.json').read_text());raw=array.array('f');raw.frombytes((R/'assets'/d['file']).read_bytes());cols=d['cols'];rows=d['rows'];stride=cols*rows*3;faces=[(r*cols+c,r*cols+c+1,(r+1)*cols+c+1,(r+1)*cols+c)for r in range(rows-1)for c in range(cols-1)]
 samples=sorted({*range(0 if label!='Wear'else 219 if args.waist else 195,d['frames'],6),d['frames']-1})
 for f in samples:
  apply_pose(rig,motion['frames'][f]);lift.value=d['shirt_lift'][f];tuck.value=d['shirt_tuck'][f];bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();ev=body.evaluated_get(deps);skin=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],body_faces);ev=shirt.evaluated_get(deps);cloth_points=[Vector((raw[f*stride+i],-raw[f*stride+i+2],raw[f*stride+i+1]))for i in range(0,stride,3)];offset=len(cloth_points);cloth_points.extend(v.co.copy()for v in ev.data.vertices);cloth_faces=faces+[[i+offset for i in p.vertices]for p in ev.data.polygons];clothes=BVHTree.FromPolygons(cloth_points,cloth_faces)
  views=12 if args.waist else 4
  for view in range(views):
   outward=Vector((math.sin(view*math.tau/views),-math.cos(view*math.tau/views),0));side=Vector((-outward.y,outward.x,0))
   for z in ([.67,.75,.83,.90,*[.94+i*.005 for i in range(25)]]if args.tuck_seam else [.67,.75,.83,.90,.94,.97,1.0,1.03,1.06]if args.waist else [.67,.75,.83,.90]):
    for lateral in ([i*.02 for i in range(-9,10)]if args.tuck_seam else [-.10,0,.10]):
     origin=Vector((.012,-.012,z))+outward+side*lateral;hit,_,_,distance=skin.ray_cast(origin,-outward,2)
     if hit is None:continue
     tested+=1;cover,_,_,cover_distance=clothes.ray_cast(origin,-outward,2)
     if cover is None or cover_distance>distance+.002:failures.append({'clip':label,'frame':f,'view':view,'height':z,'lateral':lateral,'skin_distance':distance,'clothing_distance':cover_distance})
 print('DRESSING_COVERAGE_CLIP',label,'tested',tested,'failures',len(failures),flush=True)
(R/'review'/('tuck21-seam-coverage.json'if args.tuck_seam else 'dressing-waist-coverage.json'if args.waist else 'dressing-coverage.json')).write_text(json.dumps({'tested':tested,'failures':failures},indent=2));assert not failures,('Pelvis/upper-thigh exposure',len(failures),failures[:8]);print('DRESSING_COVERAGE_PASS',tested,flush=True)
