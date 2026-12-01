"""The video shows one rectangular sheet, with two free side edges, not two pieces."""
import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from wrap_shell import make_pattern
rig,body,shirt,clips,height,scene,cam=prepare_actor()
obj,cloth,columns,rows=make_pattern(rig,body,height,False)
mesh=obj.data;adj=[set()for v in mesh.vertices]
for edge in mesh.edges:
 a,b=edge.vertices;adj[a].add(b);adj[b].add(a)
remaining=set(range(len(adj)));components=0
while remaining:
 components+=1;todo=[remaining.pop()]
 while todo:
  for other in adj[todo.pop()]:
   if other in remaining:remaining.remove(other);todo.append(other)
assert components==1,('A wrapped mundu must be one continuous sheet',components)
assert len(mesh.polygons)==(rows-1)*(columns-1),'No hidden cylindrical closure'
assert all(abs(e.vertices[0]%columns-e.vertices[1]%columns)<=1 for e in mesh.edges),'Side edges must remain free'
boundary={}
for face in mesh.polygons:
 for edge in face.edge_keys:
  key=tuple(sorted(edge));boundary[key]=boundary.get(key,0)+1
assert sum(count==1 for count in boundary.values())==2*(rows+columns)-4,'Rectangular cloth boundary'
print('WRAP_TOPOLOGY_PASS: one rectangular sheet with free overlap edges',flush=True)
