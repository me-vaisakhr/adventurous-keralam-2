import unittest,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class Tailoring(unittest.TestCase):
 def test_walk_and_jog_are_individually_authored(self):
  male=json.loads((ROOT/'assets/configurable-human-motion.json').read_text())
  female=json.loads((ROOT/'assets/configurable-female-motion.json').read_text())
  self.assertEqual(male['clips']['Walk']['profile'],'relaxed')
  self.assertEqual(female['clips']['Walk']['profile'],'measured')
  for name in ['Idle','Walk','Jog']:
   a=male['clips'][name]['frames'];b=female['clips'][name]['frames']
   difference=max(abs(x-y)for fa,fb in zip(a,b)for qa,qb in zip(fa,fb)for x,y in zip(qa,qb))
   self.assertGreater(difference,.005,name)
 def test_body_variants_include_joint_fits(self):
  for stem in ['configurable-human','configurable-female']:
   fit=json.loads((ROOT/'assets'/f'{stem}-joint-fits.json').read_text())
   self.assertEqual(len(fit['morphs']),14)
   self.assertGreater(len(fit['basis']),45)
   self.assertNotEqual(fit['morphs']['ShouldersPlus'],fit['morphs']['ShouldersMinus'])
if __name__=='__main__':unittest.main()
