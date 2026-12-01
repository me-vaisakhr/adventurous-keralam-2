"""Smooth only the folding arms; carry actual cloth contact points with each hand.

Body, feet, finger articulation and other actions stay unchanged. A bounded
local sheet correction preserves the exact held contact after filtering.
"""
import bpy,sys,json,array,copy,math
from pathlib import Path
from mathutils import Vector,Quaternion
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,_,_,_,_,_,_=prepare_actor();path=R/'assets/dressing/Fold-motion.json';clip=json.loads(path.read_text());old=copy.deepcopy(clip['frames']);names=[k for k in old[0]if k.startswith(('upperarm_','lowerarm_','hand_'))]
for repeat in range(4):
 source=copy.deepcopy(clip['frames'])
 for f in range(1,len(source)-1):
  for name in names:
   average=Quaternion(source[f-1][name]['q']).slerp(Quaternion(source[f+1][name]['q']),.5);clip['frames'][f][name]['q']=list(Quaternion(source[f][name]['q']).slerp(average,.5))
sequence=json.loads((R/'assets/dressing-clips.json').read_text());entry=next(c for c in sequence if c['label']=='Wear')['frames'][-1]
for f in range(9):
 weight=f/8;weight=weight*weight*(3-2*weight)
 for name in names:clip['frames'][f][name]['q']=list(Quaternion(entry[name]['q']).slerp(Quaternion(clip['frames'][f][name]['q']),weight))
profile_path=R/'assets/dressing/Fold.json';d=json.loads(profile_path.read_text());p=R/'assets'/d['file'];raw=array.array('f');raw.frombytes(p.read_bytes());cols=d['cols'];rows=d['rows'];stride=cols*rows*3;maximum=0
for f,grips in enumerate(d['grips']):
 apply_pose(rig,old[f]);bpy.context.view_layer.update();inverse={s:rig.pose.bones['hand_'+s].matrix.inverted()for s in ['l','r']};apply_pose(rig,clip['frames'][f]);bpy.context.view_layer.update();transforms={s:rig.pose.bones['hand_'+s].matrix@inverse[s]for s in ['l','r']}
 for grip in grips:
  before=Vector(grip['contact']);after=transforms[grip['hand']]@before;delta=after-before;maximum=max(maximum,delta.length);assert delta.length<.025,('Handoff filter would displace cloth too much',f,delta.length);grip['contact']=list(after);row=grip['row'];col=grip['col']
  for r in range(max(0,row-3),min(rows,row+4)):
   for c in range(max(0,col-3),min(cols,col+4)):
    w=math.exp(-((r-row)/1.5)**2-((c-col)/1.5)**2);i=f*stride+(r*cols+c)*3;raw[i]+=delta.x*w;raw[i+1]+=delta.z*w;raw[i+2]-=delta.y*w
peak=0
for a,b in zip(clip['frames'],clip['frames'][1:]):
 for name in names:
  angle=Quaternion(a[name]['q']).rotation_difference(Quaternion(b[name]['q'])).angle;peak=max(peak,min(angle,2*math.pi-angle))
assert peak<math.radians(13),('Handoff is still too sharp',math.degrees(peak))
d['handoff_filter']={'passes':4,'entry_blend_frames':8,'unfold_entry_blend_frames':6,'maximum_contact_adjustment_m':maximum,'maximum_arm_angle_per_frame_degrees':math.degrees(peak)};p.write_bytes(raw.tobytes());path.write_text(json.dumps(clip,separators=(',',':')));profile_path.write_text(json.dumps(d,separators=(',',':')));manifest=json.loads((R/'assets/dressing-clips.json').read_text());unfold_path=R/'assets/dressing/Unfold-motion.json';unfold=json.loads(unfold_path.read_text())
for f in range(7):
 weight=f/6;weight=weight*weight*(3-2*weight)
 for name in names:unfold['frames'][f][name]['q']=list(Quaternion(clip['frames'][-1][name]['q']).slerp(Quaternion(unfold['frames'][f][name]['q']),weight))
unfold_path.write_text(json.dumps(unfold,separators=(',',':')));manifest=[clip if c['label']=='Fold'else unfold if c['label']=='Unfold'else c for c in manifest];(R/'assets/dressing-clips.json').write_text(json.dumps(manifest,separators=(',',':')));print('DRESSING_HANDOFF_SMOOTH',d['handoff_filter'],flush=True)
