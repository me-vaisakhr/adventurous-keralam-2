"""BVH channel-order FK for recorded motion. Coordinates remain source Y-up."""
import re,math
from pathlib import Path
from mathutils import Matrix,Vector

def load_bvh(path):
 text=Path(path).read_text(errors='strict');header,motion=text.split('MOTION',1);tokens=re.findall(r'[{}]|[^\s{}]+',header);i=1;joints=[]
 def node(parent,end=False):
  nonlocal i
  kind=tokens[i];i+=1;name=tokens[i];i+=1
  if kind=='End':name=joints[parent]['name']+'_End'
  assert tokens[i]=='{';i+=1;assert tokens[i]=='OFFSET';offset=Vector(tuple(float(v)for v in tokens[i+1:i+4]))*.01;i+=4;channels=[]
  if tokens[i]=='CHANNELS':n=int(tokens[i+1]);channels=tokens[i+2:i+2+n];i+=2+n
  index=len(joints);joints.append(dict(name=name,parent=parent,offset=offset,channels=channels))
  while tokens[i]!='}':node(index)
  i+=1
 node(None)
 lines=motion.strip().splitlines();count=int(lines[0].split(':')[1]);dt=float(lines[1].split(':')[1]);frames=[]
 for line in lines[2:]:
  values=list(map(float,line.split()));cursor=0;world=[]
  for joint in joints:
   local=Matrix.Translation(joint['offset'])
   translation=Vector();rotation=Matrix.Identity(4)
   for channel in joint['channels']:
    value=values[cursor];cursor+=1
    if channel.endswith('position'):translation['XYZ'.index(channel[0])]=value*.01
    else:rotation=rotation@Matrix.Rotation(math.radians(value),4,channel[0])
   local=Matrix.Translation(joint['offset']+translation)@rotation;world.append((world[joint['parent']]if joint['parent']is not None else Matrix.Identity(4))@local)
  assert cursor==len(values);frames.append({joint['name']:m for joint,m in zip(joints,world)})
 assert len(frames)==count;return joints,frames,dt
