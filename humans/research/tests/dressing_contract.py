import json,array,math
from pathlib import Path
R=Path(__file__).resolve().parents[1];p=R/'assets/dressing-clips.json'
assert p.exists(),'No mundu wearing/folding animation data has been built'
clips=json.loads(p.read_text());assert {c['label']for c in clips}=={'Wear','Fold','Unfold'}
for clip in clips:
 cache=json.loads((R/'assets/dressing'/f"{clip['label']}.json").read_text());assert cache['inner_columns']==0 and cache['construction']=='single-rectangular-wrap','Dressing needs a continuous unsewn sheet'
 assert cache['frames']==len(clip['frames']) and clip['fps']==cache['fps']==30
 assert cache['grips'] and cache['phases'] and not clip.get('loop',False)
 raw=array.array('f');raw.frombytes((R/'assets'/cache['file']).read_bytes());assert len(raw)==cache['cols']*cache['rows']*cache['frames']*3
 assert all(math.isfinite(v)and abs(v)<3 for v in raw)
 assert cache['kara_column']==cache['cols']-1,'Kara must follow the overlapping free edge'
print('DRESSING_CONTRACT_PASS')
