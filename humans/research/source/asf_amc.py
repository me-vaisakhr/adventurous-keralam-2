"""ASF/AMC forward kinematics in the original calibrated CMU coordinate frame."""
from pathlib import Path
import math
from mathutils import Vector,Euler,Matrix
SCALE=.0254/.45

def rotation(values):return Euler(tuple(math.radians(v)for v in values),'XYZ').to_matrix()
def skeleton(path):
 bones={};parents={};section='';current=None
 for raw in Path(path).read_text().splitlines():
  line=raw.strip()
  if not line or line.startswith('#'):continue
  if line.startswith(':'):section=line;continue
  words=line.split()
  if section==':bonedata':
   if line=='begin':current={}
   elif line=='end':
    current.setdefault('dof',[]);current['basis']=rotation(current['axis']);bones[current['name']]=current
   elif words[0]=='name':current['name']=words[1]
   elif words[0]=='direction':current['direction']=Vector(tuple(map(float,words[1:])))
   elif words[0]=='length':current['length']=float(words[1])*SCALE
   elif words[0]=='axis':current['axis']=list(map(float,words[1:4]))
   elif words[0]=='dof':current['dof']=words[1:]
  elif section==':hierarchy' and line not in ['begin','end']:
   for child in words[1:]:parents[child]=words[0]
 return bones,parents

def motion(path):
 frames=[];frame=None
 for raw in Path(path).read_text().splitlines():
  line=raw.strip()
  if not line or line[0]in '#:':continue
  words=line.split()
  if len(words)==1:
   frame={};frames.append(frame)
  else:frame[words[0]]=list(map(float,words[1:]))
 return frames

def forward(bones,parents,frame):
 root=frame.get('root',[0]*6);root_rotation=rotation(root[3:6]);root_position=Vector(root[:3])*SCALE
 positions={'root':root_position};rotations={'root':root_rotation};starts={}
 def evaluate(name):
  if name in positions:return
  parent=parents[name]
  if parent not in positions:evaluate(parent)
  bone=bones[name];angles={'rx':0,'ry':0,'rz':0}
  angles.update(zip(bone['dof'],frame.get(name,[0]*len(bone['dof']))))
  local=bone['basis']@rotation([angles['rx'],angles['ry'],angles['rz']])@bone['basis'].transposed()
  orientation=rotations[parent]@local
  starts[name]=positions[parent];positions[name]=starts[name]+orientation@bone['direction']*bone['length'];rotations[name]=orientation
 for name in bones:evaluate(name)
 return positions,rotations,starts
