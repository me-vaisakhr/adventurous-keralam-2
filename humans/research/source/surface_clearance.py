"""Clear genuine surface penetration, preserving nonconvex gaps and layer openings."""
from mathutils import Vector

def inside_surface(point,tree):
 votes=0
 for direction in [Vector((1,.137,0)).normalized(),Vector((-.371,1,0)).normalized(),Vector((.719,.695,0)).normalized()]:
  origin=point+direction*.00001;crossings=0
  for _ in range(48):
   hit,_,_,_=tree.ray_cast(origin,direction,4)
   if hit is None:break
   crossings+=1;origin=hit+direction*.00002
  votes+=crossings%2
 return votes>=2

def clear_surfaces(point,trees,margin,passes=3):
 result=point.copy()
 for _ in range(passes):
  moved=False
  for tree in trees:
   hit,normal,_,distance=tree.find_nearest(result)
   if hit is None:continue
   offset=result-hit;gap=offset.dot(normal)
   if gap<0:
    # A negative triangle normal near an edge/opening is not proof of being inside.
    inside=inside_surface(result,tree)
    if inside:
     direction=hit-result
     if direction.length<1e-8:direction=normal.copy()
     direction.normalize();result=hit+direction*margin;moved=True
    elif distance<margin:
     if offset.length<1e-8:offset=normal.copy()
     offset.normalize();result=hit+offset*margin;moved=True
   elif distance<margin-1e-6:
    if offset.length<1e-8:offset=normal.copy()
    offset.normalize();result=hit+offset*margin;moved=True
  if not moved:break
 return result
