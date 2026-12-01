"""Continuous anatomical cloth cage with bounded simulated wrinkle motion.

Reference drape is transported along hip/knee/ankle cross sections. Cloth does
not inherit thigh axial twist or snap between nearest skin surfaces. The hidden
closed support represents tuck/friction; the visible overlap remains separate.
"""
import bpy,sys,json,array,math,hashlib
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from support_geometry import rail_weight,project_support_box
ENGINE_SIGNATURE=hashlib.sha256(Path(__file__).read_bytes()+(ROOT/'source/support_geometry.py').read_bytes()).hexdigest()
from actor_finish import lower_garment_collider
rig,body,shirt,clips,height,scene,cam=prepare_actor();standing=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,standing);bpy.context.view_layer.update()
names=['thigh_l','thigh_r','calf_l','calf_r','foot_l','foot_r'];neutral={n:rig.pose.bones[n].head.copy()for n in names};collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height);ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());neutral_skin=[v.co.copy()for v in ev.data.vertices]
hipz=sum(neutral['thigh_'+s].z for s in ['l','r'])/2;kneez=sum(neutral['calf_'+s].z for s in ['l','r'])/2;anklez=sum(neutral['foot_'+s].z for s in ['l','r'])/2

def smooth(t):t=max(0,min(1,t));return t*t*(3-2*t)
def section(z,bones,side=.5,mean_axis=False):
 centers=[]
 if z>hipz:
  for s in ['l','r']:centers.append(bones['thigh_'+s]+Vector((0,0,z-hipz)))
  return centers,Vector((0,0,1)),.078,side
 if z>=kneez:
  t=(hipz-z)/(hipz-kneez);radius=.083*(1-t)+.070*t
  for s in ['l','r']:centers.append(bones['thigh_'+s].lerp(bones['calf_'+s],t))
 else:
  t=max(0,min(1,(kneez-z)/(kneez-anklez)));radius=.070*(1-t)+.052*t
  for s in ['l','r']:centers.append(bones['calf_'+s].lerp(bones['foot_'+s],t))
 ordering=.5+.5*math.tanh((centers[0].x-centers[1].x)/.035);effective=side*ordering+(1-side)*(1-ordering);orientation=.5 if mean_axis else effective
 upper=((bones['thigh_l']-bones['calf_l'])*orientation+(bones['thigh_r']-bones['calf_r'])*(1-orientation)).normalized();lower=((bones['calf_l']-bones['foot_l'])*orientation+(bones['calf_r']-bones['foot_r'])*(1-orientation)).normalized();axis=lower.lerp(upper,smooth((z-kneez+.055)/.11));axis=axis.lerp(Vector((0,0,1)),smooth((z-hipz+.14)/.16)).normalized()
 return centers,axis,radius,effective

for path in sorted((ROOT/'assets/wardrobe').glob('*.json')):
 c=json.loads(path.read_text())
 if not c.get('secured_wrap'):continue
 if '--exclude'in sys.argv and c['label']==sys.argv[sys.argv.index('--exclude')+1]:continue
 if '--clip'in sys.argv and c['label']!=sys.argv[sys.argv.index('--clip')+1]:continue
 clip=next(x for x in clips if x['label']==c['label']);cols=c['cols'];rows=c['rows'];inner=c['inner_columns'];stride=cols*rows*3
 reference=ROOT/'assets/standing-cloth.bin'if c['folded']else ROOT/'source/wardrobe-raw/floor-long.bin';ref=array.array('f');ref.frombytes(reference.read_bytes());refrows=49 if c['folded']else 41;pattern=[]
 for row in range(rows):
  rr=row*(refrows-1)/(rows-1);r0=int(rr);r1=min(refrows-1,r0+1);fraction=rr-r0
  for col in range(cols):
   def at(r):i=(r*cols+col)*3;return Vector((ref[i],-ref[i+2],ref[i+1]))
   p=at(r0).lerp(at(r1),fraction)
   if not c['folded']:
    depth=row/(rows-1);nominal=height*(.574-(.574-.045)*depth);p.z=p.z*(1-smooth((depth-.65)/.35))+nominal*smooth((depth-.65)/.35)
   side=rail_weight(p.x);pair,_,radius,effective=section(p.z,neutral,side);center=pair[0]*effective+pair[1]*(1-effective);indices=[v for v,q in enumerate(neutral_skin)if abs(q.z-p.z)<.035];pattern.append((p.z,p.x-center.x,p.y-center.y,side,indices))
 raw=array.array('f');raw.frombytes((ROOT/'source/wardrobe-raw'/Path(c['file']).name).read_bytes());out=array.array('f',raw);assert len(raw)==stride*len(clip['frames'])
 axes={}
 for frame,pose in enumerate(clip['frames']):
  apply_pose(rig,pose);bpy.context.view_layer.update();bones={n:rig.pose.bones[n].head.copy()for n in names};posed_skin=[v.co.copy()for v in collider.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices]
  for k,(z,x,y,side,indices)in enumerate(pattern):
   pair,axis,radius,effective=section(z,bones,side,c['label']=='Floor');center=pair[0]*effective+pair[1]*(1-effective);
   if c['label']=='Floor':center.y=(pair[0].y+pair[1].y)*.5;center.z=(pair[0].z+pair[1].z)*.5
   axis=Vector((0,max(0,axis.y),max(.05 if c['label']=='Floor'else .25,axis.z))).normalized()
   if c['label']=='Floor'and not c['folded']:
    gravity=smooth((kneez+.03-z)/.34);collapse=smooth((hipz-rig.pose.bones['pelvis'].head.z-.08)/.55);axis=axis.lerp(Vector((0,0,1)),gravity*collapse).normalized();hem_fall=smooth((k//cols/(rows-1)-.85)/.15)*collapse;center.z=center.z*(1-hem_fall)+.022*hem_fall
   if k in axes:
    angle=axes[k].angle(axis);limit=math.radians(5)
    if angle>limit:axis=axes[k].lerp(axis,limit/angle).normalized()
   axes[k]=axis.copy()
   right=Vector((1,0,0));right=(right-axis*right.dot(axis)).normalized();back=axis.cross(right).normalized();d=right*x+back*y
   if d.length<.01:d=-back*.1
   
   if c['label']=='Floor':
    collapse=smooth((hipz-rig.pose.bones['pelvis'].head.z-.08)/.55);d=right*x+back*y*(1-.65*collapse)
   direction=d.normalized();minimum=max(((posed_skin[j]-center).dot(direction)for j in indices),default=radius)+(.005+(height*.021-.005)*smooth((height*.54-z)/(height*.15)));distance=max(d.length,minimum)
   row=k//cols;col=k%cols;i=frame*stride+k*3
   def rp(r,cc):j=frame*stride+(r*cols+cc)*3;return Vector((raw[j],-raw[j+2],raw[j+1]))
   sim=rp(row,col);mean=(rp(max(0,row-1),col)+rp(min(rows-1,row+1),col)+rp(row,max(0,col-1))+rp(row,min(cols-1,col+1)))*.25;wrinkle=max(-.006,min(.006,(sim-mean).length))
   p=center+direction*(distance+wrinkle)
   if c['label']=='Floor'and not c['folded']:
    front=max(0,-direction.y);p.y-=height*.035*gravity*collapse*front;p.z+=radius*gravity*collapse*(1-hem_fall)*front
   prop=clip.get('prop',{})
   if prop.get('kind')in ['chair','table']:
    px,pz,negative_y=prop['position'];p=Vector(project_support_box(p,(px,-negative_y,pz-.022),(prop['width']/2,prop['depth']/2,.022)))
   p.z=max(.014,p.z);out[i:i+3]=array.array('f',(p.x,p.z,-p.y))
  if frame%60==0:print('CAGE_SUPPORT',path.stem,frame,flush=True)
 if c.get('loop'):out[-stride:]=out[:stride]
 target=ROOT/'assets'/c['file'];temp=target.with_suffix('.tmp');temp.write_bytes(out.tobytes());temp.replace(target);c.pop('seated_lap_placement',None);c['anatomical_support']=True;c['support_engine_sha256']=ENGINE_SIGNATURE;c['support_prop_digest']=hashlib.sha256(json.dumps(clip.get('prop',{}),sort_keys=True,separators=(',',':')).encode()).hexdigest();c['cloth_ease_m']=height*.021;c.setdefault('raw_solver',c['solver']);c['solver']='Continuous anatomical cage and bounded offline wrinkle residual';c['support_revision']=14;c['support_reference']='draped neutral cloth; continuous anatomical cage';c['kara_at_start']=bool(c['folded']);c['free_motion_limit_m']=.006;c['motion_digest']=hashlib.sha256(json.dumps(clip['frames'],separators=(',',':')).encode()).hexdigest();path.write_text(json.dumps(c,indent=2))
print('WRAP_SUPPORT_READY',flush=True)
