"""Reject the invented floor reach: reference actor remains upright and handles raised material."""
from pathlib import Path
import json
r=Path(__file__).resolve().parents[1]/'assets/dressing-guides';d=json.loads((r/'Fold.json').read_text())
assert min(d.get('posture_roots',[0]))>-.025,'Do not squat down to pick the floor hem'
for frame,grips in enumerate(d['grips']):
 for g in grips:assert g['contact'][2]>.60,('Reference pickup is not a floor-level grip',frame,g['contact'])
print('DRESSING_UPRIGHT_PICKUP_PASS')
