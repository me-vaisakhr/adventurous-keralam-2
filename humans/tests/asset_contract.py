import unittest,json,struct,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def glb(stem):
 b=(ROOT/('assets/'+stem+'.glb')).read_bytes();n=struct.unpack_from('<I',b,12)[0];return json.loads(b[20:20+n])
class HumanAsset(unittest.TestCase):
 def test_male_and_female_have_fitted_traditional_garments(self):
  for stem in ['configurable-human','configurable-female']:
   doc=glb(stem);report=json.loads((ROOT/('assets/'+stem+'-provenance.json')).read_text());expected=set(report['morphs'])
   self.assertEqual(len(expected),14);self.assertEqual(len(doc['meshes']),9)
   for mesh in doc['meshes']:self.assertEqual(set(mesh['extras']['targetNames']),expected)
   names={node.get('name','')for node in doc['nodes']}
   self.assertTrue({'HumanBody','EverydayClothes','Mundu','Neriyathu','Moustache','Eyes','HairLong'}<=names)
   self.assertGreaterEqual(len(doc['skins'][0]['joints']),50)
   self.assertGreaterEqual(min(report['adult_age_macro_range']),.5)
   self.assertTrue(all(a['license']=='CC0-1.0'for a in report['assets']))
 def test_waist_fit_does_not_include_outstretched_hands(self):
  for stem in ['configurable-human','configurable-female']:
   doc=glb(stem);node=next(n for n in doc['nodes']if n.get('name')=='Mundu')
   for primitive in doc['meshes'][node['mesh']]['primitives']:
    bounds=doc['accessors'][primitive['attributes']['POSITION']]
    self.assertLess(bounds['max'][0]-bounds['min'][0],.65)
 def test_cloth_has_weave_coordinates_and_clear_hem(self):
  for stem in ['configurable-human','configurable-female']:
   doc=glb(stem)
   for name in ['Mundu','Neriyathu']:
    node=next(n for n in doc['nodes']if n.get('name')==name)
    primitives=doc['meshes'][node['mesh']]['primitives']
    for primitive in primitives:self.assertIn('TEXCOORD_0',primitive['attributes'])
    if name=='Mundu':
     hem=min(doc['accessors'][p['attributes']['POSITION']]['min'][1]for p in primitives)
     self.assertGreater(hem,.025);self.assertLess(hem,.12)
 def test_retargeted_clips_have_valid_varying_quaternions(self):
  for stem in ['configurable-human','configurable-female']:
   motion=json.loads((ROOT/('assets/'+stem+'-motion.json')).read_text());self.assertEqual(motion['license'],'CC0-1.0')
   self.assertEqual(motion['clips']['Walk']['source_clip'],'AuthoredGarmentGait')
   self.assertEqual(motion['clips']['Walk']['garment_style'],'ankle_length_wrap')
   self.assertGreaterEqual(len(motion['bones']),45)
   self.assertTrue({'Idle','Walk','Jog','Talk','Interact'}<=set(motion['clips']))
   for clip in motion['clips'].values():
    self.assertGreater(clip['duration'],.5);self.assertGreater(len(clip['frames']),15)
    self.assertEqual(len(clip['frames'][0]),len(motion['bones']))
    self.assertNotEqual(clip['frames'][0],clip['frames'][len(clip['frames'])//2])
    for row in clip['frames']:
     for q in row:self.assertAlmostEqual(sum(v*v for v in q),1,places=4)
if __name__=='__main__':unittest.main()
