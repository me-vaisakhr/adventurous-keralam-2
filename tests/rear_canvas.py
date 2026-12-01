"""The rear roll-up must leave canvas on both corners and above the opening."""
import unittest
from proportions import nodes,byname,parents,vertices,triangles

def family(root):
 for i,n in enumerate(nodes):
  at=i
  while at in parents and nodes[at]['name']!=root:at=parents[at]
  if nodes[at]['name']==root and 'mesh' in n:yield n['name']

def covers(names,x,y):
 for name in names:
  for a,b,c in triangles(name):
   if min(a[2],b[2],c[2])<1.70:continue
   def cross(p,q):return (q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0])
   ds=[cross(a,b),cross(b,c),cross(c,a)]
   area=abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))
   if area>1e-9 and (min(ds)>=-1e-8 or max(ds)<=1e-8):return True
 return False

class RearCanvas(unittest.TestCase):
 def test_fixed_canvas_covers_rear_corners_when_flap_is_rolled(self):
  fixed=list(family('roof_front_header'))
  for x in [-.66,.66]:
   for height in [1.20,1.45,1.70]:
    self.assertTrue(covers(fixed,x,height),(x,height,'rear corner exposed'))
 def test_header_remains_covered_above_flap(self):
  self.assertTrue(covers(list(family('roof_front_header')),0,1.78))
 def test_only_central_flap_rolls(self):
  for name in family('curtain_rear'):
   self.assertLessEqual(max(abs(p[0])for p in vertices(name)),.57,name)
  for name in family('curtain_roll_rear'):
   self.assertLessEqual(max(abs(p[0])for p in vertices(name)),.58,name)
if __name__=='__main__':unittest.main()
