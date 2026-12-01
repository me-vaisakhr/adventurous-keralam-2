"""A lifted hem must remain a single doubled sheet, not four accumulated gathers."""
import ast,math
from pathlib import Path
p=Path(__file__).resolve().parents[1]/'source/dressing_geometry.py';tree=ast.parse(p.read_text());scope={"math":math}
exec(compile(ast.Module(body=[x for x in tree.body if isinstance(x,ast.FunctionDef)and x.name in ['smooth','mix','fold_state']],type_ignores=[]),str(p),'exec'),scope)
for i in range(244):
 s=scope['fold_state'](i/30,.955,.80)
 assert s['rows'][0]==1. and .20<=s['rows'][1]<=1.,('One side-cloth pickup followed by a hem transfer',i,s['rows'])
 assert s['gather']==0,'Do not accumulate quarter-sheet gathers'
 assert 0<=s['lift']<=1
assert scope['fold_state'](0,.955,.80)['lift']==0
assert scope['fold_state'](8.1,.955,.80)['lift']==1
print('DRESSING_SINGLE_RETURN_PASS')
