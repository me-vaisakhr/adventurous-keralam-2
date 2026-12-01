"""A flat sheet must not carry the varying normals left by custom-normal subdivision."""
import struct,unittest
import proportions as p

def attribute(primitive,name):
 a=p.doc['accessors'][primitive['attributes'][name]];v=p.doc['bufferViews'][a['bufferView']]
 off=v.get('byteOffset',0)+a.get('byteOffset',0)
 return [struct.unpack_from('<fff',p.binary,off+i*v.get('byteStride',12))for i in range(a['count'])]
class PanelNormals(unittest.TestCase):
 def test_flat_rear_quarter_has_consistent_lighting(self):
  for name in ['shaped_rear_quarter_-1','shaped_rear_quarter_1']:
   index=p.byname[name];sample=[]
   for primitive in p.doc['meshes'][p.nodes[index]['mesh']]['primitives']:
    for pos,normal in zip(attribute(primitive,'POSITION'),attribute(primitive,'NORMAL')):
     w=p.world(pos,index)
     if abs(w[0])>.719 and .94<w[1]<1.10 and .7<w[2]<1.4:sample.append(normal)
   self.assertGreater(len(sample),30)
   self.assertGreater(sum(abs(n[0])for n in sample)/len(sample),.97,name)
if __name__=='__main__':unittest.main()
