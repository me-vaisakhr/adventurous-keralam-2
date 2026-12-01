"""Continuous safety-vault wrap transported by measured anatomical sections.

The wrap uses one open rectangular sheet with front overlap. Convex skin
sections supply clearance; a fixed cotton ease supplies the standing drape.
Returned folded cloth follows the same sections, without a second floating
waist tube. This is an authored deformation guide, not a cloth physics claim.
"""
import bpy,sys,json,array,math,hashlib
from pathlib import Path
import numpy as np
from mathutils import Vector
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=json.loads((R/'assets/contact-vault-motion.json').read_text());cols=97;rows=49;out={m:array.array('f')for m in ['long','folded']};angles=np.linspace(-1.75,math.tau,cols);directions=np.array([np.sin(angles),-np.cos(angles)]).T
leg_groups={g.index for g in body.vertex_groups if g.name in ['pelvis','spine_01']or g.name.startswith(('thigh_','calf_','foot_'))};eligible=np.array([v.index for v in body.data.vertices if .08<v.co.z<h*.60 and sum(g.weight for g in v.groups if g.group in leg_groups)>.50]);rest=np.array([v.co[:]for v in body.data.vertices]);bands={}
for mode in out:
 heights=[];indices=[]
 for row in range(rows):
  t=row/(rows-1);depth=(2*t if t<.5 else 2*(1-t))if mode=='folded'else t;z=h*(.574-(.574-(.31 if mode=='folded'else .060))*depth);ids=eligible[np.abs(rest[eligible,2]-z)<.026]
  if len(ids)<8:ids=eligible[np.argsort(np.abs(rest[eligible,2]-z))[:32]]
  heights.append(z);indices.append(ids)
 bands[mode]=(heights,indices)
def hull(points):
 points=sorted(set(map(tuple,points)))
 def cross(a,b,c):return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
 low=[]
 for p in points:
  while len(low)>1 and cross(low[-2],low[-1],p)<=0:low.pop()
  low.append(p)
 high=[]
 for p in reversed(points):
  while len(high)>1 and cross(high[-2],high[-1],p)<=0:high.pop()
  high.append(p)
 return np.array(low[:-1]+high[:-1])
metrics=[]
for frame,pose in enumerate(clip['frames']):
 apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());skin=np.array([v.co[:]for v in ev.data.vertices])
 for mode in out:
  heights,indices=bands[mode];centers=np.array([skin[ids].mean(axis=0)for ids in indices]);points=[];max_perimeter=0
  for row,(z,ids)in enumerate(zip(heights,indices)):
   t=row/(rows-1);depth=(2*t if t<.5 else 2*(1-t))if mode=='folded'else t;returned=max(0,2*t-1)if mode=='folded'else 0
   # Use the direction along the anatomical centerline, always oriented upward.
   rr=min(row,rows-1-row)if mode=='folded'else row
   upper=max(0,rr-1);lower=min(24 if mode=='folded'else rows-1,rr+1);axis=centers[upper]-centers[lower]
   if np.linalg.norm(axis)<1e-6:axis=np.array([0.,0.,1.])
   axis/=np.linalg.norm(axis)
   if axis[2]<0:axis=-axis
   x=np.array([1.,0.,0.]);x-=axis*np.dot(axis,x);x/=np.linalg.norm(x);y=np.cross(axis,x);center=centers[row];local=np.array([(skin[ids]-center)@x,(skin[ids]-center)@y]).T;poly=hull(local);n=np.stack([np.roll(poly,-1,axis=0)[:,1]-poly[:,1],poly[:,0]-np.roll(poly,-1,axis=0)[:,0]],axis=1);c=np.sum(n*poly,axis=1)+np.linalg.norm(n,axis=1)*(.008+.006*depth+.005*returned);den=n@directions.T;rad=np.min(np.where(den>1e-9,c[:,None]/np.maximum(den,1e-9),np.inf),axis=0)
   # Preserve wearing ease, rather than inflating the whole body to clear one leg.
   base_x=.17+.045*depth;base_y=.125+.045*depth;loose=1/np.sqrt((directions[:,0]/base_x)**2+(directions[:,1]/base_y)**2);rad=np.maximum(rad,loose)
   # Waist remains a tucked single edge; the front fold does not become a ring.
   spiral=.004*np.linspace(0,1,cols)+.004*returned;crease=.001*np.sin(angles*9+depth*1.5)*math.sin(math.pi*depth);rad+=spiral+crease
   ring=center+(directions[:,0]*rad)[:,None]*x+(directions[:,1]*rad)[:,None]*y
   if row==0 or(mode=='folded'and row==rows-1):
    # Match the actual skin level at the attachment, with only 5–9 mm ease.
    required=np.min(np.where(den>1e-9,(np.sum(n*poly,axis=1)+np.linalg.norm(n,axis=1)*(.005+.004*returned))[:,None]/np.maximum(den,1e-9),np.inf),axis=0);ring=center+(directions[:,0]*(required+spiral))[:,None]*x+(directions[:,1]*(required+spiral))[:,None]*y
   ring[:,2]=np.maximum(.012,ring[:,2]);points.extend(ring.tolist());max_perimeter=max(max_perimeter,float(np.linalg.norm(np.diff(ring,axis=0),axis=1).sum()))
  points=np.array(points);out[mode].extend(points[:,[0,2,1]].reshape(-1)*np.tile([1,1,-1],len(points)));metrics.append((mode,frame,max_perimeter))
 if frame%30==0:print('VAULT_GUIDED_WRAP',frame,flush=True)
folder=R/'assets/vault-guided';folder.mkdir(exist_ok=True)
for mode,a in out.items():
 name='vault-'+mode+'.bin';(folder/name).write_bytes(a.tobytes());meta=json.loads((R/'assets/physical-contacts'/('Vault-'+mode+'.json')).read_text());meta.update(file='vault-guided/'+name,cols=cols,rows=rows,inner_columns=0,frames=len(clip['frames']),duration=clip['duration'],construction='single-rectangular-wrap'if mode=='long'else 'guided-folded-open-wrap',angular_pattern='full-open',contact_motion=True,validated_contacts=False,solver='Authored anatomical section transport with continuous cotton overlap',motion_digest=hashlib.sha256(json.dumps(clip['frames'],separators=(',',':')).encode()).hexdigest());meta.pop('rejected_reason',None);(folder/('Vault-'+mode+'.json')).write_text(json.dumps(meta,indent=2))
print('VAULT_GUIDED_READY','max_material_span',max(x[2]for x in metrics),flush=True)
