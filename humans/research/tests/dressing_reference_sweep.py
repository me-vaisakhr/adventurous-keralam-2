"""A supported broad front sweep must precede local insertion, not a tiny sway."""
import math,sys
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from dressing_geometry import COLS,ROWS,sheet,sample
base=[]
for r in range(ROWS):
 for c in range(COLS):
  u=c/(COLS-1);angle=-1.5+(math.tau+1.5)*u;radius=.215+.006*u;base.append(Vector((.012+radius*math.sin(angle),-.012-radius*math.cos(angle),.955-.8*r/(ROWS-1))))
from dressing_geometry import state
tuck=state('Fold',6.10,.955,.8)
assert tuck['cols'][0]==1 and tuck['cols'][1]<.95,'Reference handoff: left takes the bordered tip while right keeps supporting the broad section'
positions=[]
for t in [3.81,4.55,5.6]:
 points,s=sheet('Fold',t,base,.955,.8,Vector((.012,-.012,0)));positions.append(sample(points,s['cols'][1],1));assert s['held'][0]and s['held'][1],'Both material contacts must support the broad front sweep'
assert positions[1].x-positions[0].x>.20,('The broad section must cross the front before the corner is tucked',positions)
assert positions[0].x<-.07 and positions[1].x>.10,'Sweep must travel from the right front toward the supported left section'
points,_=sheet('Fold',5.6,base,.955,.8,Vector((.012,-.012,0)));assert abs(sample(points,1,1).x-.012)<.04,'Bring the bordered corner back toward the front fastening before insertion'
print('DRESSING_REFERENCE_SWEEP_PASS')
