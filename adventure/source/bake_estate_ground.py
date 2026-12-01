"""Bake metre samples in the village coordinate frame for the north estate pilot."""
import json
import math
from pathlib import Path

root = Path(__file__).resolve().parents[2]
village = json.loads((root/'assets/test-world.json').read_text())
lane = [[17,267],[17,326],[17,338],[21,347],[28,354],[32,365],[32,378]]
def smooth(v):
    t=max(0,min(1,v))
    return t*t*(3-2*t)
def lane_x(z):
    for (x0,z0),(x1,z1) in zip(lane,lane[1:]):
        if z<=z1:
            return x0+(x1-x0)*max(0,(z-z0)/(z1-z0))
    return lane[-1][0]
heights=[]
materials=[]
for z in range(326,391):
    for x in range(-75,236):
        old=9+sum(h*max(0,1-((x-cx)**2+(z-cz)**2)/r**2)**2 for cx,cz,r,h in village['hills'])
        rise=smooth((z-326)/49)
        lateral=x-lane_x(z)
        road=9+4.6*rise
        shoulder=smooth((abs(lateral)-2.8)/6)
        natural=old+rise*(3+1.1*math.sin(x*.051)+1.1*math.cos(z*.063))
        y=road+shoulder*(natural-road)+(1-shoulder)*max(0,1-(abs(lateral)/3.4)**2)*.075*rise
        ditch=max(0,1-abs(lateral-4.7)/1.6)*smooth((z-326)/7)
        culvert=1-smooth((abs(z-357)-1.4)/2.1)
        y-=.56*ditch*(1-culvert)
        pad=1-smooth(max(abs(x-32)-8,abs(z-378)-6)/3)
        y+=pad*(13.6-y)
        # Existing village owns the z=326 vertices. Ease in new lateral grading.
        y=old+smooth((z-326)/8)*(y-old)
        heights.append(round(y,6))
        materials.append(2 if ditch*(1-culvert)>.45 and not pad else 1 if abs(lateral)<2.8 or pad>.65 else 0)
# Shape the wheel-scale shoulders continuously. Smooth across both grid axes,
# while retaining the exact surveyed join and the flat core of the depot pad.
kernel=[1,4,6,4,1]
stride=311
for _ in range(2):
    for axis in [0,1]:
        previous=heights[:]
        for j in range(1,65):
            for i in range(stride):
                adjacent=[(j*stride+min(310,max(0,i+k-2))) if axis==0 else
                          (min(64,max(0,j+k-2))*stride+i) for k in range(5)]
                heights[j*stride+i]=round(sum(w*previous[n] for w,n in zip(kernel,adjacent))/16,6)
chunk=dict(id='north-valley',origin=[-75,326],spacing=1,cells=[310,64],material='laterite',
    surfaceNames=['laterite','laterite','mud'],surfaceIds=materials,heights=heights,road=lane,
    exclusions={'laneHalfWidth':2.8,'ditchOffset':4.7,'culvertZ':357,'depotCenter':[32,378],'depotHalfSize':[8,6]})
data=dict(schemaVersion=1,interpolation='triangles (+x,+z diagonal), x-fastest rows',chunks=[chunk])
(root/'assets/terrain/chunks.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
