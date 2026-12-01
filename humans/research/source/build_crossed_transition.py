"""Stagger hands through a clear approach instead of crossing through each other."""
import sys,json,copy,math
from pathlib import Path
from mathutils import Vector,Quaternion,Matrix
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from refine_crossed_hands import setup
from recorded_motion import apply_pose
from motion_ik import solve_limb,capture
import bpy
globals().update(setup())
# data, geometry helpers, and softly extended pose are prepared above.
start=data['Relaxed']['pose'];end=data['ArmsCrossed']['pose'];states={}
for key,p in [('start',start),('end',end)]:
 apply_pose(rig,p);bpy.context.view_layer.update();states[key]={s:(rig.pose.bones['hand_'+s].head.copy(),rig.pose.bones['hand_'+s].matrix.to_quaternion(),rig.pose.bones['lowerarm_'+s].head.copy())for s in ['l','r']}
def smooth(t):t=max(0,min(1,t));return t*t*(3-2*t)
def move_hand(p,side,target,pole):
 lower=rig.pose.bones['lowerarm_'+side];hand=rig.pose.bones['hand_'+side];relative=lower.matrix.to_quaternion().inverted()@hand.matrix.to_quaternion()
 capture(p,solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,target,pole,history={},transport_twist=True))
 hand.matrix=Matrix.LocRotScale(hand.head.copy(),lower.matrix.to_quaternion()@relative,Vector((1,1,1)));bpy.context.view_layer.update();capture(p,[hand])
frames=[]
for frame in range(81):
 t=frame/80;p=copy.deepcopy(start)
 for n in p:
  if n.startswith(('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_')):
   phase=smooth(t/.3) if n.startswith('thumb_') else smooth((t-.3)/.5) if n.startswith(('index_','middle_','ring_','pinky_')) else smooth(t)
   p[n]['q']=list(Quaternion(start[n]['q']).slerp(Quaternion(end[n]['q']),phase))
 apply_pose(rig,p);bpy.context.view_layer.update()
 for side,sign in [('l',1),('r',-1)]:
  a,qa,ea=states['start'][side];b,qb,eb=states['end'][side];approach=Vector((sign*.25,-.36,1.14 if side=='l'else 1.08));up=smooth(t/.30);cross=smooth((t-(.30 if side=='l'else .58))/(.38 if side=='l'else .42));target=a.lerp(approach,up).lerp(b,cross);q=qa.slerp(qb,smooth(t/.7));pole=ea.lerp(Vector((sign*.26,-.20,1.08)),up).lerp(eb,cross)
  if frame==80:continue
  move_hand(p,side,target,pole)
 if frame==80:p=copy.deepcopy(end)
 # A straight quaternion blend can sweep the thumb through the index finger.
 # Open its pad outside the finger arc while the hand is moving, then settle.
 if frame not in [0,80]:
  apply_pose(rig,p);bpy.context.view_layer.update()
  weight=smooth(t/.15)*smooth((1-t)/.15)
  for side in ['l','r']:
   original={j:Quaternion(p['thumb_'+j+'_'+side]['q'])for j in ['01','02','03']};hand=rig.pose.bones['hand_'+side];direction=rig.pose.bones['middle_01_'+side].head-hand.head;width=rig.pose.bones['index_01_'+side].head-rig.pose.bones['pinky_01_'+side].head;normal=direction.cross(width).normalized()*(-1 if side=='l'else 1);goal=rig.pose.bones['index_02_'+side].head+normal*.070
   for attempt in range(18):
    for joint in ['01','02','03']:
     bone=rig.pose.bones['thumb_'+joint+'_'+side];a=rig.pose.bones['thumb_03_'+side].tail-bone.head;b=goal-bone.head
     if min(a.length,b.length)<1e-6:continue
     dq=a.normalized().rotation_difference(b.normalized());dq=Quaternion(dq.axis,min(dq.angle,math.radians(5)));bone.matrix=Matrix.LocRotScale(bone.head.copy(),dq@bone.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(p,[bone])
   for joint in ['01','02','03']:
    name='thumb_'+joint+'_'+side;p[name]['q']=list(original[joint].slerp(Quaternion(p[name]['q']),weight))
   apply_pose(rig,p);bpy.context.view_layer.update()
 # Keep the surface clear while the hands pass the sleeves and each other.
 if frame not in [0,80]:
  for iteration in range(40):
   apply_pose(rig,p);bpy.context.view_layer.update();bad=[]
   for side in ['l','r']:
    hands=groupids(side,('hand_','index_','middle_','ring_','pinky_','thumb_'));other=groupids('r'if side=='l'else'l',('upperarm_','lowerarm_','hand_','index_','middle_','ring_','pinky_','thumb_'));ht,points=tree(body,hands);targets=[tree(body,other)[0],*[tree(s)[0]for s in shirts]]
    wrist=rig.pose.bones['hand_'+side].head;sample=[points[i]for i in hands if (points[i]-wrist).length>.035]
    if any(ht.overlap(o)for o in targets)or any(o.find_nearest(point)[3]<.002 for o in targets for point in sample):bad.append(side)
   if not bad:break
   for side in bad:
    hand=rig.pose.bones['hand_'+side];target=hand.head.copy()+Vector((0,-.004,0));pole=rig.pose.bones['lowerarm_'+side].head.copy();q=hand.matrix.to_quaternion();move_hand(p,side,target,pole)
  assert not bad,('Unresolved hand approach',frame,bad)
 frames.append(p)
 if frame%10==0:print('CROSS_PATH_FRAME',frame,flush=True)
(R/'assets/crossed-transition.json').write_text(json.dumps({'label':'GestureCrossTransition','frames':frames,'provenance':'Staggered hand approach, reference pose repair'},separators=(',',':')))
print('CROSSED_TRANSITION_READY',flush=True)
