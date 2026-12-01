import json,array,math,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];motions={c['label']:c for c in json.loads((ROOT/'assets/recorded-clips.json').read_text())}
for label in ['Walk','Jog','Standing','Chair','Floor','Jump','Vault']:
 for mode in ['long','folded']:
  path=ROOT/'assets/wardrobe'/f'{label}-{mode}.json';assert path.exists(),('Missing independent garment choice',label,mode);c=json.loads(path.read_text());assert c['folded']==(mode=='folded')
  if c.get('anatomical_support'):
   expected=hashlib.sha256((ROOT/'source/retain_wrap_support.py').read_bytes()+(ROOT/'source/support_geometry.py').read_bytes()).hexdigest();assert c.get('support_engine_sha256')==expected,(label,mode,'Stale support algorithm cache')
   expected_prop=hashlib.sha256(json.dumps(motions[label].get('prop',{}),sort_keys=True,separators=(',',':')).encode()).hexdigest();assert c.get('support_prop_digest')==expected_prop,(label,mode,'Stale support prop geometry')
  if c.get('motion_digest'):assert c['motion_digest']==hashlib.sha256(json.dumps(motions[label]['frames'],separators=(',',':')).encode()).hexdigest(),(label,mode,'Stale motion cache')
  assert c['frames']==len(motions[label]['frames']),(label,mode,'Clock mismatch')
  data=array.array('f');data.frombytes((ROOT/'assets'/c['file']).read_bytes());stride=c['cols']*c['rows']*3;assert len(data)==stride*c['frames'];assert all(math.isfinite(v)and abs(v)<4 for v in data)
  maximum=0
  for f in range(1,c['frames']):
   for i in range(0,stride,3):maximum=max(maximum,sum((data[f*stride+i+k]-data[(f-1)*stride+i+k])**2 for k in range(3))**.5)
  print('WARDROBE_PROFILE',label,mode,'max_frame_step',round(maximum,4),flush=True);assert maximum<.12,(label,mode,'Cloth discontinuity')
print('WARDROBE_MATRIX_PASS',flush=True)
