"""A trouser visibility mask must never remove legs beneath an open wrap."""
import unittest,json,struct
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class LegCoverage(unittest.TestCase):
 def test_continuous_calf_and_thigh_geometry(self):
  for stem in ['configurable-human','configurable-female']:
   data=(ROOT/'assets'/f'{stem}.glb').read_bytes();length=struct.unpack_from('<I',data,12)[0];doc=json.loads(data[20:20+length]);offset=28+length
   node=next(n for n in doc['nodes'] if n.get('name')=='HumanBody');body=doc['meshes'][node['mesh']];heights=[]
   for prim in body['primitives']:
    a=doc['accessors'][prim['attributes']['POSITION']];v=doc['bufferViews'][a['bufferView']];start=offset+v.get('byteOffset',0)+a.get('byteOffset',0)
    heights.extend(struct.unpack_from('<fff',data,start+i*v.get('byteStride',12))[1]for i in range(a['count']))
   for low in [.2,.3,.4,.5,.6]:
    self.assertGreater(sum(low<=y<low+.1 for y in heights),20,(stem,low,'missing leg band'))
 def test_fitted_cloth_solver_mesh_is_available(self):
  for stem in ['configurable-human','configurable-female']:
   data=json.loads((ROOT/'assets'/f'{stem}-cloth.json').read_text())
   self.assertEqual(len(data['points']),data['rows']*data['cols'])
   self.assertEqual(len(data['morphs']),14)
if __name__=='__main__':unittest.main()
