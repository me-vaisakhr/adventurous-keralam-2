"""Task-space choreography: solve limbs after interpolating contact targets."""
import bpy,copy,math
from mathutils import Vector,Quaternion,Matrix
from recorded_motion import apply_pose,frame_axes
from motion_ik import solve_limb,capture

def smooth(t):t=max(0,min(1,t));return t*t*t*(10+t*(-15+6*t))
def interpolate(keys,t):
 # Monotone cubic Hermite trajectories keep momentum through free-motion
 # waypoints and preserve zero velocity on repeated contact targets.
 k=next((i for i in range(len(keys)-1)if keys[i][0]<=t<=keys[i+1][0]),len(keys)-2);ta,pa=keys[k];tb,pb=keys[k+1];u=(t-ta)/(tb-ta);out={}
 def component(name,index,axis):
  value=keys[index][1][name];return float(value if isinstance(value,(float,int))else value[axis])
 def slope(name,index,axis):
  if index==0 or index==len(keys)-1:return 0.
  left=(component(name,index,axis)-component(name,index-1,axis))/(keys[index][0]-keys[index-1][0]);right=(component(name,index+1,axis)-component(name,index,axis))/(keys[index+1][0]-keys[index][0])
  return 2*left*right/(left+right)if left*right>0 else 0.
 for name in pa:
  scalar=isinstance(pa[name],(float,int));values=[]
  for axis in range(1 if scalar else 3):
   x=component(name,k,axis);y=component(name,k+1,axis);m=slope(name,k,axis)*(tb-ta);n=slope(name,k+1,axis)*(tb-ta);values.append((2*u**3-3*u*u+1)*x+(u**3-2*u*u+u)*m+(-2*u**3+3*u*u)*y+(u**3-u*u)*n)
  out[name]=values[0]if scalar else Vector(values)
 return out

def authored_activities(rig,body,standing,only=None):
 apply_pose(rig,standing);bpy.context.view_layer.update();root=rig.pose.bones['pelvis'].head.copy();footq={s:rig.pose.bones['foot_'+s].matrix.to_quaternion()for s in ['l','r']};handq={s:rig.pose.bones['hand_'+s].matrix.to_quaternion()for s in ['l','r']};az=rig.pose.bones['foot_l'].head.z
 palm={}
 for side in ['l','r']:
  hand=rig.pose.bones['hand_'+side];direction=rig.pose.bones['middle_01_'+side].head-hand.head;width=rig.pose.bones['index_01_'+side].head-rig.pose.bones['pinky_01_'+side].head;normal=direction.cross(width)
  if normal.z<0:normal=-normal
  align=frame_axes(direction,normal).inverted()@hand.matrix.to_quaternion();palm[side]=frame_axes(Vector((0,-1,0)),Vector((0,0,1)))@align
 def spec(r,lft,rft,lk,rk,lh,rh,lean=0,turn=0,roll=0):return dict(root=r,lf=lft,rf=rft,lk=lk,rk=rk,lh=lh,rh=rh,lean=float(lean),turn=float(turn),roll=float(roll))
 feet=[rig.pose.bones['foot_'+s].head.copy()for s in ['l','r']];knees=[rig.pose.bones['calf_'+s].head.copy()for s in ['l','r']];hands=[rig.pose.bones['hand_'+s].head.copy()for s in ['l','r']]
 neutral=spec(root,feet[0],feet[1],knees[0],knees[1],hands[0],hands[1])
 settled=spec((0,.06,.10),(-.12,-.24,.085),(.12,-.48,.095),(.43,-.16,.12),(-.43,-.16,.16),(.29,-.27,.245),(-.28,-.29,.315),3,-120,-20)
 floor=[(0,neutral),(.16,spec((0,.08,.56),(.13,-.04,az),(-.13,-.04,az),(.26,-.38,.30),(-.26,-.38,.30),(.24,-.30,.52),(-.24,-.30,.52),25)),(.34,spec((0,.13,.22),(.15,-.34,az),(-.12,.06,.12),(.32,-.40,.20),(-.28,-.04,.04),(.28,-.29,.036),(-.18,-.32,.40),70)),(.5,spec((0,.12,.17),(.20,-.35,.13),(.10,-.40,.12),(.40,-.20,.12),(-.4,-.18,.12),(.32,-.26,.28),(-.27,-.25,.29),22,-40,-25)),(.68,settled),(1,settled)]
 ta=az+.75;planted=Vector((.33,-.07,.775))
 vault=[(0,spec((0,.85,root.z),(.13,.70,az),(-.13,.98,az),(.15,.4,.5),(-.15,.7,.5),(.25,.78,1.0),(-.25,.90,1.0),5)),(.12,spec((0,.70,root.z-.04),(.18,.45,az),(-.13,.98,az),(.22,.35,.50),(-.14,.72,.5),(.30,.12,.95),(-.25,.70,1.0),15)),(.22,spec((0,.43,.78),(.18,.45,az),(-.14,.68,az),(.25,.24,.42),(-.16,.43,.42),planted,(-.25,.05,1.1),55)),(.31,spec((.08,.30,.99),(.15,.05,ta+.06),(-.14,.65,az+.30),(.35,.20,.86),(-.45,.18,.62),planted,(-.25,-.32,1.10),65)),(.35,spec((.10,.25,1.06),(.10,-.22,ta+.06),(-.18,.42,ta+.15),(.30,-.12,.88),(-.45,.12,.58),planted,(-.25,-.42,1.05),70)),(.40,spec((.10,.12,1.02),(.08,-.49,.54),(-.20,-.08,ta),(.22,-.40,.82),(-.45,-.12,.55),planted,(-.25,-.52,1.00),65)),(.58,spec((.10,-.42,.82),(.12,-.75,az),(-.20,-.08,ta),(.16,-.68,.45),(-.24,-.20,.95),(.36,-.70,1.0),(-.15,-.72,.95),45)),(.78,spec((.10,-.78,.78),(.12,-.75,az),(-.13,-.72,az+.10),(.15,-.96,.42),(-.13,-.90,.55),(.36,-.90,.9),(-.15,-.90,.95),24)),(1,spec((.10,-1,root.z),(.23,-1,az),(-.03,-1,az),(.23,-1.35,.5),(-.03,-1.35,.5),(.36,-1,1.0),(-.16,-1,1.0)))]
 activities=[];states=[]
 for obj in bpy.data.objects:
  if obj.type=='MESH':
   for m in obj.modifiers:states.append((m,m.show_viewport));m.show_viewport=False
 try:
  for label,keys,duration,prop in [('Floor',floor,4.5,{'kind':'mat','position':[0,.001,.20],'thickness':.004}),('Vault',vault,4.8,{'kind':'table','position':[0,.75,0],'width':1.1,'depth':.45,'height':.75})]:
   if only and label!=only:continue
   frames=[];limb_history={'__rate':math.radians(3),'__parallel':True}if label=='Vault'else {}
   for i in range(round(duration*60)+1):
    t=i/(duration*60);targets=interpolate(keys,t)
    if label=='Floor':
     if .16<t<.34:targets['lf'].z+=.06*math.sin(math.pi*(t-.16)/.18)
     if .34<t<.5:targets['rf'].z+=.12*math.sin(math.pi*(t-.34)/.16)
     if .34<=t<=.37:targets['lh']=Vector((.28,-.29,.036))
     elif .37<t<.5:targets['lh']=Vector((.28,-.29,.036)).lerp(targets['lh'],smooth((t-.37)/.13))
     if .5<t<.68:targets['lf'].z+=.15*math.sin(math.pi*(t-.5)/.18)
    else:
     if .4<t<=.44:targets['lean']=65.
     elif .44<t<.58:targets['lean']=65.-20.*smooth((t-.44)/.14)
     if 0<t<.12:targets['lf'].z+=.08*math.sin(math.pi*t/.12)
     if .12<t<.22:targets['rf'].z+=.08*math.sin(math.pi*(t-.12)/.10)
     if .58<t<.78:targets['rf'].z+=.28*math.sin(math.pi*(t-.58)/.20)
     if .78<t<1:targets['lf'].z+=.06*math.sin(math.pi*(t-.78)/.22)
     if .22<=t<=.44:targets['lh']=planted.copy()
     elif .44<t<.58:targets['lh']=planted.lerp(targets['lh'],smooth((t-.44)/.14))
    pose=copy.deepcopy(standing);apply_pose(rig,pose);bpy.context.view_layer.update();pelvis=rig.pose.bones['pelvis'];m=pelvis.matrix.copy();m.translation=targets['root'];pelvis.matrix=m;bpy.context.view_layer.update();capture(pose,[pelvis]);spine=rig.pose.bones['spine_01'];spine.matrix=Matrix.LocRotScale(spine.head.copy(),Quaternion((1,0,0),math.radians(targets['lean']))@spine.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[spine])
    if label=='Vault':
     for name,factor in [('neck_01',.35),('head',.20)]:
      bone=rig.pose.bones[name];bone.matrix=Matrix.LocRotScale(bone.head.copy(),Quaternion((1,0,0),-math.radians(targets['lean']*factor))@bone.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[bone])
    for side,sign,key in [('l',1,'l'),('r',-1,'r')]:
     foot_yaw=sign*targets['turn']+(40*smooth((t-.34)/.34)if label=='Floor'and side=='r'else 0)
     fq=Quaternion((0,0,1),math.radians(foot_yaw))@Quaternion((0,1,0),math.radians(sign*targets['roll']))@footq[side]
     capture(pose,solve_limb(rig,'thigh_'+side,'calf_'+side,'foot_'+side,targets[key+'f'],targets[key+'k'],fq,history=limb_history if label=='Vault'else None))
     contact=smooth((t-.12)/.15)if label=='Floor'else(smooth((t-.07)/.15)*(1-smooth((t-.44)/.20))if side=='l'else 0)
     if label=='Floor':
      rested=rig.pose.bones['calf_'+side].head+Vector((0,.015,.12));targets[key+'h']=targets[key+'h'].lerp(rested,smooth((t-.5)/.18))
     hq=handq[side].slerp(palm[side],contact)
     elbow=Vector((sign*.43,-.15,targets['root'].z+.28))if label=='Floor'else Vector((targets['root'].x+sign*.43,targets['root'].y-.12,targets['root'].z+.12))
     capture(pose,solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,targets[key+'h'],pole=elbow,end_rotation=hq,history=limb_history,transport_twist=True))
     for name in pose:
      if name.endswith('_'+side)and name.startswith(('index_','middle_','ring_','pinky_','thumb_')):pose[name]['q']=list(Quaternion(standing[name]['q']).slerp(Quaternion((1,0,0,0)),contact))
    frames.append(pose)
   activities.append({'label':label,'frames':frames,'duration':duration,'fps':60,'loop':False,'source_frames':[],'source_parents':{},'provenance':'Authored task-space support choreography','review_phase':.85 if label=='Floor'else .42,'prop':prop,'contacts':{'left_palm':[.33,-.07,.775],'support_interval':[.22,.44]}if label=='Vault'else{}})
 finally:
  for m,show in states:m.show_viewport=show
  bpy.context.view_layer.update()
 # Correct only small skinned contact residuals; choreography supplies the
 # trajectory, rather than using a ground lift to invent it after interpolation.
 foot_groups={s:{g.index for g in body.vertex_groups if g.name.endswith('_'+s)and g.name.startswith(('foot_','ball_','toe_'))}for s in ['l','r']}
 for clip in activities:
  for pose in clip['frames']:
   apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());lows={s:min(v.co.z for v in ev.data.vertices if sum(g.weight for g in v.groups if g.group in foot_groups[s])>.5)for s in ['l','r']}
   for s in ['l','r']:
    if lows[s]<.003:capture(pose,solve_limb(rig,'thigh_'+s,'calf_'+s,'foot_'+s,rig.pose.bones['foot_'+s].head+Vector((0,0,.003-lows[s]))))
   bpy.context.view_layer.update();low=min(v.co.z for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices)
   if low<.003:
    pelvis=rig.pose.bones['pelvis'];m=pelvis.matrix.copy();m.translation.z+=.003-low;pelvis.matrix=m;bpy.context.view_layer.update();capture(pose,[pelvis])
 return activities
