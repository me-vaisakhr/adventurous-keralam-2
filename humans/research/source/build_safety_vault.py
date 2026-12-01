"""Slow one-hand/opposite-foot safety vault; explicit support and release.
Reference: London Parkour, Hand First / Foot Trajectory step-vault tutorials.
This is authored choreography, not a captured performance.
"""
import bpy,sys,json,copy,math
from pathlib import Path
from mathutils import Vector,Quaternion,Matrix
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose,frame_axes
from motion_ik import solve_limb,capture
from contact_activities import interpolate,smooth
rig,body,shirt,clips,h,scene,cam=prepare_actor();standing=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,standing);bpy.context.view_layer.update()
root=rig.pose.bones['pelvis'].head.copy();az=rig.pose.bones['foot_l'].head.z
footq={s:rig.pose.bones['foot_'+s].matrix.to_quaternion()for s in ['l','r']};handq={s:rig.pose.bones['hand_'+s].matrix.to_quaternion()for s in ['l','r']};forearm0={s:(rig.pose.bones['hand_'+s].head-rig.pose.bones['lowerarm_'+s].head).normalized()for s in ['l','r']}
# Calibrate the palm frame from anatomical finger directions, not wrist axes.
hand=rig.pose.bones['hand_l'];direction=rig.pose.bones['middle_01_l'].head-hand.head;width=rig.pose.bones['index_01_l'].head-rig.pose.bones['pinky_01_l'].head;up=-direction.cross(width);alignment=frame_axes(direction,up).inverted()@hand.matrix.to_quaternion();palm_offset=hand.matrix.to_quaternion().inverted()@(direction*.6)
flat=frame_axes(Vector((.25,-1,0)),Vector((0,0,1)))@alignment
palm_ids={v.index for v in body.data.vertices if any(g.group==body.vertex_groups['hand_l'].index and g.weight>.7 for g in v.groups)}
hand_ids={v.index for v in body.data.vertices if any(body.vertex_groups[g.group].name.endswith('_l')and body.vertex_groups[g.group].name.startswith(('hand_','thumb_','index_','middle_','ring_','pinky_'))and g.weight>.35 for g in v.groups)}
# pelvis, left ankle, right ankle, trunk bend. Hand support is LEFT, foot support RIGHT.
raw=[(0,(0,.80,root.z),(.12,.70,az),(-.12,.91,az),0),(.14,(0,.76,root.z-.035),(.12,.55,az),(-.12,.91,az),22),(.22,(-.02,.72,.85),(.12,.50,az),(-.25,.42,.86),55),(.29,(-.04,.72,.85),(.12,.50,az),(-.25,.10,az+.75),55),(.32,(-.06,.72,.85),(.12,.50,az),(-.25,.10,az+.75),55),(.37,(-.08,.69,.90),(.12,.48,.50),(-.25,.10,az+.75),60),(.42,(-.12,.50,1.10),(.12,.25,.86),(-.25,.10,az+.75),75),(.48,(-.18,.28,1.25),(.11,-.12,.88),(-.25,.10,az+.75),65),(.53,(-.18,.05,1.16),(.10,-.50,.86),(-.25,.10,az+.75),60),(.59,(-.10,-.22,.94),(.10,-.65,.37),(-.25,.10,az+.75),40),(.64,(.02,-.40,.855),(.10,-.65,az),(-.25,.10,az+.75),25),(.665,(.02,-.44,.855),(.10,-.65,az),(-.25,.10,.89),20),(.73,(.02,-.54,root.z-.035),(.10,-.65,az),(-.14,-.25,.84),15),(.82,(.02,-.64,root.z-.03),(.10,-.65,az),(-.12,-.73,.43),8),(.90,(.02,-.75,root.z-.02),(.10,-.65,az),(-.10,-.90,az),4),(1,(.02,-.94,root.z),(.14,-.94,az),(-.10,-.90,az),0)]
keys=[(t,dict(root=Vector(r),lf=Vector(l),rf=Vector(f),lean=float(lean)))for t,r,l,f,lean in raw];frames=[];diagnostics=[];history={'__rate':math.radians(4)}
for i in range(361):
 t=i/360;targets=interpolate(keys,t);pose=copy.deepcopy(standing)
 if .90<t<1:targets['lf'].z+=.045*math.sin(math.pi*(t-.90)/.10)
 apply_pose(rig,pose);pelvis=rig.pose.bones['pelvis'];m=pelvis.matrix.copy();m.translation=targets['root'];pelvis.matrix=m;bpy.context.view_layer.update();capture(pose,[pelvis]);spine=rig.pose.bones['spine_01'];spine.matrix=Matrix.LocRotScale(spine.head.copy(),Quaternion((1,0,0),math.radians(targets['lean']))@spine.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[spine])
 for name,factor in [('neck_01',.3),('head',.2)]:
  bone=rig.pose.bones[name];bone.matrix=Matrix.LocRotScale(bone.head.copy(),Quaternion((1,0,0),-math.radians(targets['lean']*factor))@bone.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[bone])
 for side,sign in [('l',1),('r',-1)]:
  target=targets[side+'f'];pole=Vector(((rig.pose.bones['thigh_'+side].head.x+target.x)*.5+sign*.04,target.y-.30,max(target.z+.28,targets['root'].z-.18)))
  raised=smooth((target.z-.30)/.40);swing=Vector(((rig.pose.bones['thigh_'+side].head.x+target.x)*.5+sign*.04,target.y-.45,targets['root'].z+.06));pole=pole.lerp(swing,raised)
  capture(pose,solve_limb(rig,'thigh_'+side,'calf_'+side,'foot_'+side,target,pole,footq[side],history=history))
 # A quiet free arm returns to a relaxed position, rather than reaching through
 # the table or remaining locked in the source clip's akimbo final pose.
 for side,sign in [('l',1),('r',-1)]:
  contact=smooth((t-.10)/.13)*(1-smooth((t-.46)/.08))if side=='l'else 0
  q=handq[side].slerp(flat,smooth((t-.025)/.10)*(1-smooth((t-.49)/.12)))if side=='l'else handq[side]
  relaxed=rig.pose.bones['upperarm_'+side].head+Vector((sign*.045,-.035,-.47));target=relaxed
  if side=='l':
   raised=Vector((.32,.42,1.05));at_table=Vector((.28,.15,.775))-q@palm_offset
   if t<.10:target=relaxed.lerp(raised,smooth(t/.10))
   elif t<.23:target=raised.lerp(at_table,smooth((t-.10)/.13))
   elif t<.40:target=at_table
   elif t<.56:target=at_table.lerp(relaxed+Vector((0,0,.15)),smooth((t-.40)/.16))
   else:target=relaxed+Vector((0,0,.15*(1-smooth((t-.58)/.12))))
  else:
   # Hold the gathered front edge gently at the front waist during passage.
   grip=smooth((t-.025)/.09)*(1-smooth((t-.65)/.12));target=relaxed.lerp(targets['root']+Vector((-.29,-.65,.16)),grip)
  shoulder=rig.pose.bones['upperarm_'+side].head.copy()
  if side=='r'or not .23<=t<=.40:
   reach=target-shoulder
   if reach.length>.445:target=shoulder+reach.normalized()*.445
  pole=shoulder+Vector((sign*.30,.08,-.17))
  capture(pose,solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,target,pole,q,history=history,transport_twist=True))
  current_direction=(rig.pose.bones['hand_'+side].head-rig.pose.bones['lowerarm_'+side].head).normalized();natural=forearm0[side].rotation_difference(current_direction)@handq[side];q=natural.slerp(flat,smooth((t-.025)/.10)*(1-smooth((t-.49)/.12)))if side=='l'else natural;hand_bone=rig.pose.bones['hand_'+side];hand_bone.matrix=Matrix.LocRotScale(hand_bone.head.copy(),q,Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[hand_bone])
  if side=='l'and contact>.1:
   for name in pose:
    if name.endswith('_l')and name.startswith(('index_','middle_','ring_','pinky_','thumb_')):rig.pose.bones[name].rotation_quaternion=Quaternion(standing[name]['q']).slerp(Quaternion((1,0,0,0)),contact);capture(pose,[rig.pose.bones[name]])
   bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());inside=[ev.data.vertices[k].co.z for k in palm_ids if abs(ev.data.vertices[k].co.x)<.55 and abs(ev.data.vertices[k].co.y)<.225]
   if inside:
    # Complete contact includes fingertips. Preserve wrist rotation through lift.
    delta=max(0,.754-min(inside));target.z+=delta;capture(pose,solve_limb(rig,'upperarm_l','lowerarm_l','hand_l',target,pole,q,history=history,transport_twist=True))
   for finger in ['thumb','index','middle','ring','pinky']:
    group_ids={g.index for g in body.vertex_groups if g.name.startswith(finger+'_')and g.name.endswith('_l')};ids=[v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in group_ids)>.35]
    for attempt in range(28):
     bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());heights=[ev.data.vertices[k].co.z for k in ids if abs(ev.data.vertices[k].co.x)<.55 and abs(ev.data.vertices[k].co.y)<.225]
     if not heights or min(heights)>.7545:break
     for segment in ['01','02','03']:
      bone=rig.pose.bones.get(finger+'_'+segment+'_l')
      if bone is None:continue
      axis=(bone.tail-bone.head).normalized().cross(Vector((0,0,1)))
      if axis.length<.001:continue
      bone.matrix=Matrix.LocRotScale(bone.head.copy(),Quaternion(axis.normalized(),math.radians(1))@bone.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[bone])
   actual=rig.pose.bones['hand_l'].head;diagnostics.append((i,(actual-target).length))
   if i==91:print('REACH_DIAGNOSTIC',list(target),list(rig.pose.bones['upperarm_l'].head),(target-rig.pose.bones['upperarm_l'].head).length,flush=True)
 frames.append(pose)
 if i%60==0:print('SAFETY_VAULT_POSE',i,flush=True)
clip={'label':'Vault','frames':frames,'duration':6.,'fps':60,'loop':False,'source_frames':[],'source_parents':{},'provenance':'Authored slow safety vault, left palm and opposite right foot; London Parkour hand-first technique','review_phase':.46,'prop':{'kind':'table','position':[0,.75,0],'width':1.1,'depth':.45,'height':.75},'contacts':{'left_palm':[.28,.15,.775],'support_interval':[.23,.40],'right_foot_support':[.29,.64],'strategy':'near-edge-step-vault'}}
(R/'assets/contact-vault-motion.json').write_text(json.dumps(clip,separators=(',',':')));print('SAFETY_VAULT_READY','worst_wrist_targets',sorted(diagnostics,key=lambda x:x[1],reverse=True)[:5],flush=True)
