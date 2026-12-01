"""Reference gesture must contain supported asymmetric hands and soft elbows."""
import json
from pathlib import Path
r=Path(__file__).resolve().parents[1]
p=r/'assets/standing-gestures.json'
assert p.exists(),'Relaxed and arms-crossed reference poses have not been built'
d=json.loads(p.read_text())
for label in ['Relaxed','ArmsCrossed']:
 assert label in d
 assert all(name in d[label]['pose']for name in ['upperarm_l','upperarm_r','lowerarm_l','lowerarm_r','hand_l','hand_r'])
 assert d[label]['max_target_error_m']<.01,'Unreachable hand targets'
assert d['ArmsCrossed']['hand_separation_m']>.12,'Crossed wrists collapsed into each other'
print('GESTURE_REFERENCE_PASS')
