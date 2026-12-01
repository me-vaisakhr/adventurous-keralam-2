import bpy,sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from recorded_motion import prepare_clip,create_action
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'source/study-actor.blend'))
rig=bpy.data.objects['StudyRig'];body=bpy.data.objects['StudyBody'];clips=[]
for label,trial in [('Walk','31'),('Jog','35')]:
 clip=prepare_clip(rig,body,label,'16',trial);create_action(rig,clip);clips.append(clip)
(ROOT/'source/base-clips.json').write_text(json.dumps(clips,separators=(',',':')))
if not (ROOT/'assets/recorded-clips.json').exists():(ROOT/'assets/recorded-clips.json').write_text(json.dumps(clips,separators=(',',':')))
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'source/study-motion.blend'))
print('RECORDED_MOTION_PREPARED',[(c['label'],c['duration'],len(c['frames']))for c in clips],flush=True)
