"""A smooth conservative periodic fitting surface, shared by every cloth layer.

Dilation followed by the matching positive convolution never goes inside the
sampled input surface. It removes old cache wrinkles without averaging the
cloth through the body or introducing a separate covering mesh.
"""
import math
from mathutils import Vector

def smooth_body_chart(base,cols,rows,center,bins=192):
 span=math.tau+1.5;source=[]
 for row in range(rows):
  ring=[]
  for j in range(bins):
   u=(j/bins*math.tau)/span;column=u*(cols-1);a=int(column);b=min(a+1,cols-1);p=base[row*cols+a].lerp(base[row*cols+b],column-a);ring.append(math.hypot(p.x-center.x,p.y-center.y)-.006*u)
  source.append(ring)
 expanded=[[max(source[max(0,min(rows-1,r+dr))][(c+dc)%bins]for dr in range(-2,3)for dc in range(-2,3))for c in range(bins)]for r in range(rows)]
 weights=[1,4,6,4,1];horizontal=[[sum(expanded[r][(c+k-2)%bins]*weights[k]for k in range(5))/16 for c in range(bins)]for r in range(rows)];filtered=[[sum(horizontal[max(0,min(rows-1,r+k-2))][c]*weights[k]for k in range(5))/16 for c in range(bins)]for r in range(rows)]
 assert min(filtered[r][c]-source[r][c]for r in range(rows)for c in range(bins))>-.000001
 out=[]
 for r in range(rows):
  for c in range(cols):
   u=c/(cols-1);angle=-1.5+span*u;index=(u*span/math.tau*bins)%bins;j=int(index);f=index-j;radius=filtered[r][j]*(1-f)+filtered[r][(j+1)%bins]*f+.006*u;out.append(Vector((center.x+radius*math.sin(angle),center.y-radius*math.cos(angle),base[r*cols+c].z)))
 return out
