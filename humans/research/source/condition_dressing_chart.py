"""Transfer baked cotton inertia through one smooth spatial material chart.

Independent per-vertex body/self projections can undo the repaired layer order.
A shared cylindrical displacement field instead moves nearby layers together.
Active grips and the original waist are retained; the constrained front tuck is
quiet while free lower panels retain the measured simulation's lag and settling.
Run in Blender's Python (NumPy bundled), after simulate_dressing.py --fold-only.
"""
import array,copy,json,math,sys,hashlib
from pathlib import Path
import numpy as np
R=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(R/'source'))
from fitted_shirt_slot import BASIS_SEAM_CLEARANCE_M
from dressing_assets import FRONT_TUCK_LIFT_M
FROM_RAW='--from-raw'in sys.argv
NPHI=32;NZ=28;BOTTOM=.04;TOP=1.12;REF_RADIUS=.20

def smooth(x):
 x=np.clip(x,0,1);return x*x*(3-2*x)

def coordinates(points):
 x=points[...,0]-.012;z=points[...,2]-.012
 return np.arctan2(x,z),np.hypot(x,z)

def grid_coordinates(phi,height):
 u=(phi+math.pi)/(2*math.pi)*NPHI;v=np.clip((height-BOTTOM)/(TOP-BOTTOM)*(NZ-1),0,NZ-1)
 return u,v

def blur(field):
 horizontal=(np.roll(field,1,axis=1)+2*field+np.roll(field,-1,axis=1))*.25
 above=np.concatenate([horizontal[:1],horizontal[:-1]],axis=0);below=np.concatenate([horizontal[1:],horizontal[-1:]],axis=0)
 return (above+2*horizontal+below)*.25

def make_field(guide,physical):
 phi,radius=coordinates(guide);delta=physical-guide
 components=np.stack([delta[:,0]*np.sin(phi)+delta[:,2]*np.cos(phi),delta[:,0]*np.cos(phi)-delta[:,2]*np.sin(phi),delta[:,1]],axis=-1)
 # Contact impulses should not contaminate the surrounding free cotton field.
 components=np.clip(components,[-.04,-.05,-.05],[.04,.05,.05]);u,v=grid_coordinates(phi,guide[:,1]);c=np.floor(u).astype(int)%NPHI;r=np.floor(v).astype(int);fx=u-np.floor(u);fy=v-r
 sums=np.zeros((NZ,NPHI,3));weights=np.zeros((NZ,NPHI,1))
 for dc,dr,w in [(0,0,(1-fx)*(1-fy)),(1,0,fx*(1-fy)),(0,1,(1-fx)*fy),(1,1,fx*fy)]:
  rr=np.minimum(r+dr,NZ-1);cc=(c+dc)%NPHI;np.add.at(sums,(rr,cc),components*w[:,None]);np.add.at(weights,(rr,cc),w[:,None])
 for _ in range(3):sums=blur(sums);weights=blur(weights)
 field=sums/np.maximum(weights,1e-9)
 return np.clip(field,[-.0008,-.010,-.018],[.0025,.010,.012])

def sample_field(field,points):
 phi,_=coordinates(points);u,v=grid_coordinates(phi,points[:,1]);c=np.floor(u).astype(int)%NPHI;r=np.floor(v).astype(int);fx=(u-np.floor(u))[:,None];fy=(v-r)[:,None]
 lo=field[r,c]*(1-fx)+field[r,(c+1)%NPHI]*fx;hi=field[np.minimum(r+1,NZ-1),c]*(1-fx)+field[np.minimum(r+1,NZ-1),(c+1)%NPHI]*fx
 return lo*(1-fy)+hi*fy

def retain_contacts(field,profile,frame,waist):
 phi=np.arange(NPHI)/NPHI*(2*math.pi)-math.pi;heights=np.linspace(BOTTOM,TOP,NZ);angles,height=np.meshgrid(phi,heights)
 weight=smooth((waist-height-.015)/.05)
 # The tied/front hand-held material is constrained; free panels below it move.
 # The fitted front above the lower thigh is a body contact region. Free
 # vertical inertia there used to slide a clear layer into the underlayer's
 # upper edge. Retain the shared source fit there; let the lower panels sway.
 front=1-smooth((np.abs(angles)-.65)/.45);upper=smooth((height-.64)/.08);weight*=1-front*upper
 for grip in profile['grips'][frame]+profile.get('foot_pins',[[]for _ in range(profile['frames'])])[frame]:
  p=grip['contact'];contact=np.array([[p[0],p[2],-p[1]]]);angle,_=coordinates(contact);angular=(angles-angle[0]+math.pi)%(2*math.pi)-math.pi;distance=np.hypot(angular*REF_RADIUS,height-p[2]);weight*=smooth((distance-.09)/.09)
 return field*weight[...,None]

# Reference fitting surface before any returned layers are present.
base_profile=json.loads((R/'assets/dressing-guides/Fold.json').read_text());base_frame=np.fromfile(R/'assets'/base_profile['file'],dtype=np.float32).reshape(base_profile['frames'],base_profile['rows'],base_profile['cols'],3)[0].astype(np.float64);base_waist=float(base_frame[0,:,1].mean());base_hem=float(base_frame[-1,:,1].mean());base_radii=np.hypot(base_frame[...,0]-.012,base_frame[...,2]-.012)

def body_radius(phi,height):
 u=((phi+1.5)%(2*math.pi))/(2*math.pi+1.5);c=u*(base_profile['cols']-1);r=np.clip((base_waist-height)/(base_waist-base_hem)*(base_profile['rows']-1),0,base_profile['rows']-1);j=np.floor(c).astype(int);k=np.floor(r).astype(int);fx=c-j;fy=r-k
 lo=base_radii[k,j]*(1-fx)+base_radii[k,np.minimum(j+1,base_profile['cols']-1)]*fx;hi=base_radii[np.minimum(k+1,base_profile['rows']-1),j]*(1-fx)+base_radii[np.minimum(k+1,base_profile['rows']-1),np.minimum(j+1,base_profile['cols']-1)]*fx
 return lo*(1-fy)+hi*fy-.012*u

def compact_lower_returns(points,label):
 # As the hem unrolls near the ankles its stacked gap becomes millimetres,
 # not the centimetre-scale turn needed at knee height. Apply one monotone
 # radial map to every layer; no individual radius clipping or body hiding.
 out=points.copy();phi,radius=coordinates(points);surface=body_radius(phi,points[...,1]);spacing=.20+.80*smooth((points[...,1]-base_hem)/.40)
 if label=='Fold':spacing=1-(1-spacing)*smooth((np.arange(len(points))/30-1.45)/.30)[:,None]
 new_radius=surface+(radius-surface)*spacing;out[...,0]=.012+new_radius*np.sin(phi);out[...,2]=.012+new_radius*np.cos(phi)
 return out

previous_field=None
for label in ['Fold','Unfold']:
 guide_path=R/'assets/dressing-guides'/f'{label}.json';profile=json.loads(guide_path.read_text());source=np.fromfile(R/'assets'/profile['file'],dtype=np.float32).reshape(profile['frames'],-1,3).astype(np.float64)
 physical_profile=json.loads((R/'assets/dressing'/f'{label}.json').read_text());raw_path=R/'assets/dressing'/f'{label.lower()}.raw-physics.bin'
 assert FROM_RAW or physical_profile['solver'].startswith('Blender offline'),'Condition a fresh bake, or explicitly reprocess its preserved raw input'
 if FROM_RAW:
  assert raw_path.exists(),'No preserved raw bake'
  for key,path in [('source_guide_sha256',R/'assets'/profile['file']),('source_motion_sha256',R/'assets/dressing-guides'/f'{label}-motion.json')]:
   assert hashlib.sha256(path.read_bytes()).hexdigest()==physical_profile['simulation'][key],('Raw bake is stale',label,key)
 physical=np.fromfile(raw_path if FROM_RAW else R/'assets'/physical_profile['file'],dtype=np.float32).reshape(profile['frames'],-1,3).astype(np.float64)
 assert source.shape==physical.shape,'Bake and material chart must use identical grids'
 if not FROM_RAW:physical.astype(np.float32).tofile(raw_path)
 source=compact_lower_returns(source,label);physical=compact_lower_returns(physical,label)
 fields=np.stack([make_field(guide,simulated)for guide,simulated in zip(source,physical)])
 for _ in range(2):
  old=fields.copy();fields[1:-1]=(old[:-2]+2*old[1:-1]+old[2:])*.25
 if previous_field is not None:
  for f in range(7):
   blend=float(smooth(f/6));fields[f]=previous_field*(1-blend)+fields[f]*blend
 previous_field=fields[-1].copy()
 waist=float(source[0,:profile['cols'],1].mean());output=source.copy();minimum_jacobian=1.;maximum_delta=0.;maximum_pin_correction=0.;maximum_radius=0.
 for f,guide in enumerate(source):
  field=retain_contacts(fields[f],profile,f,waist)
  # Bound spatial gradients: the shared map must not fold over itself.
  for _ in range(8):
   angular=field[...,1]/REF_RADIUS;vertical=field[...,2];du=(np.roll(angular,-1,axis=1)-np.roll(angular,1,axis=1))/(4*math.pi/NPHI);dv=(np.roll(vertical,-1,axis=1)-np.roll(vertical,1,axis=1))/(4*math.pi/NPHI);uz=np.gradient(angular,(TOP-BOTTOM)/(NZ-1),axis=0);vz=np.gradient(vertical,(TOP-BOTTOM)/(NZ-1),axis=0);jacobian=(1+du)*(1+vz)-uz*dv
   if jacobian.min()>.60:break
   field*=.7
  minimum_jacobian=min(minimum_jacobian,float(jacobian.min()));offset=sample_field(field,guide);phi,radius=coordinates(guide);out_phi=phi+offset[:,1]/REF_RADIUS;out_radius=radius+offset[:,0];output[f,:,0]=.012+out_radius*np.sin(out_phi);output[f,:,2]=.012+out_radius*np.cos(out_phi);output[f,:,1]=guide[:,1]+offset[:,2]
  # Explicit material grips retain their actual skin-pad contact. Most are
  # already exact grid points; early rear-hem pickup uses a small local patch.
  for grip in profile['grips'][f]+profile.get('foot_pins',[[]for _ in range(profile['frames'])])[f]:
   row=round(grip['v']*(profile['rows']-1));col=round(grip['u']*(profile['cols']-1));i=row*profile['cols']+col;p=grip['contact'];target=np.array([p[0],p[2],-p[1]]);delta=target-output[f,i];maximum_pin_correction=max(maximum_pin_correction,float(np.linalg.norm(delta)))
   for r in range(max(0,row-2),min(profile['rows'],row+3)):
    for c in range(max(0,col-2),min(profile['cols'],col+3)):
     output[f,r*profile['cols']+c]+=delta*math.exp(-((r-row)/1.5)**2-((c-col)/1.5)**2)
  output[f,:profile['cols']]=guide[:profile['cols']]
  maximum_delta=max(maximum_delta,float(np.linalg.norm(output[f]-guide,axis=1).max()));maximum_radius=max(maximum_radius,float(coordinates(output[f])[1].max()))
 # Dampen only old-style collision impulses during the initial foot pickup.
 # The repaired front sheet after 2.5s is never independently filtered.
 if label=='Fold':
  held=[{round(g['v']*(profile['rows']-1))*profile['cols']+round(g['u']*(profile['cols']-1))for g in profile['grips'][f]+profile['foot_pins'][f]}for f in range(profile['frames'])]
  for _ in range(2):
   old=output.copy()
   for f in range(1,75):
    delta=(old[f-1]+old[f+1])*.5-old[f];length=np.linalg.norm(delta,axis=1);mask=length>.02;mask[:profile['cols']*2]=False
    for index in held[f]:mask[index]=False
    scale=np.minimum(.5,.012/np.maximum(length,1e-8));output[f,mask]+=delta[mask]*scale[mask,None]
 dest=R/'assets/dressing'/f'{label.lower()}.bin';physical.astype(np.float32).tofile(dest.with_suffix('.simulated.bin'));output.astype(np.float32).tofile(dest)
 simulation=copy.deepcopy(physical_profile['simulation'])
 simulation.setdefault('shirt_collider_fit',{'basis_clearance_m':.003,'front_tuck_lift_m':.080})
 final=copy.deepcopy(profile);final.update(file=f'dressing/{label.lower()}.bin',solver='Nested continuous material chart with smooth shared displacement from offline cotton dynamics',simulation=simulation,validated_contacts=False,material_chart={'minimum_sampled_map_jacobian':minimum_jacobian,'maximum_secondary_displacement_m':maximum_delta,'maximum_grid_pin_correction_m':maximum_pin_correction,'maximum_radius_m':maximum_radius,'original_waist_and_active_grips_retained':True,'added_cover_geometry':False,'lower_return_spacing_minimum_scale':.20,'physics_use':'bounded secondary inertia; final contacts verified on conditioned geometry','raw_bake_shirt_fit':simulation['shirt_collider_fit'],'final_shirt_fit':{'basis_clearance_m':BASIS_SEAM_CLEARANCE_M,'front_tuck_lift_m':FRONT_TUCK_LIFT_M}})
 for grip_frames in [final['grips'],final.get('foot_pins',[])]:
  for grips in grip_frames:
   for grip in grips:
    grip['row']=round(grip['v']*(profile['rows']-1));grip['col']=round(grip['u']*(profile['cols']-1))
 (R/'assets/dressing'/f'{label}.json').write_text(json.dumps(final,separators=(',',':')));(R/'assets/dressing'/f'{label}-motion.json').write_bytes((R/'assets/dressing-guides'/f'{label}-motion.json').read_bytes());print('DRESSING_CHART_DYNAMICS',label,final['material_chart'],flush=True)
