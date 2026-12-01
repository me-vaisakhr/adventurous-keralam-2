"""Anatomical two-bone gait authoring for long wraps; lengths never stretch."""
import math
from mathutils import Vector,Quaternion

def smooth(x):return x*x*x*(x*(x*6-15)+10)
def pose(rig,label,t,measured=False,loop_duration=6):
 bones=rig.data.bones;rest={b.name:b.matrix_local.to_quaternion()for b in bones}
 cycle=1.62 if measured else 1.46
 if label=='Jog':cycle=.84 if measured else .78
 phase=2*math.pi*t/cycle
 still_phase=2*math.pi*t/loop_duration
 moving=label in ['Walk','Jog'];jog=label=='Jog'
 stride=(.52 if measured else .58) if jog else (.29 if measured else .36)
 support=.40 if jog else .64
 pelvis=bones['pelvis'].head_local.copy();offset=Vector((0,0,0));goals={};contacts={}
 if moving:
  half=stride*.5;length=(bones['thigh_l'].head_local-bones['calf_l'].head_local).length+(bones['calf_l'].head_local-bones['foot_l'].head_local).length
  rise=length-math.sqrt(max(.01,length*length-half*half))
  offset.x=(.006 if measured else .009)*math.sin(phase)
  offset.z=(-.050+.035*math.cos(phase*2+.20*math.pi)) if jog else -rise*.52-rise*.52*math.cos(phase*2)
 else:
  upper=(bones['thigh_l'].head_local-bones['calf_l'].head_local).length
  lower=(bones['calf_l'].head_local-bones['foot_l'].head_local).length
  offset.z=bones['foot_l'].head_local.z+upper+lower-.002-bones['thigh_l'].head_local.z
  offset.x=(.003 if measured else .0045)*math.sin(still_phase)
 yaw=-(.060 if measured else .075)*math.cos(phase) if moving else .006*math.sin(still_phase+.6)
 lean=math.radians(6 if jog else .8) if moving else 0
 roll=-.012*math.sin(phase) if moving else 0
 pelvis_delta=Quaternion(Vector((0,0,1)),yaw)@Quaternion(Vector((0,1,0)),roll)
 goals['pelvis']=pelvis_delta@rest['pelvis']
 for n in ['spine_01','spine_02','spine_03','neck_01','head','clavicle_l','clavicle_r']:
  counter=-yaw*(.65 if n!='head' else .10)
  breathe=.0025*math.sin(phase*2 if moving else still_phase)
  goals[n]=Quaternion(Vector((1,0,0)),lean+breathe)@Quaternion(Vector((0,0,1)),counter)@Quaternion(Vector((0,1,0)),-roll*.75 if n!='head' else 0)@rest[n]
 def orient(name,direction):
  return (rest[name]@Vector((0,1,0))).rotation_difference(direction.normalized())@rest[name]
 def foot_path(side,sign,shift):
  u=(t/cycle+shift)%1 if moving else 0
  pitch=0;lift=0;travel=0
  if moving:
   if u<support:
    s=u/support;travel=-stride*.5+stride*s
    pitch=math.radians(-4 if jog else -7)*(1-min(1,s/.18))+math.radians(22 if jog else 14)*max(0,(s-.75)/.25)
    contacts[side]=True
   else:
    s=(u-support)/(1-support);travel=stride*.5-stride*smooth(s)
    lift=(.145 if jog else .032)*math.sin(math.pi*s)**1.3
    pitch=math.radians(22-26*smooth(s)) if jog else math.radians(7)*math.cos(math.pi*s)
    contacts[side]=False
  else:contacts[side]=True
  foot=bones['foot_'+side].head_local.copy()
  foot.x=bones['thigh_'+side].head_local.x+sign*(.002 if measured else .008)
  foot.y+=travel
  foot.z+=lift+max(0,.135*math.sin(pitch),-.045*math.sin(pitch))
  return foot,pitch
 for side,sign,shift in [('l',1,0),('r',-1,.5)]:
  foot,_=foot_path(side,sign,shift)
  hip=pelvis+Vector((offset.x,offset.y,0))+pelvis_delta@(bones['thigh_'+side].head_local-pelvis)
  l1=(bones['calf_'+side].head_local-bones['thigh_'+side].head_local).length
  l2=(bones['foot_'+side].head_local-bones['calf_'+side].head_local).length
  horizontal=(Vector((foot.x-hip.x,foot.y-hip.y,0))).length
  reachable=math.sqrt(max(.001,(l1+l2-.001)**2-horizontal**2))
  offset.z=min(offset.z,foot.z+reachable-hip.z)
 for side,sign,shift in [('l',1,0),('r',-1,.5)]:
  foot,pitch=foot_path(side,sign,shift)
  hip=pelvis+offset+pelvis_delta@(bones['thigh_'+side].head_local-pelvis)
  l1=(bones['calf_'+side].head_local-bones['thigh_'+side].head_local).length
  l2=(bones['foot_'+side].head_local-bones['calf_'+side].head_local).length
  delta=foot-hip;distance=min(delta.length,l1+l2-.0005);axis=delta.normalized()
  foot=hip+axis*distance
  along=(l1*l1-l2*l2+distance*distance)/(2*distance)
  height=math.sqrt(max(0,l1*l1-along*along))
  pole=Vector((0,-1,0));pole=(pole-axis*pole.dot(axis)).normalized()
  knee=hip+axis*along+pole*height
  goals['thigh_'+side]=orient('thigh_'+side,knee-hip)
  goals['calf_'+side]=orient('calf_'+side,foot-knee)
  rotation=Quaternion(Vector((1,0,0)),pitch)
  goals['foot_'+side]=rotation@rest['foot_'+side]
  goals['ball_'+side]=rotation@rest['ball_'+side]
  swing=((.32 if measured else .38) if jog else (.19 if measured else .26))*math.cos(phase+shift*2*math.pi) if moving else .008*math.sin(still_phase+shift*2*math.pi)
  upper_dir=Vector((sign*(.065 if measured else .095),swing,-1)).normalized()
  flex=math.radians((78 if measured else 84) if jog else (15 if measured else 11))
  flex+=.025*math.sin(phase+shift*2*math.pi) if moving else .006*math.sin(still_phase)
  lower_dir=Quaternion(Vector((1,0,0)),-flex)@upper_dir
  goals['upperarm_'+side]=orient('upperarm_'+side,upper_dir)
  goals['lowerarm_'+side]=orient('lowerarm_'+side,lower_dir)
  goals['hand_'+side]=orient('hand_'+side,lower_dir)
 return goals,offset,contacts
