"""Reject mismatched static assets, floating palms and garment penetration."""
import json,hashlib,array,math
from pathlib import Path
R=Path(__file__).resolve().parents[1]
for mode in ['long','folded']:
 p=json.loads((R/'assets/seated-capture'/f'Floor-{mode}.json').read_text())
 reference=json.loads((R/'assets'/p['static_pose_file']).read_text())
 assert p['actor_asset']==f'seated-capture-{mode}.glb'
 assert p['capture']['license']=='CC-BY-4.0'
 assert reference['capture']['contact_cleanup']['skin_intersections']==0
 assert hashlib.sha256((R/'assets'/p['file']).read_bytes()).hexdigest()==p['cloth_binary_sha256']
 assert p['hand_pressure_actual_m']<=.00601
 assert p['max_shape_offset_m']<.10,'Cloth candidate exceeds the deformation guard'
 for side,contact in reference['palms'].items():
  print('CAPTURED_CONTACT',mode,side,contact,flush=True)
  assert -.0005<=contact['palm_min_gap_m']<=.005,'Palm not supported by cloth'
  assert contact['hand_min_gap_m']>=-.001,'Hand penetrates cloth'
  assert contact['elbow'][2]<contact['shoulder'][2]-.08,'Elbow unnaturally raised'
 data=array.array('f');data.frombytes((R/'assets'/p['file']).read_bytes());assert all(math.isfinite(x)for x in data)
 stride=p['rows']*p['cols']*3;frame=data[:stride]
 assert len(data)==stride*p['frames']
 assert all(data[f*stride:(f+1)*stride]==frame for f in range(p['frames'])),'Static cloth cache drifts'
 assert max(frame[1::3])<.55 and min(frame[1::3])>=.009
 assert max(frame[0::3])-min(frame[0::3])<.9,'Abnormally wide drape'
 print('CAPTURED_CONTACT_PASS',mode)
