"""Both returned front leaves must stay outside the original waist wraps.

There must be room for the untucked shirt between the original fastening and
its raised return, without inflating the whole garment.
"""
import math,sys
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from dressing_geometry import COLS,ROWS,sheet,sample
base=[]
for r in range(ROWS):
 for c in range(COLS):
  u=c/(COLS-1);a=-1.5+(math.tau+1.5)*u;radius=.215+.006*u;base.append(Vector((.012+radius*math.sin(a),-.012-radius*math.cos(a),.955-.8*r/(ROWS-1))))
points,_=sheet('Fold',5.2,base,.955,.8,Vector((.012,-.012,0)))
u=1.5/(math.tau+1.5);z=.85;original=sample(points,1,(.955-z)/.8);pivot=1-(.925-.155)/.8/2;returned=sample(points,u,2*pivot-(.955-z)/.8)
r=lambda p:math.hypot(p.x-.012,p.y+.012)
assert r(returned)>r(original)+.006,('Returned material must clear the original front overlap and shirt',r(returned),r(original))
assert max(r(p)for p in points)<.27,'Do not make space by ballooning the garment'
print('DRESSING_LAYER_ORDER_PASS')
