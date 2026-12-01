import unittest,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class JogSupport(unittest.TestCase):
 def test_jog_has_flight_and_walk_keeps_support(self):
  for stem in ['configurable-human','configurable-female']:
   clips=json.loads((ROOT/'assets'/f'{stem}-motion.json').read_text())['clips']
   airborne=lambda clip:sum(not c['l'] and not c['r']for c in clip['contacts'])
   self.assertEqual(airborne(clips['Walk']),0)
   self.assertGreaterEqual(airborne(clips['Jog']),2,stem)
   self.assertLess(clips['Jog']['duration'],clips['Walk']['duration']*.7)
if __name__=='__main__':unittest.main()
