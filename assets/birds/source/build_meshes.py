"""Build original bird meshes. Run with Blender --background --python model.py -- OUTPUT."""
import bpy, math, os, sys
from math import sin,cos,pi
from mathutils import Vector
from functools import lru_cache
output = sys.argv[sys.argv.index('--')+1]
# Length unit, torso girth, torso length, head girth, skull, leg height, tail, wing span, beak.
forms = {
 'crow': (.143,.30,1.00,.26,.46,.34,1.35,2.70,.46),
 'parrot': (.126,.29,.91,.285,.50,.26,2.22,2.09,.24),
 'myna': (.104,.33,.90,.28,.45,.35,.97,2.13,.28),
 'kingfisher': (.121,.32,.81,.33,.54,.19,.65,1.92,.66),
 'woodpecker': (.111,.285,.96,.245,.45,.27,1.07,2.18,.41),
 'pigeon': (.138,.37,1.02,.23,.42,.27,.96,2.34,.24),
 'kuyil': (.139,.265,1.00,.23,.43,.29,1.82,2.31,.33),
}
# Belly, mantle, crown, wing coverts, remiges, tail, upper mandible, feet, iris.
swatches = {
 'crow':'373945 212735 171c25 262d38 1e232d 252b35 202129 33343b 3a2a21',
 'parrot':'a3c64e 74ae4d 8abd58 6fae42 307f5a 429e87 cb3634 8c8887 cbbd89',
 'myna':'845c41 63432f 242327 654631 302d30 362f30 ecb73b d29d33 794728',
 'kingfisher':'985538 198fa7 89462e 298eae 1a5d81 21849c bd4339 b85544 453126',
 'woodpecker':'e8dcbc 242728 202222 dba438 252728 232725 4a4c48 697470 80432b',
 'pigeon':'89929e 788493 677389 a5abb2 454f60 647080 454650 c67880 d97e39',
 'kuyil':'242b38 242e40 1d2433 222c3b 1c242f 202939 b6bc98 727780 b23d33',
}
def mix(a,b,t): return tuple(x+(y-x)*t for x,y in zip(a,b))
@lru_cache(None)
def rgb(h): return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))
def tint(c,k):return tuple(min(1,v*k) for v in c)
def coord(p):return (p[0]*unit,-p[2]*unit,p[1]*unit)
class Part:
 def __init__(self,name,origin=(0,0,0)):
  self.name=name;self.o=origin;self.verts=[];self.open=[];self.faces=[];self.cols=[]
 def point(self,p,c,extended=None):
  self.verts.append(coord(tuple(a-b for a,b in zip(p,self.o))))
  self.open.append(coord(tuple(a-b for a,b in zip(extended if extended is not None else p,self.o))))
  self.cols.append(c);return len(self.verts)-1
 def grid(self,a,b,fn,wrap=False):
  ix=[]
  for i in range(a+1):
   row=[]
   for j in range(b if wrap else b+1):row.append(self.point(*fn(i/a,j/b)))
   ix.append(row)
  for i in range(a):
   for j in range(b):
    k=(j+1)%len(ix[0]);self.faces.append((ix[i][j],ix[i+1][j],ix[i+1][k],ix[i][k]))
 def finish(self):
  mesh=bpy.data.meshes.new(self.name);mesh.from_pydata(self.verts,[],self.faces);mesh.update()
  obj=bpy.data.objects.new(self.name,mesh);bpy.context.collection.objects.link(obj);obj.location=coord(self.o)
  col=mesh.color_attributes.new(name='Plumage',type='FLOAT_COLOR',domain='POINT')
  for d,c in zip(col.data,self.cols):d.color=(*c,1)
  for f in mesh.polygons:f.use_smooth=True
  mesh.materials.append(mat)
  if self.name.startswith('Wing'):
   obj.shape_key_add(name='Basis')
   shape=obj.shape_key_add(name='Extend')
   for v,p in zip(shape.data,self.open):v.co=p
  return obj
def ell(part,pos,size,c):
 def fn(u,v):
  a=pi*(u-.5);b=2*pi*v
  return ((pos[0]+size[0]*cos(a)*cos(b),pos[1]+size[1]*sin(a),pos[2]+size[2]*cos(a)*sin(b)),c)
 part.grid(8,16,fn,True)
def path(part,points,radii,color):
 for j in range(len(points)-1):
  a,b=map(Vector,points[j:j+2]);d=(b-a).normalized();e=d.cross(Vector((1,0,0))).normalized();f=d.cross(e)
  def fn(u,v):
   r=radii[j]*(1-u)+radii[j+1]*u
   return (a.lerp(b,u)+(e*cos(v*2*pi)+f*sin(v*2*pi))*r,color)
  part.grid(1,7,fn,True)
def curve(seq,t):
 n=len(seq);w=max(0,min(n-1-1e-7,t*(n-1)));i=int(w);u=w-i
 a,b,c,d=[seq[min(n-1,max(0,k))] for k in (i-1,i,i+1,i+2)]
 return tuple(.5*(2*B+(-A+C)*u+(2*A-5*B+4*C-D)*u*u+(-A+3*B-3*C+D)*u**3) for A,B,C,D in zip(a,b,c,d))
def make(sp):
 global unit,mat
 bpy.ops.wm.read_factory_settings(use_empty=True)
 mat=bpy.data.materials.new('Plumage');mat.use_nodes=True
 bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.72
 vc=mat.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name='Plumage'
 mat.node_tree.links.new(vc.outputs['Color'],bs.inputs['Base Color'])
 unit,W,L,H,S,h,tail,span,bill=forms[sp]
 belly,back,head,cover,quill,tailcol,beak,foot,iris=map(rgb,swatches[sp].split())
 black=rgb('24252a');cream=rgb('f1e9d6')
 # Horizontal sections trace breast, shoulder, nape and face in a continuous skin.
 sections=[(h-.015,.02,.07,.09),(h+.07,W*.62,-.23*L,.40*L),(h+.20,W*.95,-.42*L,.61*L),
 (h+.35,W,-.51*L,.67*L),(h+.47,W*.91,-.53*L,.57*L),(h+.57,W*.76,-.54*L,.31*L),
 (h+.64,H*.91,-.60*L,.015*L),(h+.71,H,-.68*L,-.09*L),(h+.71+S*.24,H*.96,-.72*L,-.13*L),
 (h+.71+S*.43,H*.75,-.67*L,-.19*L),(h+.71+S*.55,H*.36,-.55*L,-.28*L),(h+.71+S*.57,.005,-.43*L,-.42*L)]
 def profile(u,v):
  y,w,front,rear=curve(sections,u);ang=2*pi*v
  return (w*sin(ang),y,(front+rear)/2-(rear-front)*.5*cos(ang))
 body=Part('Body')
 def plum(u,v):
  x,y,z=profile(u,v);angle=cos(v*2*pi)
  color=mix(belly,back,max(0,min(1,(-angle+.1)*1.5)))
  if u>.58:color=head
  if sp=='pigeon' and .38<u<.68:color=mix(rgb('536e67'),rgb('62526d'),(.5+.5*sin(v*2*pi+u*6)))
  if sp=='crow' and .24<u<.67-.12*angle:color=rgb('626269')
  if sp=='parrot':
   band=.55+.045*angle
   if abs(u-band)<.028:color=rgb('313733') if angle>-.25 else rgb('e8a0a0')
   elif band<u<band+.05 and angle<-.3:color=rgb('8cba8a')
  if sp=='kingfisher' and angle>.61 and .13<u<.69:color=cream
  if sp=='woodpecker':
   if u>.78+angle*.07:color=rgb('b83732')
   elif u>.42 and abs(u-(.67-.066*angle))<.045:color=cream
   elif u>.38 and abs(u-(.54-.065*angle))<.043:color=cream
   elif u<.48 and angle>-.40:
    color=rgb('4c4741') if cos(v*2*pi*14+sin(u*83)*.8)>.58 and cos(u*82+v*5)>.06 else cream
  noise=.98+.027*sin(108*v+u*84)*sin(v*124-u*13)
  return (x,y,z),tint(color,noise)
 body.grid(68,72,plum,True)
 # Mandibles have a broad gape, tapering culmen, separate shaded cutting edges.
 base=-.63*L;by=h+.74
 for upper in (True,False):
  def jaw(u,v):
   a=2*pi*v;hook=sp=='parrot'
   end=bill*(1 if upper else (.75 if hook else .94))
   down=(.2 if hook else .065 if sp in ('crow','kuyil') else .015)*u**2.4
   width=(.12 if hook else .103 if sp in ('crow','kingfisher') else .079)*(1-u**1.5)+.001
   height=(.16 if hook else .083 if sp in ('crow','kingfisher') else .055)*(1-u**1.5)+.001
   y=by-down+(.008 if upper else -.006)+(max(0,sin(a))*height if upper else min(0,sin(a))*height*.52)
   color=beak if upper else tint(beak,.65)
   if hook and (not upper or u>.84):color=rgb('483035')
   return (width*cos(a),y,base-end*u),color
  body.grid(15,20,jaw,True)
 for side in (-1,1):
  xx,yy,zz=profile(.712,.20 if side==1 else .80)
  pos=(xx*.99,yy,zz)
  if sp=='myna':
   ell(body,(xx*.98,yy+.003,zz+.031),(.023,.059,.119),rgb('e6b837'))
  eye=.031 if sp in ('parrot','kingfisher') else .026
  ell(body,(xx*1.02,yy,zz),(eye*.65,eye*1.15,eye*1.18),iris)
  ell(body,(xx*1.02+side*eye*.51,yy,zz-.003),(eye*.29,eye*.73,eye*.73),rgb('131516'))
  ell(body,(xx*1.02+side*eye*.73,yy+eye*.31,zz-eye*.29),(eye*.10,eye*.15,eye*.15),cream)
  ell(body,(side*.072,by+.043,base-bill*.19),(.008,.008,.018),rgb('493a34') if sp=='parrot' else tint(beak,.37))
  if sp=='pigeon':ell(body,(side*.045,by+.042,base-.022),(.051,.034,.080),rgb('d3cdca'))
 # Swept red occipital crest.
 if sp=='woodpecker':
  for i in range(-4,5):
   def crest(u,v):
    a=v*2*pi;r=(1-u)*.087
    return (i*.024+(1-u)*r*cos(a),h+.85+(.24-.029*abs(i))*u+r*sin(a),-.32+(.34-.035*abs(i))*u),tint(rgb('bb3532'),1+i*.019)
   body.grid(7,8,crest,True)
 # Individual rounded rectrices, paired symmetrically and graduated by species.
 for i in range(-5,6):
  frac=i/5
  def rectrix(u,v):
   length=tail*(1-(.57 if sp=='parrot' else .22 if sp=='kuyil' else .09)*abs(frac)**1.6)
   width=(.049 if sp!='pigeon' else .057)*max(.008,sin(pi*u)**.32)
   y=h+.37-.30*u-.025*abs(frac)-.013*abs(v*2-1)
   x=frac*(.088+.116*u)+(v*2-1)*width
   c=tailcol if sp!='parrot' or abs(i)<3 else rgb('629949')
   if sp=='pigeon' and .72<u<.96:c=quill
   if sp=='myna' and u>.87:c=cream
   return (x,y,.31*L+length*u),tint(c,(.82+.16*v) if abs(v-.5)>.07 else 1.1)
  body.grid(18,6,rectrix)
 body.finish()
 for side,label in ((-1,'L'),(1,'R')):
  origin=(side*W*.67,h+.43,-.24*L)
  wing=Part('Wing'+label,origin)
  def wingpos(s,c,depth):
   # Folded coordinates wrap around the convex shoulder and converge at the tip.
   k=max(0,1-s)
   z=-.43*L+s*(1.08*L+tail*.24)+(.14+.40*k)*c
   x=W*(.97+.16*sin(min(1,s*2+.13)*pi*.7))*(1-.52*s**1.8)+.034*sin(pi*c)
   y=h+.54-.31*s+k*(.105*(1-c)-.46*c)+.026*sin(pi*s)
   folded=(side*(x+depth*.75),y+depth*.45,z)
   sweep={'parrot':.62,'crow':.24,'kingfisher':.23,'myna':.37,'pigeon':.53,'woodpecker':.27,'kuyil':.32}[sp]
   lead=-.23*L-.22*sin(pi*s)+sweep*s**2
   roundness={'parrot':2.35,'crow':4.6,'kingfisher':3.6,'myna':3.4,'pigeon':2.5,'woodpecker':4.2,'kuyil':3.4}[sp]
   chord=(.63+.20*sin(pi*s))*(1-s**roundness)+.02
   extended=(side*(W*.65+s*span),h+.43+.085*sin(pi*s)-.055*s+.07*sin(pi*c)+depth,lead+c*chord)
   return folded,extended
  def face(s,c,depth,color):
   f,o=wingpos(s,c,depth);return f,color,o
  # Cambered leading edge and unbroken underwing between shoulder and wrist.
  wing.grid(20,8,lambda u,v:face(u*.94,v*(.68-.32*u),.020,cover))
  # Primary, secondary and covert rows overlap from trailing to leading edge.
  for row,(count,length,width,offset) in enumerate(((16,.42,.067,.002),(13,.275,.069,.014),(13,.19,.061,.025))):
   for i in range(count):
    a=(i+.5)/count
    def feather(u,v):
     # The outer primaries sweep distally, separating tips on broad-winged birds.
     start=a*(.77 if row==0 else .80 if row==1 else .85)
     s=start+u*(.022+(1.0-start)*(.81 if row==0 else .54 if row==1 else .29)*a**1.35)
     shaft=(.31 if row==0 else .16 if row==1 else .035)+(1 if row==0 else .64 if row==1 else .35)*u*(.66-.21*a)
     if row==0 and sp in ('crow','woodpecker','kingfisher','kuyil') and a>.64:
      s+=.046*sin((a-.64)/.36*pi)*u*u
     fan=(v*2-1)*width*(.16+.84*max(0,sin(pi*u))**.40)
     s=max(0,min(.999,s+fan));c=max(0,shaft-fan*a*.56)
     color=quill if row==0 else cover
     if sp=='kingfisher':
      if row==1 and a<.57:color=rgb('263c43')
      if row==0 and a>.48 and .17<u<.46:color=cream
     if sp=='myna' and row==0 and a>.54 and u<.49:color=cream
     if sp=='woodpecker' and row==0 and .2<u<.86 and cos(u*29+a*6)>.52 and abs(v-.5)>.2:color=cream
     if sp=='pigeon' and ((row==1 and u>.65) or (row==2 and u>.75)):color=rgb('424751')
     ridge=1-abs(2*v-1);d=offset+.018*ridge+.006*(1-u)+.007*a
     shade=.84+.21*ridge+(.13 if abs(v-.5)<.05 else 0)+.045*sin(i*4.31)
     return face(s,c,d,tint(color,shade))
    wing.grid(12,6,feather)
  wing.finish()
 legs=Part('Feet',(0,h+.1,.04))
 for side in (-1,1):
  x=W*.49*side
  path(legs,[(x,h+.13,.01),(x,h*.63,.14),(x,.032,-.015)],[.031,.023,.017],foot)
  for toe in range(4):
   rear=toe==3 or (sp in ('parrot','woodpecker','kuyil') and toe==0)
   dx=[-.090,0,.094,-.025][toe]*side;dz=(.14 if rear else -.18)*(1.15 if toe==1 else 1)
   a=(x,.032,-.015);b=(x+dx*.48,.036,dz*.45);c=(x+dx*.9,.018,dz*.83);d=(x+dx,.009,dz)
   path(legs,[a,b,c,d],[.017,.013,.010,.007],foot)
   path(legs,[d,(x+dx*1.05,-.006,dz*1.15),(x+dx*1.07,-.025,dz*1.18)],[.008,.005,.001],tint(foot,.51))
 legs.finish()
 bpy.ops.export_scene.gltf(filepath=os.path.join(output,sp+'.glb'),export_format='GLB',export_yup=True,export_materials='EXPORT',export_all_vertex_colors=True,export_morph=True,export_morph_normal=True,export_extras=False)
for species in forms:make(species)
