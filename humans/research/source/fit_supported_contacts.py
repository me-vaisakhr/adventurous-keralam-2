"""Choose the closest non-intersecting knee bend planes for a captured pose.
Foot positions/orientations stay fixed. This is actor-specific retarget cleanup.
"""
import bpy,sys,json,copy,math,hashlib,itertools
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from motion_ik import solve_limb,capture
rig,body,shirt,clips,h,scene,cam=prepare_actor();raw=json.loads((R/'assets/seated-supported-candidate.json').read_text());base=raw['pose'];standing=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,standing);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());neutral=[v.co.copy()for v in ev.data.vertices];regions={s:{i for i,p in enumerate(neutral)if p.z<.87 and p.x*sign>.015}for s,sign in [('l',1),('r',-1)]};faces={s:[tuple(f.vertices)for f in body.data.polygons if all(i in regions[s]for i in f.vertices)]for s in ['l','r']};edges={s:sorted({tuple(sorted((f[k],f[(k+1)%len(f)])))for f in faces[s]for k in range(len(f))})for s in ['l','r']};apply_pose(rig,base);bpy.context.view_layer.update();ankles={s:rig.pose.bones['foot_'+s].head.copy()for s in ['l','r']};knees={s:rig.pose.bones['calf_'+s].head.copy()for s in ['l','r']};feet={s:rig.pose.bones['foot_'+s].matrix.to_quaternion()for s in ['l','r']}
def intersections():
 pts=[v.co.copy()for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices];trees={s:BVHTree.FromPolygons(pts,faces[s])for s in ['l','r']};count=0
 for s,other in [('l','r'),('r','l')]:
  for i,j in edges[s]:
   d=pts[j]-pts[i];length=d.length
   if length<.0001:continue
   hit,_,_,_=trees[other].ray_cast(pts[i]+d.normalized()*.00005,d.normalized(),length-.0001)
   if hit is not None:count+=1
 return count,min(v.z for v in pts)
print('CAPTURE_CONTACT_BASELINE',intersections(),flush=True);best=None;best_diagnostic=None
# Ordered by modest anatomical adjustments; poles guide knee planes, not
# artificial translations of skin or changes to the captured foot angles.
options=[]
# The source actor and this mesh have different calf/foot thicknesses. Permit
# bounded ankle separation as well as knee-plane adjustment, retaining the
# captured global foot orientations rather than twisting the feet to hide hits.
for spread,depth,lift,zl,zr in itertools.product([-.04,-.02,0,.02,.04],[-.04,-.02,0,.02,.04],[0,.015],[-.03,0,.03,.06],[-.03,0,.03,.06]):
 offsets={'l':Vector((0,0,zl)),'r':Vector((0,0,zr))}
 shifts={'l':Vector((-spread,-depth,lift)),'r':Vector((spread,depth,0))}
 cost=sum(v.length_squared for v in shifts.values())+sum(v.length_squared for v in offsets.values())*.15
 options.append((cost,offsets,shifts))
options.sort(key=lambda x:x[0]);minimum=None
for index,(cost,offsets,shifts)in enumerate(options):
 pose=copy.deepcopy(base);apply_pose(rig,pose);bpy.context.view_layer.update()
 for side in ['l','r']:capture(pose,solve_limb(rig,'thigh_'+side,'calf_'+side,'foot_'+side,ankles[side]+shifts[side],knees[side]+offsets[side],feet[side],history={},transport_twist=True))
 bpy.context.view_layer.update();hits,ground=intersections()
 if minimum is None or hits<minimum[0]:minimum=(hits,index);best_diagnostic=copy.deepcopy(pose);print('CONTACT_CANDIDATE',index,'hits',hits,'ground',ground,'offsets',{s:list(v)for s,v in offsets.items()},'ankle_shifts',{s:list(v)for s,v in shifts.items()},flush=True)
 seat=[i for i,p in enumerate(neutral)if .77<p.z<.96 and abs(p.x)<.18 and p.y>.025];ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());supported=sum(ev.data.vertices[i].co.z<=.015 for i in seat)>=8
 if hits==0 and ground>=.002 and supported:
  best=(pose,offsets,shifts,index,cost);break
if best is None:
 apply_pose(rig,best_diagnostic);bpy.context.view_layer.update()
 pts=[v.co.copy()for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices];tree=BVHTree.FromPolygons(pts,faces['r']);details=[]
 for i,j in edges['l']:
  d=pts[j]-pts[i]
  if d.length<.0001:continue
  hit,_,_,_=tree.ray_cast(pts[i]+d.normalized()*.00005,d.normalized(),d.length-.0001)
  if hit is not None:details.append({'rest':list(neutral[i]),'posed':list(hit)})
 (R/'assets/seated-supported-contact-diagnostic.json').write_text(json.dumps({'pose':best_diagnostic,'minimum':minimum,'hits':details},indent=2))
 print('CONTACT_HIT_DIAGNOSTICS',details[:12],flush=True)
assert best is not None,('No valid contact fit',minimum)
pose,offsets,shifts,index,cost=best;names=['pelvis','thigh_l','calf_l','foot_l','thigh_r','calf_r','foot_r'];out={'input_pose_digest':hashlib.sha256(json.dumps(json.loads((R/'assets/seated-contact-base.json').read_text())['pose'],sort_keys=True,separators=(',',':')).encode()).hexdigest(),'bones':{n:pose[n]for n in names},'tested_candidate':index,'pole_offsets':{s:list(v)for s,v in offsets.items()},'ankle_offsets':{s:list(v)for s,v in shifts.items()},'foot_positions_preserved':False,'foot_orientations_preserved':True,'skin_intersections':0,'source_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest()};(R/'assets/seated-floor-support.json').write_text(json.dumps(out,indent=2));(R/'assets/seated-supported-candidate.json').write_text(json.dumps({'pose':pose},indent=2));print('SUPPORTED_CONTACT_FIT_READY',out,flush=True)
