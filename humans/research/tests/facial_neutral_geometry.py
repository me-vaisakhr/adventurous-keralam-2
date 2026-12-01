"""Morph export must preserve the accepted neutral skin and clothing geometry."""
import json,struct
from pathlib import Path
R=Path(__file__).resolve().parents[1]/'assets'
def read(name):
 data=(R/name).read_bytes();size=struct.unpack_from('<I',data,12)[0];meta=json.loads(data[20:20+size]);blob=data[28+size:]
 def vectors(index):
  a=meta['accessors'][index];v=meta['bufferViews'][a['bufferView']];offset=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',12)
  return {tuple(round(x,6)for x in struct.unpack_from('<fff',blob,offset+i*stride))for i in range(a['count'])}
 meshes=[set().union(*(vectors(p['attributes']['POSITION'])for p in m['primitives']))for m in meta['meshes']]
 return {node['name']:meshes[node['mesh']]for node in meta['nodes']if 'mesh'in node}
old=read('transition-actor-gestures.glb');new=read('transition-actor-face.glb')
import itertools
for name in old:
 assert name in new and len(old[name])==len(new[name]),('Neutral topology changed',name)
 a={tuple(round(x*1e6)for x in p)for p in old[name]};b={tuple(round(x*1e6)for x in p)for p in new[name]}
 # Rebuilding a subdivided cuff can differ at float rounding boundaries.
 # Allow at most 2 micrometres, far below the millimetre contact margin.
 for source,destination in [(a,b),(b,a)]:
  for p in source-destination:
   assert any(tuple(p[i]+d[i]for i in range(3))in destination for d in itertools.product(range(-2,3),repeat=3)if sum(x*x for x in d)<=4),('Neutral geometry changed',name,p)
print('FACIAL_NEUTRAL_GEOMETRY_PASS',len(old),'mesh components, 2 micrometre tolerance')
