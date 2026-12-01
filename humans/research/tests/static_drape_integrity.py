"""Bounded static shape, exact body clock and reproducible authored source."""
import array,json,hashlib,math
from pathlib import Path
r=Path(__file__).resolve().parents[1];c=json.loads((r/'assets/projected-pilots/Floor-long.json').read_text());a=array.array('f');a.frombytes((r/'assets'/c['file']).read_bytes());stride=c['rows']*c['cols']*3;assert len(a)==stride*c['frames'];assert all(math.isfinite(v)for v in a)
p=a[:stride];assert all(a[f*stride:(f+1)*stride]==p for f in range(c['frames'])),'Static cache drifts'
width=max(p[::3])-min(p[::3]);depth=max(p[2::3])-min(p[2::3]);height=max(p[1::3]);print('STATIC_SHAPE_BOUNDS',width,depth,height,flush=True);assert width<.85 and depth<.85 and height<.28 and min(p[1::3])>=.009
assert c['max_shape_offset_m']<.035,'Cloth correction inflates the authored shape';assert c['static_drape']and abs(c['static_pose_phase']-.85)<.001
expected=hashlib.sha256((r/'source/project_tailored_wrap.py').read_bytes()+(r/'source/seated_pattern.py').read_bytes()).hexdigest();assert c['drape_source_sha256']==expected,'Stale static garment cache'
clip=next(x for x in json.loads((r/'assets/recorded-clips.json').read_text())if x['label']=='Floor');assert c['frames']==len(clip['frames']);assert c['motion_digest']==hashlib.sha256(json.dumps(clip['frames'],separators=(',',':')).encode()).hexdigest()
print('STATIC_DRAPE_INTEGRITY_PASS',flush=True)
