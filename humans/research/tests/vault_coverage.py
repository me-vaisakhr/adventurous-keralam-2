"""Reject uncovered pelvis/upper thighs, not merely triangle intersections."""
import bpy,sys,json,array
from pathlib import Path
from mathutils import Vector,Quaternion
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=json.loads((R/'assets/contact-vault-motion.json').read_text());eligible=[v.index for v in body.data.vertices if .61<v.co.z<h*.574-.03 and sum(g.weight for g in v.groups if body.vertex_groups[g.group].name.startswith(('pelvis','thigh_')))>.6];eligible=eligible[::4]
folder=sys.argv[sys.argv.index('--folder')+1]if '--folder'in sys.argv else 'vault-bound'
for path in sorted((R/'assets'/folder).glob('*.json')):
 c=json.loads(path.read_text());a=array.array('f');a.frombytes((R/'assets'/c['file']).read_bytes());cols=c['cols'];rows=c['rows'];stride=cols*rows*3;faces=[]
 for row in range(rows-1):
  for col in range(cols-1):
   k=row*cols+col;faces.extend([(k,k+1,k+1+cols),(k,k+1+cols,k+cols)])
 failures=[];tested=0
 for f in range(0,len(clip['frames']),3):
  apply_pose(rig,clip['frames'][f]);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());sv=shirt.evaluated_get(bpy.context.evaluated_depsgraph_get());skin=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons]);shirt_tree=BVHTree.FromPolygons([v.co.copy()for v in sv.data.vertices],[list(p.vertices)for p in sv.data.polygons]);points=[Vector((a[f*stride+i],-a[f*stride+i+2],a[f*stride+i+1]))for i in range(0,stride,3)];cloth=BVHTree.FromPolygons(points,faces)
  for i in eligible:
   v=ev.data.vertices[i];origin=v.co+v.normal*.001;n=v.normal;occlusion=skin.ray_cast(origin,n,.18)[0]
   if occlusion is not None:continue
   tested+=1
   if cloth.ray_cast(origin,n,.35)[0]is None and shirt_tree.ray_cast(origin,n,.35)[0]is None:failures.append((f,i,list(v.co)))
 print('VAULT_PROTECTED_COVERAGE',path.stem,'tested',tested,'uncovered',len(failures),'examples',failures[:6],flush=True)
 assert not failures,'Mundu leaves protected upper-thigh/pelvis skin uncovered'
print('VAULT_COVERAGE_PASS',flush=True)
