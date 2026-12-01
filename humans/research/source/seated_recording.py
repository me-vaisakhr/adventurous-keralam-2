"""Static cross-legged pose from IZTECH CLS capture, with actor-size retargeting.
Capture: Mihcin et al., Aperta 252313, CC BY 4.0. Hand-on-cloth contacts are
fitted separately; they are not claimed as recorded finger motion.
"""
import bpy,math,copy,hashlib,json
from pathlib import Path
from mathutils import Vector,Matrix
from bvh_recording import load_bvh
from recorded_motion import apply_pose,frame_axes
from motion_ik import solve_limb,capture
ROOT=Path(__file__).resolve().parents[1]
FILE='S0055_M_A27_B25_CLS_S.bvh';FRAME=646

def recorded_seated_pose(rig,body,clips):
 path=ROOT.parents[3]/'work/humans/research/cls-reference'/FILE;joints,frames,dt=load_bvh(path);sample=frames[FRAME];neutral=max(frames,key=lambda f:f['Hips'].translation.y)
 standing=next(c for c in clips if c['label']=='Standing')['frames'][0];pose=copy.deepcopy(standing);apply_pose(rig,pose);bpy.context.view_layer.update()
 def aligned(source):
  right=source['LeftThigh'].translation-source['RightThigh'].translation;right.y=0;right.normalize();heading=Vector((1,0,0)).rotation_difference(right).inverted().to_matrix();return Matrix(((1,0,0),(0,0,-1),(0,1,0)))@heading
 turn=aligned(sample);neutral_turn=aligned(neutral)
 head_reference=rig.pose.bones['head'].matrix.to_quaternion();ref={}
 for side,prefix in [('l','Left'),('r','Right')]:
  foot=rig.pose.bones['foot_'+side];ball=rig.pose.bones['ball_'+side];direction=ball.head-foot.head;ref[side]=(frame_axes(direction,Vector((0,0,1))).inverted()@foot.matrix.to_quaternion(),neutral[prefix+'Foot'].to_quaternion().inverted()@Vector((0,1,0)))
 source_length=sum(next(j for j in joints if j['name']==n)['offset'].length for n in ['LeftShin','LeftFoot']);our_length=sum(rig.data.bones[n].length for n in ['thigh_l','calf_l']);scale=our_length/source_length
 pelvis=rig.pose.bones['pelvis'];m=pelvis.matrix.copy();q=turn.to_quaternion()@(sample['Hips'].to_quaternion()@neutral['Hips'].to_quaternion().inverted())@neutral_turn.to_quaternion().inverted();m=Matrix.LocRotScale(Vector((0,.06,sample['Hips'].translation.y*scale)),q@m.to_quaternion(),Vector((1,1,1)));pelvis.matrix=m;bpy.context.view_layer.update();capture(pose,[pelvis])
 for side,prefix in [('l','Left'),('r','Right')]:
  hip=rig.pose.bones['thigh_'+side].head.copy();upper=(turn@(sample[prefix+'Shin'].translation-sample[prefix+'Thigh'].translation)).normalized();lower=(turn@(sample[prefix+'Foot'].translation-sample[prefix+'Shin'].translation)).normalized();knee=hip+upper*rig.data.bones['thigh_'+side].length;ankle=knee+lower*rig.data.bones['calf_'+side].length
  toe=turn@(sample[prefix+'Toe'].translation-sample[prefix+'Foot'].translation);up=turn@(sample[prefix+'Foot'].to_quaternion()@ref[side][1]);foot_rotation=frame_axes(toe,up)@ref[side][0]
  capture(pose,solve_limb(rig,'thigh_'+side,'calf_'+side,'foot_'+side,ankle,knee,foot_rotation,history={}))
 # Pelvic tilt and spinal compensation are separate in the capture. Keeping
 # standing spine rotations under the captured pelvis would lean the whole
 # actor backwards, so restore the measured trunk direction explicitly.
 desired_up=(turn@(sample['Neck'].translation-sample['Hips'].translation)).normalized();spine=rig.pose.bones['spine_01'];current_up=(rig.pose.bones['neck_01'].head-spine.head).normalized();spine.matrix=Matrix.LocRotScale(spine.head.copy(),current_up.rotation_difference(desired_up)@spine.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[spine])
 head=rig.pose.bones['head'];head_q=turn.to_quaternion()@sample['Head'].to_quaternion()@neutral['Head'].to_quaternion().inverted()@neutral_turn.to_quaternion().inverted()@head_reference;head.matrix=Matrix.LocRotScale(head.head.copy(),head_q,Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[head])
 # Keep the upper body relaxed/upright. The capture defines the lower-body
 # pose; the separate palm fit will establish natural supported arms.
 for side,sign in [('l',1),('r',-1)]:
  knee=rig.pose.bones['calf_'+side].head.copy();target=knee+Vector((0,.04,.16));pole=Vector((sign*.43,-.12,.48));capture(pose,solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,target,pole= pole,transport_twist=True))
 bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());low=min(v.co.z for v in ev.data.vertices);m=pelvis.matrix.copy();m.translation.z+=.007-low;pelvis.matrix=m;bpy.context.view_layer.update();capture(pose,[pelvis]);apply_pose(rig,pose);bpy.context.view_layer.update()
 provenance={'dataset':'Database Covering the Previously Excluded Daily Life Activities','doi':'10.48623/aperta.252313','license':'CC-BY-4.0','file':FILE,'frame':FRAME,'frame_time':dt,'source_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'adaptation':'Actor-length retargeting; ground alignment; hands fitted separately'}
 # Keep the unmodified retarget for reproducible contact-fit diagnostics.
 raw_digest=hashlib.sha256(json.dumps(pose,sort_keys=True,separators=(',',':')).encode()).hexdigest()
 raw_path=ROOT/'assets/seated-raw-capture.json'
 raw_text=json.dumps({'pose':pose,'provenance':provenance},indent=2)
 if not raw_path.exists()or raw_path.read_text()!=raw_text:raw_path.write_text(raw_text)
 adjustment_path=ROOT/'assets/seated-contact-adjustment.json'
 if adjustment_path.exists():
  adjustment=json.loads(adjustment_path.read_text())
  assert adjustment['raw_pose_digest']==raw_digest,'Contact adjustment belongs to a different source pose'
  pose.update(adjustment['bones']);apply_pose(rig,pose);bpy.context.view_layer.update()
  provenance['contact_cleanup']={k:adjustment[k]for k in ['pole_offsets','ankle_offsets','foot_orientations_preserved','skin_intersections','source_sha256']}
 contact_text=json.dumps({'pose':pose,'provenance':provenance},indent=2);contact_path=ROOT/'assets/seated-contact-base.json'
 if not contact_path.exists()or contact_path.read_text()!=contact_text:contact_path.write_text(contact_text)
 support_path=ROOT/'assets/seated-floor-support.json'
 if support_path.exists():
  support=json.loads(support_path.read_text());input_digest=hashlib.sha256(json.dumps(pose,sort_keys=True,separators=(',',':')).encode()).hexdigest()
  assert support['input_pose_digest']==input_digest,'Floor support belongs to a different contact pose'
  pose.update(support['bones']);apply_pose(rig,pose);bpy.context.view_layer.update()
  provenance['floor_support']={'source_sha256':support['source_sha256'],'skin_intersections':support['skin_intersections'],'constraint':'Gluteal contact patch and nonpenetrating fixed ankle targets'}
 return pose,provenance
