import unittest
from proportions import origin,vertices
class ExhaustFit(unittest.TestCase):
 def test_side_outlet_is_ahead_of_rear_tyre(self):
  tip=origin('exhaust_tip');axle=origin('rear_axle')
  self.assertGreater(axle[2]-tip[2],.45)
  self.assertGreater(tip[0],.73)
 def test_outlet_is_a_small_utility_pipe(self):
  p=list(vertices('side_exhaust_outlet'));diameter=max(v[1]for v in p)-min(v[1]for v in p)
  self.assertGreater(diameter,.032);self.assertLess(diameter,.041)
if __name__=='__main__':unittest.main()
