"""Rendered triangle-edge skin contacts across every action and garment."""
import bpy,sys,json,array
from pathlib import Path
from mathutils import Vector,Quaternion
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,h,s,cam=prepare_actor();collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,h);reports=[]
folder=sys.argv[sys.argv.index('--folder')+1]if '--folder'in sys.argv else 'seated-capture'if '--captured'in sys.argv else 'projected-pilots'if '--projected'in sys.argv else 'tailored-pilots'if '--tailored'in sys.argv else 'static-calibrated'if '--calibrated'in sys.argv else 'hem-pilots'if '--hem-pilot'in sys.argv else 'static-pilots'if '--static-drape'in sys.argv else 'drape-pilots'if '--drape-pilot'in sys.argv else 'wardrobe'
for path in sorted((R/'assets'/folder).glob('*.json')):
 c=json.loads(path.read_text())
 if 'label'not in c:continue
 if '--clip'in sys.argv and c['label']!=sys.argv[sys.argv.index('--clip')+1]:continue
 if '--secured-only'in sys.argv and not c.get('secured_wrap'):continue
 audit_mesh=body if '--render-skin'in sys.argv else collider
 clip=json.loads((R/'assets'/c['motion_file']).read_text())if c.get('motion_file')else json.loads((R/'assets/contact-vault-motion.json').read_text())if c.get('contact_motion',False)else next(x for x in clips if x['label']==c['label']);a=array.array('f');a.frombytes((R/'assets'/c['file']).read_bytes());cols=c['cols'];rows=c['rows'];inner=c.get('inner_columns',0);stride=cols*rows*3;edges=set()
 for r in range(rows-1):
  for col in range(cols):
   if inner and col==inner-1:b=r*cols
   elif col==cols-1:continue
   else:b=r*cols+col+1
   k=r*cols+col
   for i,j in [(k,b),(k,b+cols),(k,k+cols),(b,b+cols)]:edges.add(tuple(sorted((i,j))))
 hits=[];visible=[];frames=sorted(set(list(range(0,len(clip['frames']),12))+[len(clip['frames'])-1]))
 if '--all-frames'in sys.argv:frames=list(range(len(clip['frames'])))
 if '--subframes'in sys.argv:frames=[i*.5 for i in range((len(clip['frames'])-1)*2+1)]
 if '--settled-only'in sys.argv:frames=[round(.85*(len(clip['frames'])-1))]
 for f in frames:
  fa=int(f);fb=min(fa+1,len(clip['frames'])-1);fraction=f-fa
  pose=clip['frames'][fa]if fraction==0 else {n:{'q':list(Quaternion(clip['frames'][fa][n]['q']).slerp(Quaternion(clip['frames'][fb][n]['q']),fraction)),'p':list(Vector(clip['frames'][fa][n]['p']).lerp(Vector(clip['frames'][fb][n]['p']),fraction))}for n in clip['frames'][fa]}
  apply_pose(rig,json.loads((R/'assets'/c.get('static_pose_file','seated-capture/pose-'+('folded'if c.get('folded')else 'long')+'.json')).read_text())['pose']if '--captured'in sys.argv else pose);bpy.context.view_layer.update();ev=audit_mesh.evaluated_get(bpy.context.evaluated_depsgraph_get());shirt_ev=shirt.evaluated_get(bpy.context.evaluated_depsgraph_get());shirt_tree=BVHTree.FromPolygons([v.co.copy()for v in shirt_ev.data.vertices],[list(p.vertices)for p in shirt_ev.data.polygons]);tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons]);pts=[Vector((a[fa*stride+i],-a[fa*stride+i+2],a[fa*stride+i+1])).lerp(Vector((a[fb*stride+i],-a[fb*stride+i+2],a[fb*stride+i+1])),fraction)for i in range(0,stride,3)];cloth_faces=[]
  for row in range(rows-1):
   for col in range(cols):
    if inner and col==inner-1:b=row*cols
    elif col==cols-1:continue
    else:b=row*cols+col+1
    k=row*cols+col;cloth_faces.extend([(k,b,b+cols),(k,b+cols,k+cols)])
  cloth_tree=BVHTree.FromPolygons(pts,cloth_faces)
  for i,j in edges:
   d=pts[j]-pts[i];length=d.length
   if length<.0001:continue
   hit,n,face,_=tree.ray_cast(pts[i]+d.normalized()*.00005,d.normalized(),length-.0001)
   if hit is not None:
    hits.append((f,i,j));other,_,_,distance=cloth_tree.ray_cast(hit+n*.35,-n,.36)
    if other is None or distance>.348:
     shirt_hit,_,_,shirt_distance=shirt_tree.ray_cast(hit+n*.35,-n,.36)
     if shirt_hit is None or shirt_distance>.348:
      visible.append((f,i,j))
      if len(visible)<8:print('VISIBLE_SKIN',list(hit),[(body.vertex_groups[g.group].name,round(g.weight,2))for g in ev.data.vertices[ev.data.polygons[face].vertices[0]].groups if g.weight>.3],flush=True)
 report={'profile':path.stem,'sampled_frames':len(frames),'skin_edge_crossings':len(hits),'visible_edge_crossings':len(visible),'examples':visible[:6]};reports.append(report);print('SURFACE_AUDIT',report,flush=True)
(R/'review'/('wardrobe-surface-audit-11.json'if folder=='wardrobe'else folder+'-surface-audit.json')).write_text(json.dumps(reports,indent=2));assert not any(r['visible_edge_crossings']for r in reports),'Skin crossings remain visible through outer cloth';print('WARDROBE_SURFACE_AUDIT_PASS',flush=True)
