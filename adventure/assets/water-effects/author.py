"""Generate the two original water emitters, then compile with Effekseer's 1.80.5 macOS CLI."""
from pathlib import Path
from xml.etree import ElementTree as ET
import math, struct, sys, subprocess, zlib
root=Path(__file__).resolve().parent
cli=Path(sys.argv[1]).resolve()
def scalar(parent,name,value):
    element=ET.SubElement(parent,name);element.text=str(value);return element
def branch(parent,name):
    return ET.SubElement(parent,name)
def spread(parent,name,a,b):
    element=branch(parent,name)
    for tag,value in [('Center',(a+b)/2),('Min',a),('Max',b)]:scalar(element,tag,value)
def vec(parent,name,ranges):
    element=branch(parent,name)
    for axis,(a,b) in zip('XYZ',ranges):spread(element,axis,a,b)
def png():
    pixels=bytearray()
    for y in range(64):
        pixels.append(0)
        for x in range(64):
            u=(x-31.5)/24;v=(y-31.5)/29
            r=math.hypot(u/max(.3,.76+.22*v),v)
            rim=math.exp(-((r-.83)/.12)**2)
            glint=math.exp(-((u+.23)/.12)**2-((v+.24)/.29)**2)
            alpha=min(1,max(0,(1-r)*16))*(.17+.50*rim+.32*glint)
            color=min(255,int(173+56*rim+25*glint))
            pixels.extend((color,min(255,color+15),min(255,color+20),round(255*alpha)))
    def chunk(name,data):return struct.pack('>I',len(data))+name+data+struct.pack('>I',zlib.crc32(name+data)&0xffffffff)
    (root/'water-bead.png').write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',64,64,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(bytes(pixels)))+chunk(b'IEND',b''))
def effect(name,n,life,interval,velocity,acceleration,size):
    doc=ET.Element('EffekseerProject');r=branch(doc,'Root');scalar(r,'Name','Root')
    node=branch(branch(r,'Children'),'Node');scalar(node,'Name',name)
    common=branch(node,'CommonValues');mx=branch(common,'MaxGeneration');scalar(mx,'Value',n);scalar(mx,'Infinite','False')
    spread(common,'Life',*life);spread(common,'GenerationTime',interval,interval)
    loc=branch(node,'LocationValues');scalar(loc,'Type',1);pva=branch(loc,'PVA')
    vec(pva,'Velocity',velocity);vec(pva,'Acceleration',[(0,0),(acceleration,acceleration),(0,0)])
    scale=branch(node,'ScalingValues');scalar(scale,'Type',3);spread(branch(scale,'SinglePVA'),'Scale',*size)
    render=branch(node,'RendererCommonValues');scalar(render,'ColorTexture','water-bead.png');scalar(render,'AlphaBlend',1)
    scalar(render,'FadeOutType',1);scalar(branch(render,'FadeOut'),'Frame',4)
    draw=branch(node,'DrawingValues');scalar(draw,'Type',2);sprite=branch(draw,'Sprite');scalar(sprite,'Billboard',0)
    branch(node,'Children');scalar(branch(doc,'Behavior'),'Distance',0)
    for k,v in [('ToolVersion','1.00'),('Version',3),('StartFrame',0),('EndFrame',100),('IsLoop','False')]:scalar(doc,k,v)
    source=root/(name+'.efkproj');dest=root/(name+'.efkefc')
    ET.indent(doc);ET.ElementTree(doc).write(source,encoding='utf-8',xml_declaration=True)
    subprocess.run([cli,'-cui','-in',source,'-o',dest],cwd=cli.parent,check=True,timeout=30)
    if not dest.read_bytes().startswith(b'EFKE'):raise RuntimeError('Missing EFKE output')
png()
# Units are metres per authoring frame at 60 Hz. The bucket falls roughly 0.6 m in 17 frames.
effect('bucket-spill',58,(13,19),1.15,[(.0002,.002),(-.036,-.021),(-.002,.002)],-.0017,(.014,.037))
# The spray fans along local +Z and rises up to 0.3 m before settling.
effect('wet-tyre',10,(12,19),.29,[(-.01,.01),(.023,.057),(.014,.037)],-.0032,(.022,.057))
