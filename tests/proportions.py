import json,struct,unittest
from pathlib import Path
P=Path(__file__).resolve().parents[1]/'assets/monsoon-jeep.glb'
b=P.read_bytes();n=struct.unpack_from('<I',b,12)[0];doc=json.loads(b[20:20+n]);binary=b[28+n:]
nodes=doc['nodes'];byname={v['name']:i for i,v in enumerate(nodes)};parents={c:i for i,v in enumerate(nodes)for c in v.get('children',[])}
def world(p,index):
 while True:
  v=nodes[index]
  if 'matrix' in v:
   m=v['matrix'];p=[sum(m[c*4+r]*p[c] for c in range(3))+m[12+r]for r in range(3)]
  else:
   p=[a*s for a,s in zip(p,v.get('scale',[1,1,1]))];x,y,z,w=v.get('rotation',[0,0,0,1]);u=[x,y,z]
   dot=sum(a*c for a,c in zip(u,p));cross=[y*p[2]-z*p[1],z*p[0]-x*p[2],x*p[1]-y*p[0]];uu=x*x+y*y+z*z
   p=[2*dot*u[k]+(w*w-uu)*p[k]+2*w*cross[k]+v.get('translation',[0,0,0])[k]for k in range(3)]
  if index not in parents:return p
  index=parents[index]
def origin(name):return world([0,0,0],byname[name])
def vertices(name):
 i=byname[name]
 for prim in doc['meshes'][nodes[i]['mesh']]['primitives']:
  a=doc['accessors'][prim['attributes']['POSITION']];view=doc['bufferViews'][a['bufferView']];offset=view.get('byteOffset',0)+a.get('byteOffset',0);stride=view.get('byteStride',12)
  for k in range(a['count']):yield world(struct.unpack_from('<fff',binary,offset+k*stride),i)
class Proportions(unittest.TestCase):
 def test_rear_compartment_longer_than_front_opening(self):
  front=abs(origin('curtain_left')[2]-origin('door_left')[2]);rear=abs(origin('curtain_rear')[2]-origin('curtain_left')[2])
  self.assertGreater(rear,front*1.15,(front,rear))
 def test_spare_is_centered_on_rear(self):self.assertAlmostEqual(origin('spare_wheel')[0],0,places=3)
 def test_windscreen_has_a_formed_section(self):
  projection=[p[2]-.16*p[1]for p in vertices('windscreen_frame')]
  depth=(max(projection)-min(projection))/(1+.16**2)**.5
  self.assertGreater(depth,.048)
if __name__=='__main__':unittest.main()

def triangles(name):
 i=byname[name]
 for prim in doc['meshes'][nodes[i]['mesh']]['primitives']:
  a=doc['accessors'][prim['attributes']['POSITION']];view=doc['bufferViews'][a['bufferView']];offset=view.get('byteOffset',0)+a.get('byteOffset',0);stride=view.get('byteStride',12)
  points=[world(struct.unpack_from('<fff',binary,offset+k*stride),i)for k in range(a['count'])]
  if 'indices' in prim:
   a=doc['accessors'][prim['indices']];view=doc['bufferViews'][a['bufferView']];offset=view.get('byteOffset',0)+a.get('byteOffset',0);fmt={5121:'B',5123:'H',5125:'I'}[a['componentType']];size=struct.calcsize(fmt);ids=[struct.unpack_from('<'+fmt,binary,offset+k*size)[0]for k in range(a['count'])]
  else:ids=list(range(len(points)))
  for k in range(0,len(ids),3):yield tuple(points[j]for j in ids[k:k+3])
