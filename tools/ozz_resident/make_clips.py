"""Extract a copy of the resident rig and four matching pilot clips for Godot and Ozz."""
import argparse
import copy
import json
import math
from pathlib import Path
import struct

def unpack_glb(path):
    data=path.read_bytes()
    n,kind=struct.unpack_from("<II",data,12)
    assert kind==0x4e4f534a
    return json.loads(data[20:20+n]), bytearray(data[28+n:])

def pack_glb(path,g,buf):
    g['buffers'][0]['byteLength']=len(buf)
    header=json.dumps(g,separators=(',',':')).encode()
    header+=b' '*((-len(header))%4)
    buf+=b'\0'*((-len(buf))%4)
    path.write_bytes(struct.pack("<4sII",b'glTF',2,28+len(header)+len(buf))+struct.pack("<II",len(header),0x4e4f534a)+header+struct.pack("<II",len(buf),0x004e4942)+buf)

def make(source,output):
    g,buf=unpack_glb(source)
    nodes=g['nodes']
    joint_ids=g['skins'][0]['joints']
    root=next(i for i in joint_ids if nodes[i]['name']=='Root')
    g['skins'][0]['skeleton']=root
    clips={a['name']:a for a in g['animations']}
    def access(values,t):
        size={'SCALAR':1,'VEC4':4}[t]
        flat=[v for row in values for v in row]
        while len(buf)%4:buf.append(0)
        offset=len(buf);buf.extend(struct.pack('<'+'f'*len(flat),*flat))
        index=len(g['bufferViews']);g['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':4*len(flat)})
        idx=len(g['accessors']);g['accessors'].append({'bufferView':index,'componentType':5126,'count':len(values),'type':t,'min':[min(row[i] for row in values) for i in range(size)],'max':[max(row[i] for row in values) for i in range(size)]})
        return idx
    def bones_only(name):
        a=copy.deepcopy(clips[name]);a['channels']=[c for c in a['channels'] if c['target']['node'] in joint_ids and c['target']['path'] in ('rotation','scale','translation')]
        return a
    idle=bones_only('Authored Standing');idle['name']='Idle'
    walk=bones_only('Recorded Walk');walk['name']='Walk'
    turn=copy.deepcopy(walk);turn['name']='Turn'
    turn['channels']=[c for c in turn['channels'] if c['target']!={'node':root,'path':'rotation'}]
    duration=max(g['accessors'][s['input']]['max'][0] for s in walk['samplers'])
    q=nodes[root]['rotation']
    # In-place quarter turn; Y is world up. Multiply that yaw by the authored GLB bind orientation.
    rotations=[]
    for t in [0,.25,.5,.75,1.]:
        sy,cy=math.sin(t*math.pi/4),math.cos(t*math.pi/4)
        x,y,z,w=q;rotations.append((cy*x+sy*z,cy*y+sy*w,cy*z-sy*x,cy*w-sy*y))
    turn['channels'].append({'sampler':len(turn['samplers']),'target':{'node':root,'path':'rotation'}})
    turn['samplers'].append({'input':access([[duration*i/4] for i in range(5)],'SCALAR'),'output':access(rotations,'VEC4'),'interpolation':'LINEAR'})
    carry=copy.deepcopy(walk);carry['name']='Carry'
    arms=bones_only('Authored GestureOpenPalms')
    limb=lambda name:any(term in name for term in ('clavicle','upperarm','lowerarm','hand','index_','middle_','ring_','pinky_','thumb_'))
    carry['channels']=[c for c in carry['channels'] if not limb(nodes[c['target']['node']]['name'])]
    for c in arms['channels']:
        if not limb(nodes[c['target']['node']]['name']):continue
        info=copy.deepcopy(c);info['sampler']=len(carry['samplers'])
        carry['samplers'].append(copy.deepcopy(arms['samplers'][c['sampler']]));carry['channels'].append(info)
    g['animations']=[idle,walk,turn,carry]
    pack_glb(output,g,buf)

if __name__=='__main__':
    import sys
    make(Path(sys.argv[1]),Path(sys.argv[2]))
