"""A front cloth point must not acquire an inward lateral direction.
Observed failure: x=.1 cloth, +/- .146 knee rails; a saturated side assignment
placed its support center outside the cloth point and turned the front inward.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'source'))
from support_geometry import rail_weight
for cloth_x,anatomy_halfwidth in [(.059,.146),(.1,.146),(.1,.18),(-.059,.146),(-.1,.18),(.25,.18),(-.25,.18)]:
 weight=rail_weight(cloth_x);center=anatomy_halfwidth*(2*weight-1);outward=cloth_x-center
 assert outward*cloth_x>0,('Front wrap points inward across the body',cloth_x,center)
assert rail_weight(0)==.5
print('SUPPORT_PARAMETERIZATION_PASS')
