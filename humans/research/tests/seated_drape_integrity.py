"""Guard against the earlier inflation, waist detachment and discontinuities."""
import array,json,math,sys
from pathlib import Path
R=Path(__file__).resolve().parents[1];c=json.loads((R/('assets/hem-pilots/Floor-long.json'if '--hem-pilot'in sys.argv else 'assets/drape-pilots/Floor-long.json')).read_text());a=array.array('f');a.frombytes((R/'assets'/c['file']).read_bytes());n=c['cols']*c['rows'];stride=n*3
assert len(a)==stride*c['frames'] and all(math.isfinite(v)for v in a)
worst=(0,None)
for f in range(1,c['frames']):
 for i in range(0,stride,3):
  d=sum((a[f*stride+i+k]-a[(f-1)*stride+i+k])**2 for k in range(3))**.5
  if d>worst[0]:worst=(d,(f,i//3))
print('SEATED_DRAPE_MAX_FRAME_STEP',worst,flush=True);assert worst[0]<.085,'Visible cloth jump or snap'
# Holding the same seated pose must not continue crawling or inflating.
f=round(.75*(c['frames']-1));drift=max(abs(a[f*stride+i]-a[-stride+i])for i in range(stride));print('SEATED_DRAPE_HOLD_DRIFT',drift,flush=True);assert drift<.001
# The first standing frame must remain byte-identical.
base=json.loads((R/'assets/wardrobe/Floor-long.json').read_text());b=array.array('f');b.frombytes((R/'assets'/base['file']).read_bytes());assert a[:stride]==b[:stride]
# Seated cloth remains in a compact leg-sized envelope, not a broad inflated shell.
p=a[f*stride:(f+1)*stride];width=max(p[0::3])-min(p[0::3]);depth=max(p[2::3])-min(p[2::3]);print('SEATED_DRAPE_ENVELOPE',width,depth,flush=True);assert width<.90 and depth<.90
print('SEATED_DRAPE_INTEGRITY_PASS',flush=True)
