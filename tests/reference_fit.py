import unittest
from proportions import vertices,origin,triangles

def bounds(name):
 p=list(vertices(name));return [(min(v[k]for v in p),max(v[k]for v in p))for k in range(3)]
class ReferenceFit(unittest.TestCase):
 def test_glass_is_shallower_than_previous_opening(self):
  b=bounds('windscreen_pane');height=b[1][1]-b[1][0];width=b[0][1]-b[0][0]
  self.assertGreater(height,.40);self.assertLess(height,.44)
  self.assertGreater(width/height,3.0);self.assertLess(width/height,3.2)
 def test_outer_frame_height_matches_reference_class(self):
  b=bounds('windscreen_frame');self.assertGreater(b[1][1]-b[1][0],.56);self.assertLess(b[1][1]-b[1][0],.585)
 def test_screen_seated_at_wide_rear_cowl_datum(self):self.assertAlmostEqual(origin('windscreen')[2],-(.16+(2.3114-2.032)/2),places=3)
 def test_firewall_contained_by_cowl(self):self.assertLess(max(abs(v[0])for v in vertices('firewall')),.60)
 def test_front_corner_buffers(self):
  for side in ['left','right']:
   b=bounds('bonnet_screen_rest_'+side);self.assertGreater(-(b[2][0]+b[2][1])/2,1.50)
   self.assertGreater((abs(b[0][0])+abs(b[0][1]))/2,.46);self.assertLess((abs(b[0][0])+abs(b[0][1]))/2,.50)
 def test_indicators_lowered_and_supported(self):
  for side in ['left','right']:
   b=bounds('fender_signal_housing_'+side);self.assertLess(b[1][1],.910)
   m=bounds('front_signal_mount_'+side);self.assertLess(abs(b[2][1]-m[2][0]),.003)
 def test_rectangular_mirror_proportion(self):
  for side in ['left','right']:
   b=bounds('mirror_housing_'+side);self.assertGreater((b[1][1]-b[1][0])/(b[0][1]-b[0][0]),1.40)
   self.assertLess(abs(origin('side_mirror_'+side)[0]),.86)
 def test_radiator_returns_close_wing_junction(self):
  for side in ['left','right']:
   b=bounds('radiator_wing_bridge_'+side);self.assertGreater(b[2][1]-b[2][0],.095);self.assertGreater(b[1][1]-b[1][0],.24)
 def test_cowl_meets_rear_bonnet(self):
  c=bounds('fitted_cowl');hood=bounds('bonnet_steel_skin');self.assertLess(abs(c[2][0]-hood[2][1]),.006)
 def test_windscreen_frame_is_outward_closed_volume(self):
  volume=0
  for a,b,c in triangles('windscreen_frame'):
   cross=[b[1]*c[2]-b[2]*c[1],b[2]*c[0]-b[0]*c[2],b[0]*c[1]-b[1]*c[0]]
   volume+=sum(a[i]*cross[i]for i in range(3))/6
  self.assertGreater(volume,.005)
 def test_steering_rim_stays_inside_windscreen_plane(self):
  from proportions import nodes
  points=[]
  for node in nodes:
   if node['name'].startswith('steering_wheel__')and 'mesh' in node:points.extend(vertices(node['name']))
  self.assertTrue(points)
  for p in points:
   if p[1]>1.282:self.assertLess(-p[2],.2997-.16*(p[1]-1.28)-.025)
 def test_cowl_flaps_have_independent_hinge_parents(self):
  from proportions import nodes,byname,parents
  for side in ['left','right']:
   node=nodes[byname['cowl_vent_'+side]]
   self.assertAlmostEqual(abs(node['extras']['open_angle']),.95,places=3)
  flaps=[i for i,n in enumerate(nodes)if n['name'].startswith('cowl_wing_vent')]
  self.assertEqual(len(flaps),2)
  for i in flaps:self.assertIn(nodes[parents[i]]['name'],['cowl_vent_left','cowl_vent_right'])
if __name__=='__main__':unittest.main()
