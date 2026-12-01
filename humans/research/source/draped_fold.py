"""Authored front drape over a verified moving modesty wrap.

References require local front slack and gathering, not a raised waist ring.
This generates a loose U-shaped pouch and a tighter front-gathered alternative.
The inner wrap is retained as a numerical support; this is not a flat-pattern
cloth simulation or a measured dressing animation.
"""
import math,bisect
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def smooth(t):
 t=max(0,min(1,t));return t*t*(3-2*t)

def sample_ring(inner,cols,row,angle):
 ring=[]
 for col in range(65):
  p=inner[row*cols+col];ring.append((math.atan2(p.x,-p.y)%math.tau,math.hypot(p.x,p.y),p.z))
 ring.sort();angles=[p[0]for p in ring];angle%=math.tau;k=bisect.bisect_right(angles,angle);a=ring[(k-1)%65];b=ring[k%65]
 aa=a[0];bb=b[0]
 if bb<=aa:bb+=math.tau
 if angle<aa:angle+=math.tau
 t=(angle-aa)/(bb-aa)
 return a[1]*(1-t)+b[1]*t,a[2]*(1-t)+b[2]*t

def make_front_drape(inner,cols,rows,center,yaw,waist,body_tree,shirt_tree,style):
 result=[p.copy()for p in inner];panel=cols-65
 support_faces=[]
 for r in range(rows-1):
  for c in range(65):
   a=r*cols+c;b=r*cols+(c+1)%65;support_faces.append((a,b,b+cols,a+cols))
 support=BVHTree.FromPolygons(inner,support_faces)
 local=[Vector((p.x-center.x,p.y-center.y,p.z))for p in inner]
 level=[sum(local[row*cols+c].z for c in range(65))/65 for row in range(rows//2+1)]
 for row in range(rows):
  t=row/(rows-1);returned=max(0,2*t-1)
  for col in range(65,cols):
   u=(col-65)/(panel-1)
   # The free bordered edge is at the front centre (u=0), the other
   # corner is at the hip. Its upper contour visibly sags between anchors.
   span=1.43*(1-(.48 if style=='gathered'else .06)*smooth(returned))
   angle=yaw+.025+span*u
   original_row=min(row,rows-1-row)
   radius,z0=sample_ring(local,cols,original_row,angle)
   if t<=.5:z=z0
   else:
    sag=.140 if style=='pouch'else .070
    top=waist+.018*(1-u)-.008*u-sag*math.sin(math.pi*u)
    z=z0*(1-returned)+top*returned
    # Doubled cloth has a small free lip, not a thick band.
    if returned>.92:z-=.004*smooth((returned-.92)/.08)
   nearest=min(range(len(level)),key=lambda r:abs(level[r]-z))
   radius,_=sample_ring(local,cols,nearest,angle)
   direction=Vector((math.sin(angle),-math.cos(angle),0));origin=Vector((center.x,center.y,z))
   slack=(.028 if style=='pouch'else .014)*math.sin(math.pi*u)*smooth(returned)
   fan=(.004+.009*(1-u))*math.sin(8*math.pi*u-1.8*returned)*(.3+.7*math.sin(math.pi*t))
   radius+=.009+slack+fan
   # Nearest-row interpolation misses folds protruding between height rows.
   # Fit the actual visible support surface at this height, keeping the
   # overlapping front sheet and its kara outside that same moving surface.
   support_hit,_,_,support_travel=support.ray_cast(origin+direction*.7,-direction,1.4)
   if support_hit is not None:radius=max(radius,.7-support_travel+.006+slack)
   hit,_,_,travel=body_tree.ray_cast(origin+direction*.6,-direction,1.2)
   if hit is not None:radius=max(radius,.6-travel+.007)
   # Keep the whole lifted sheet outside the torso as it approaches the
   # shirt. The U edge is allowed to hang below the shirt's hem naturally.
   if t>.5:
    probe=Vector((center.x,center.y,max(z,waist-.085)))
    hit,_,_,travel=shirt_tree.ray_cast(probe+direction*.45,-direction,.9)
    if hit is not None and .45-travel>.04:radius=max(radius,.45-travel+.011)
   else:
    # The original fastening remains under the shirt; only the returned
    # front sheet is in front of it.
    if row<6:
     hit,_,_,travel=body_tree.ray_cast(origin+direction*.6,-direction,1.2)
     if hit is not None:radius=.6-travel+.003
   result[row*cols+col]=origin+direction*radius
 return result

def neutral_inner(cols,rows,height,center,body_tree):
 waist=height*.574;hem=height*.315;result=[]
 for row in range(rows):
  t=row/(rows-1);depth=2*t if t<=.5 else 2*(1-t)
  for col in range(cols):
   angle=math.tau*(col%65)/65;direction=Vector((math.sin(angle),-math.cos(angle),0))
   z=waist-(waist-hem)*depth-.014*max(0,2*t-1)+.018*math.sin(angle+.35)*depth+.015*math.sin(3*angle-.4)*depth
   origin=Vector((center.x,center.y,z));radius=math.hypot(.215*(1-.08*depth)*math.sin(angle),.175*(1-.06*depth)*math.cos(angle))
   radius+=.009*math.sin(9*angle+4*depth)*math.sin(math.pi*depth)
   hit,_,_,travel=body_tree.ray_cast(origin+direction*.6,-direction,1.2)
   if hit is not None:
    body_radius=.6-travel+.003
    radius=body_radius if depth<.16 else max(radius,body_radius)
   result.append(origin+direction*radius)
 return result,waist
