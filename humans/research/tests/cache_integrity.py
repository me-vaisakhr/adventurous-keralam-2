import json,struct,math
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'assets'
for clip in json.loads((root/'cloth-clips.json').read_text()):
 raw=(root/clip['file']).read_bytes();vertices=clip['cols']*clip['rows'];frames=clip['frames']
 assert len(raw)==vertices*frames*12,(clip['label'],'dimensions')
 values=struct.unpack('<'+'f'*(len(raw)//4),raw)
 assert all(math.isfinite(x)and abs(x)<5 for x in values),(clip['label'],'unstable coordinates')
 stride=vertices*3;max_step=0
 for frame in range(1,frames):
  before=values[(frame-1)*stride:frame*stride];after=values[frame*stride:(frame+1)*stride]
  max_step=max(max_step,max(sum((after[i+k]-before[i+k])**2 for k in range(3))**.5 for i in range(0,stride,3)))
 seam=(sum((values[i]-values[(frames-1)*stride+i])**2 for i in range(stride))/vertices)**.5
 print(clip['label'],'vertices',vertices,'frames',frames,'max_vertex_step_m',round(max_step,4),'loop_seam_rms_m',round(seam,4))
 assert max_step<.12,(clip['label'],'unstable frame jump')
 if clip.get('loop',True):assert seam<.025,(clip['label'],'unacceptable looping seam')
print('CACHE_INTEGRITY_PASS: render review still required')
