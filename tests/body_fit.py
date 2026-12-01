import unittest
from proportions import vertices,origin
class BodyFit(unittest.TestCase):
 def test_front_arch_clearance(self):
  z=origin('front_axle')[2]
  points=[p for name in ['formed_front_fender','formed_front_fender.001']for p in vertices(name)if abs(p[2]-z)<.05 and abs(p[0])>.75]
  self.assertGreater(min(p[1]for p in points)-.734,.105)
 def test_rear_arch_clearance(self):
  z=origin('rear_axle')[2]
  points=[p for p in vertices('shaped_rear_quarter_-1')if abs(p[2]-z)<.04 and p[1]<.95]
  self.assertGreater(min(p[1]for p in points)-.734,.10)
 def test_sill_has_body_depth(self):
  p=list(vertices('entry_sill_left'));self.assertGreater(max(v[1]for v in p)-min(v[1]for v in p),.13)
 def test_seat_to_wheel_relationship(self):
  top=max(p[1]for p in vertices('seat_cushion_driver'))
  self.assertGreater(top-.62,.28);self.assertLess(top-.62,.34)
  self.assertGreater(origin('steering_wheel')[1]-top,.26);self.assertLess(origin('steering_wheel')[1]-top,.36)
 def test_fixed_rear_corner_supports_lamps(self):
  for side in ['left','right']:
   corner=list(vertices('rear_corner_'+side));lamp=list(vertices('tail_lamp_'+side))
   self.assertGreater(max(p[1]for p in corner),max(p[1]for p in lamp))
   self.assertLess(min(p[1]for p in corner),min(p[1]for p in lamp))
 def test_central_floor_does_not_cross_rear_wheel_houses(self):
  self.assertLess(max(abs(p[0])for p in vertices('tub_floor')),.44)
 def test_tank_clears_floor_transfer_and_rear_axle(self):
  p=list(vertices('fuel_tank'));case=list(vertices('transfer_case'))
  self.assertLess(max(v[1]for v in p),.60)
  self.assertLess(max(v[2]for v in p),origin('rear_axle')[2]-.18)
  self.assertGreater(min(v[2]for v in p),max(v[2]for v in case)+.08)
 def test_pedals_are_distinct_and_upright(self):
  def extent(name):
   p=list(vertices(name));return [max(v[k]for v in p)-min(v[k]for v in p)for k in range(3)]
  clutch=extent('clutch_pedal_rubber');gas=extent('accelerator_rubber')
  self.assertGreater(clutch[1],.06)
  self.assertGreater(gas[1],.09)
  self.assertLess(gas[0],clutch[0]*.65)
 def test_bonnet_nose_matches_grille_width(self):
  p=list(vertices('bonnet_steel_skin'));front=min(v[2]for v in p)
  nose=[v for v in p if v[2]<front+.015]
  self.assertGreater(max(abs(v[0])for v in nose),.585)
 def test_grille_hides_bonnet_front_return(self):
  grille=list(vertices('pressed_grille'));lip=list(vertices('bonnet_front_return'))
  self.assertLess(min(v[2]for v in grille),min(v[2]for v in lip))
 def test_headlights_have_top_margin(self):
  plate=list(vertices('pressed_grille'));lamp=list(vertices('headlamp_lens_left'))
  self.assertGreater(max(v[1]for v in plate)-max(v[1]for v in lamp),.045)
 def test_inner_aprons_end_behind_grille(self):
  back=max(v[2]for v in vertices('pressed_grille'))
  for side in ['left','right']:
   self.assertGreater(min(v[2]for v in vertices('front_inner_apron_'+side)),back)
 def test_nose_shoulder_matches_grille_corner(self):
  p=list(vertices('bonnet_steel_skin'));front=min(v[2]for v in p)
  shoulder=[v for v in p if v[2]<front+.015 and 1.205<v[1]<1.22]
  self.assertGreater(max(abs(v[0])for v in shoulder),.58)
 def test_lower_grille_has_tapered_cheeks(self):
  p=[v for v in vertices('pressed_grille')if v[1]<.77]
  self.assertLess(max(abs(v[0])for v in p),.46)
 def test_buffers_are_near_outer_bonnet_shoulders(self):
  for side in ['left','right']:
   p=list(vertices('bonnet_screen_rest_'+side));xs=[abs(v[0])for v in p]
   self.assertGreater((max(xs)+min(xs))/2,.46)
   self.assertLess(max(xs),.53)
 def test_indicator_housings_mount_to_wing_faces(self):
  for side in ['left','right']:
   case=list(vertices('fender_signal_housing_'+side));mount=list(vertices('front_signal_mount_'+side))
   self.assertLess(max(v[1]for v in case),.925)
   self.assertGreater(min(v[1]for v in case),.825)
   self.assertLess(abs(max(v[2]for v in case)-min(v[2]for v in mount)),.003)
 def test_wheel_centres_match_axles_and_baseline_track(self):
  for end in ['front','rear']:
   for side in ['left','right']:
    wheel=origin(end+'_'+side+'_wheel');axle=origin(end+'_axle')
    self.assertAlmostEqual(wheel[2],axle[2],places=4)
    self.assertAlmostEqual(abs(wheel[0]),.65,places=4)
 def test_front_shock_mounts_are_inside_steering_sweep(self):
  for side in ['left','right']:
   self.assertLess(abs(origin('shock_top_front_'+side)[0]),.42)
   self.assertLess(abs(origin('shock_bottom_front_'+side)[0]),.46)
if __name__=='__main__':unittest.main()
