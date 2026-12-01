"""Bake village vegetation from the original Three.js GLBs. Run with input and output directories."""
import json
import math
import random
import struct
import sys
from collections import defaultdict
from pathlib import Path

def add(a,b): return tuple(x+y for x,y in zip(a,b))
def sub(a,b): return tuple(x-y for x,y in zip(a,b))
def mul(a,s): return tuple(x*s for x in a)
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def mag(a): return math.sqrt(sum(x*x for x in a))
def unit(a): return mul(a,1/max(.00001,mag(a)))

def bake(src, dest):
    raw=src.read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    model=json.loads(raw[20:20+size])
    data=raw[28+size:]
    prim=next(m for m in model['meshes'] if 'COLOR_0' in m['primitives'][0]['attributes'])['primitives'][0]
    def read(idx):
        acc=model['accessors'][idx]
        view=model['bufferViews'][acc['bufferView']]
        fmt={'VEC3':3,'SCALAR':1}[acc['type']]*{5126:'f',5123:'H',5125:'I'}[acc['componentType']]
        start=view.get('byteOffset',0)+acc.get('byteOffset',0)
        return list(struct.iter_unpack('<'+fmt,data[start:start+struct.calcsize('<'+fmt)*acc['count']]))
    pos,norm,col=[read(prim['attributes'][key]) for key in ('POSITION','NORMAL','COLOR_0')]
    idx=[v[0] for v in read(prim['indices'])]
    parent=list(range(len(pos)))
    weld={}
    def root(i):
        while i!=parent[i]:
            parent[i]=parent[parent[i]]
            i=parent[i]
        return i
    for i,point in enumerate(pos):
        parent[i]=weld.setdefault(tuple(round(x,4) for x in point),i)
    for i in range(0,len(idx),3):
        a,b,c=map(root,idx[i:i+3])
        parent[b]=a
        parent[c]=a
    groups=defaultdict(list)
    for i in range(len(pos)): groups[root(i)].append(i)
    rng=random.Random(src.stem)
    canopy=set()
    center_uv=[(0.,0.) for _ in pos]
    stage_uv=[(0.,0.) for _ in pos]
    for key,verts in groups.items():
        # The source plants are authored as separate bunches, nuts, petals and leaf clusters.
        n=len(verts)
        species=src.stem
        leafy=(species in ('jackfruit-tree','mango-tree','chembarathi') and n==240)
        fruit=(species=='mango-tree' and n==87 or species=='jackfruit-tree' and n==98 or
               species.startswith('coconut') and n==240 or species=='plantain-fruiting' and n==30)
        flower=species=='chembarathi' and n in (3,15)
        if leafy:canopy.add(key)
        if fruit or flower:
            ctr=tuple(sum(pos[i][j] for i in verts)/n for j in range(3))
            for i in verts:
                center_uv[i]=(ctr[0],ctr[2])
                stage_uv[i]=(ctr[1],2. if flower else 1.)
    palm=src.stem.startswith('coconut')
    trunk=max(groups.values(),key=len)
    indices=[]
    for off in range(0,len(idx),3):
        tri=idx[off:off+3]
        if palm and len(groups[root(tri[0])]) in (12,60):continue
        if root(tri[0]) not in canopy:
            indices.extend(tri)
            continue
        a,b,c=[pos[i] for i in tri]
        ab,ac=sub(b,a),sub(c,a)
        area=.5*mag(cross(ab,ac))
        small=src.stem=='chembarathi'
        for _ in range(math.ceil(area*(135 if small else 20))):
            u=math.sqrt(rng.random());v=rng.random()
            p=add(a,add(mul(ab,u*(1-v)),mul(ac,u*v)))
            # Sprays overlap at different depths with gaps between their tips.
            p=add(p,tuple(rng.uniform(-.10,.10)*(0.4 if small else 1) for _ in range(3)))
            angle=rng.random()*math.tau
            axis=unit((math.cos(angle),rng.uniform(-1.3,.25),math.sin(angle)))
            length=rng.uniform(.09,.18) if small else rng.uniform(.22,.49)
            wing=mul(unit(cross(axis,(0,1,0))),length*(.23 if src.stem=='jackfruit-tree' else .16))
            mid=add(p,mul(axis,length*.48))
            tip=add(add(p,mul(axis,length)),(0,-length*.13,0))
            spine=add(mid,(0,length*.07,0))
            first=len(pos)
            pos.extend([p,add(mid,wing),spine,sub(mid,wing),tip])
            normal=unit(cross(axis,wing))
            if normal[1]<0:normal=mul(normal,-1)
            norm.extend([normal]*5)
            tone=rng.uniform(.65,1.25)
            col.extend([mul((.063,.192,.047),tone)]*5)
            center_uv.extend([(0.,0.)]*5);stage_uv.extend([(0.,0.)]*5)
            indices.extend(first+i for i in (0,1,2,0,2,3,1,4,2,2,4,3))
    if palm:
        top=max(pos[i][1] for i in trunk)
        tips=[pos[i] for i in trunk if pos[i][1]>top-.10]
        crown=tuple(sum(v[k] for v in tips)/len(tips) for k in range(3))
        def blade(points,colour,stage=0.):
            first=len(pos)
            normal=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])))
            if normal[1]<0:normal=mul(normal,-1)
            pos.extend(points);norm.extend([normal]*4);col.extend([colour]*4)
            center_uv.extend([(crown[0],crown[2])]*4);stage_uv.extend([(crown[1],stage)]*4)
            indices.extend(first+i for i in (0,1,2,2,1,3))
        for i in range(25):
            angle=i*2.39996+rng.uniform(-.17,.17)
            out=(math.cos(angle),0,math.sin(angle))
            across=(-out[2],0,out[0])
            tier=i/24
            span=(1.45+2.95*tier)*rng.uniform(.88,1.13)
            def rib(t):
                return add(crown,add(mul(out,span*t),(.0,(2.7-2.0*tier)*math.sin(t*1.92)-2.3*tier*t*t,0.)))
            for j in range(32):
                t=j/32;v=(j+1)/32
                a,b=rib(t),rib(v)
                blade([add(a,mul(across,.032*(1-t))),sub(a,mul(across,.032*(1-t))),add(b,mul(across,.032*(1-v))),sub(b,mul(across,.032*(1-v)))],(.19,.235,.085))
                for side in [-1,1]:
                    origin=rib(t+(side+1)*.005)
                    length=(.12+.84*math.sin(math.pi*v)**.60)*rng.uniform(.82,1.1)
                    direction=unit(add(mul(across,side),mul(out,.34)))
                    mid=add(origin,add(mul(direction,length*.52),(0,.06,0)))
                    tip=add(origin,add(mul(direction,length),(0,-length*(.44+.20*tier),0)))
                    wide=mul(out,.038*(.55+length))
                    color=mul((.079,.203,.052),rng.uniform(.7,1.26))
                    if i>=22:color=mul((.23,.161,.073),rng.uniform(.73,1.))
                    blade([origin,add(origin,mul(wide,.25)),sub(mid,wide),add(mid,wide)],color,3.+tier)
                    blade([sub(mid,wide),add(mid,wide),tip,add(tip,mul(wide,.025))],color,3.+tier)
    buf=bytearray();views=[];acc=[]
    def stream(values,fmt,typ):
        start=len(buf)
        for val in values:buf.extend(struct.pack('<'+fmt,*val))
        views.append(dict(buffer=0,byteOffset=start,byteLength=len(buf)-start))
        entry=dict(bufferView=len(views)-1,componentType=5125 if fmt=='I' else 5126,count=len(values),type=typ)
        if not acc:entry.update(min=list(map(min,zip(*values))),max=list(map(max,zip(*values))))
        acc.append(entry)
        return len(acc)-1
    attrs={key:stream(vals,fmt,typ) for key,vals,fmt,typ in [
        ('POSITION',pos,'fff','VEC3'),('NORMAL',norm,'fff','VEC3'),('COLOR_0',col,'fff','VEC3'),
        ('TEXCOORD_0',center_uv,'ff','VEC2'),('TEXCOORD_1',stage_uv,'ff','VEC2')]}
    primitive=dict(attributes=attrs,indices=stream([(i,) for i in indices],'I','SCALAR'))
    doc=dict(asset=dict(version='2.0'),buffers=[dict(byteLength=len(buf))],bufferViews=views,accessors=acc,
             meshes=[dict(primitives=[primitive])],nodes=[dict(mesh=0,name='Vegetation')],scenes=[dict(nodes=[0])],scene=0)
    header=json.dumps(doc,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    dest.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(header)+len(buf),len(header),0x4e4f534a)+header+struct.pack('<II',len(buf),0x004e4942)+buf)

if __name__=='__main__':
    source,out=map(Path,sys.argv[1:])
    for target in sorted(out.glob('*.glb')):bake(source/target.name,target)
