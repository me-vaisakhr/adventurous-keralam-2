import bpy,sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import prepare_clip,apply_pose
from recorded_action_finish import finish_recorded
from contact_activities import authored_activities
rig,body,shirt,clips,height,scene,cam=prepare_actor();standing=next(c for c in clips if c['label']=='Standing')['frames'][0];activities=[]
for label,trial,span in [('Chair','18',(60,390)),('Jump','06',(70,285))]:
 clip=prepare_clip(rig,body,label,'143',trial,span,True,False);clip['provenance']=f'CMU recorded 143_{trial}; retargeted';finish_recorded(rig,body,clip,standing)
 if label=='Chair':
  mid=min(range(len(clip['frames'])),key=lambda i:clip['frames'][i]['pelvis']['p'][2]);apply_pose(rig,clip['frames'][mid]);bpy.context.view_layer.update();pelvis=rig.pose.bones['pelvis'].head.copy();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());butt=[v.co.z for v in ev.data.vertices if abs(v.co.x-pelvis.x)<.16 and pelvis.y-.08<v.co.y<pelvis.y+.18 and pelvis.z-.24<v.co.z<pelvis.z];seat=min(butt)if butt else pelvis.z-.13
  clip['prop']={'kind':'chair','position':[pelvis.x,seat,-pelvis.y],'seat_height':seat,'width':.52,'depth':.48};clip['review_phase']=mid/(len(clip['frames'])-1)
 else:clip['review_phase']=.42
 activities.append(clip);print('RECORDED_ACTION_FIXED',label,len(clip['frames']),flush=True)
activities+=authored_activities(rig,body,standing);(ROOT/'source/activity-clips.json').write_text(json.dumps(activities,separators=(',',':')));print('ACTIVITIES_READY',[(c['label'],len(c['frames']))for c in activities],flush=True)
