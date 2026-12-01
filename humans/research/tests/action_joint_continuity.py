import json,math
from pathlib import Path
root=Path(__file__).resolve().parents[1]
for clip in json.loads((root/'source/activity-clips.json').read_text()):
 worst=(0,'',0)
 for i in range(1,len(clip['frames'])):
  for name,p in clip['frames'][i].items():
   a=clip['frames'][i-1][name]['q'];b=p['q'];dot=abs(sum(x*y for x,y in zip(a,b)))/(sum(x*x for x in a)*sum(y*y for y in b))**.5;angle=math.degrees(2*math.acos(min(1,dot)))
   if angle>worst[0]:worst=(angle,name,i)
 print('ACTION_JOINT_STEP',clip['label'],worst,flush=True);assert worst[0]<25,(clip['label'],'Joint flip')
print('ACTION_JOINT_CONTINUITY_PASS',flush=True)
