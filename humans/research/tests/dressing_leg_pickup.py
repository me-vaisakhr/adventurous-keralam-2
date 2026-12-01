from pathlib import Path
import json,math,array
R=Path(__file__).resolve().parents[1]/'assets';d=json.loads((R/'dressing-guides/Fold.json').read_text())
assert any(d.get('foot_pins',[])),'The foot must carry the cloth before the hand catches it'
assert max(d.get('leg_lifts',[0]))>.8,'No visible leg lift'
first_foot=next(i for i,x in enumerate(d['foot_pins'])if x);first_hand=next(i for i,x in enumerate(d['grips'])if x)
assert first_foot<first_hand,'Hand must take over the foot-raised edge'
assert all(not pins for pins in d['foot_pins'][65:]),'Do not keep cloth attached to the foot after the handoff'
print('DRESSING_LEG_PICKUP_PASS')
