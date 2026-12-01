"""The new supported cross-front sweep must not drive the hands through each other."""
import sys,json,argparse
from pathlib import Path
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
parser=argparse.ArgumentParser();parser.add_argument('--folder',default='dressing-guides',choices=['dressing','dressing-guides']);args=parser.parse_args(sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else [])
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,*_=prepare_actor();faces={}
for side in ['l','r']:
 groups={g.index for g in body.vertex_groups if g.name.endswith('_'+side)and g.name.startswith(('hand_','index_','middle_','ring_','pinky_','thumb_'))};allowed={v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in groups)>.5};faces[side]=[list(p.vertices)for p in body.data.polygons if all(i in allowed for i in p.vertices)]
clip=json.loads((R/'assets'/args.folder/'Fold-motion.json').read_text());failures=[];samples=0
for f in range(110,211):
 apply_pose(rig,clip['frames'][f]);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());points=[v.co.copy()for v in ev.data.vertices];left=BVHTree.FromPolygons(points,faces['l']);right=BVHTree.FromPolygons(points,faces['r']);hits=left.overlap(right);samples+=1
 if hits:failures.append({'frame':f,'pairs':len(hits)})
(R/'review/tuck21-hand-separation.json').write_text(json.dumps({'samples':samples,'failures':failures},indent=2));print('DRESSING_HAND_SEPARATION',samples,'failures',failures[:10],flush=True);assert not failures,'The supporting and sweeping hands intersect';print('DRESSING_HAND_SEPARATION_PASS',flush=True)
