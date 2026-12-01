"""Lower-body-only guided wrap for the floor entry/exit route.
A bounded geometric drape, not an unrestricted physical cloth simulation.
"""
import bpy,sys,json,array,math,numpy as np
from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']=='Floor');standing=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,standing);bpy.context.view_layer.update()
arm={g.index for g in body.vertex_groups if g.name.startswith(('upperarm','lowerarm','hand','index_','middle_','ring_','pinky_','thumb_'))};lower_ids=[v.index for v in body.data.vertices if v.co.z<.982 and sum(g.weight for g in v.groups if g.group in arm)<.25];waist_ids=[v.index for v in body.data.vertices if abs(v.co.z-1.002)<.025 and abs(v.co.x)<.25 and sum(g.weight for g in v.groups if g.group in arm)<.25];cols=97;rows=49
normals=np.array([(math.cos(a)*s,math.sin(a)*s,1.)for s in [.3,.8,1.8,4.]for a in np.linspace(0,math.tau,24,endpoint=False)]+[(0,0,1.)]);out={m:array.array('f')for m in ['long','folded']};last={}
def smooth(t):t=max(0,min(1,t));return t*t*(3-2*t)
for frame,pose in enumerate(clip['frames']):
 if frame>184:
  for m in out:out[m].extend(last[m])
  continue
 apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());skin=np.array([tuple(v.co)for v in ev.data.vertices]);lower=skin[lower_ids];root=rig.pose.bones['pelvis'].head;waist=np.array([root.x,root.y,root.z+.115]);knee=max(rig.pose.bones['calf_'+s].head.z for s in ['l','r']);lap=max(smooth((knee-waist[2]+.15)/.15),smooth((.5-root.z)/.2));planes=np.max(lower@normals.T,axis=0)
 for mode in out:
  folded=mode=='folded';points=[]
  for row in range(rows):
   t=row/(rows-1);depth=(2*t if t<=.5 else 2*(1-t))if folded else t;span=math.tau+1.5*(1-depth)+.12*depth;angles=-math.pi/2-span*(1-np.linspace(0,1,cols));directions=np.column_stack((np.cos(angles),np.sin(angles)));hem=(max(.025,knee-.05)*(1-smooth((.45-root.z)/.2))+.016*smooth((.45-root.z)/.2))if folded else .016;z=waist[2]*(1-depth)+hem*depth
   band=np.abs(lower[:,2]-z)<.035
   section=lower[band]if np.any(band)else lower[np.argsort(np.abs(lower[:,2]-z))[:40]];center=np.mean(section[:,:2],axis=0);center=center*(smooth(depth/.12))+waist[:2]*(1-smooth(depth/.12));radii=np.maximum(.075,np.max((section[:,:2]-center)@directions.T,axis=0)+.016);vertical=np.column_stack((center+directions*radii[:,None],np.full(cols,z)))
   rim=np.maximum(.14,np.max((lower[:,:2]-waist[:2])@directions.T,axis=0)+.022);waist_radius=np.max((skin[waist_ids,:2]-waist[:2])@directions.T,axis=0)+.010;spread=min(1,depth/.72);xy=waist[:2]+directions*(waist_radius*(1-spread)+rim*spread)[:,None];roof=np.min(planes[:,None]-normals[:,0,None]*xy[:,0]-normals[:,1,None]*xy[:,1],axis=0)+.025;lap_z=np.maximum(.016,np.maximum(waist[2]*(1-spread)**1.7,roof));fall=max(0,(depth-.72)/.28);lap_z=lap_z*(1-fall)+.016*fall;seated=np.column_stack((xy,lap_z));p=vertical*(1-lap)+seated*lap
   p[:,:2]+=directions*(.0015*np.sin(angles*11+frame*.04)*math.sin(math.pi*depth))[:,None]
   if folded and t>.5:p[:,:2]+=directions*(.005*(2*t-1));p[:,2]+=.004*(2*t-1)
   p[:,2]=np.maximum(.010,p[:,2]);points.extend(p.tolist())
  points=np.array(points);assert np.isfinite(points).all()and np.max(np.abs(points[:,:2]))<1.2
  flat=array.array('f',(v for p in points for v in(p[0],p[2],-p[1])));out[mode].extend(flat);last[mode]=flat
 if frame%30==0:print('FLOOR_ROUTE_CLOTH',frame,'lap',lap,flush=True)
folder=R/'assets/transition-cloth';folder.mkdir(exist_ok=True)
for mode in out:
 c=json.loads((R/'assets/wardrobe'/f'Floor-{mode}.json').read_text());name=f'floor-{mode}.bin';(folder/name).write_bytes(out[mode].tobytes());c.update(cols=cols,rows=rows,inner_columns=0,file='transition-cloth/'+name,construction='open-rectangular-wrap',physical_hem_border=True,solver='Lower-body-only bounded guided drape for action routing',experimental=True);c.pop('fold_variants',None);(folder/f'Floor-{mode}.json').write_text(json.dumps(c,indent=2))
print('FLOOR_TRANSITION_CLOTH_READY',flush=True)
