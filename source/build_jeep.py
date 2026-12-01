"""Original parametric authoring: early-1980s estate Jeep. Blender 4/5, no external assets."""
import bpy, math, random, json, os
from mathutils import Vector, Matrix, Euler
from pathlib import Path
random.seed(1980)
ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/'assets'
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for m in list(bpy.data.materials): bpy.data.materials.remove(m)
ORIGIN={}; M={}
def mat(name,color,metal=0,rough=.5,alpha=1):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,alpha);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,alpha);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough;p.inputs['Alpha'].default_value=alpha
    if alpha<1:
        if hasattr(m,'surface_render_method'):m.surface_render_method='DITHERED'
        p.inputs['Transmission Weight'].default_value=.2
    M[name]=m;return m
paint=mat('Olive enamel',(.21,.265,.13),.38,.33)
edge=mat('Enamel seam shadow',(.07,.085,.035),.35,.6)
cream=mat('Ivory wheel enamel',(.66,.62,.45),.3,.4)
steel=mat('Oiled chassis steel',(.045,.049,.045),.72,.48)
black=mat('Rubber',(.014,.018,.017),.03,.84)
treadmat=mat('Worn rubber tread',(.026,.03,.027),.02,.9)
chrome=mat('Nickel hardware',(.55,.57,.51),.9,.26)
boltmat=mat('Zinc fasteners',(.34,.37,.32),.88,.35)
canvas=mat('Khaki cotton padutha',(.37,.315,.19),0,.96)
seam=mat('Canvas binding',(.21,.19,.105),0,.91)
thread=mat('Flax stitching',(.63,.55,.34),0,.94)
seatmat=mat('Brown aged vinyl',(.095,.072,.045),0,.61)
glass=mat('Windscreen glass',(.69,.82,.78),.03,.12,.25)
vinylglass=mat('Flexible rain-sheet window',(.54,.67,.58),.02,.26,.35)
red=mat('Tail lamp lens',(.46,.025,.012),.05,.28)
amber=mat('Amber lens',(.78,.24,.025),.08,.25)
lamp=mat('Headlamp glass',(.74,.76,.64),.08,.16)
enginepaint=mat('Diesel engine green',(.095,.16,.135),.5,.53)
alloy=mat('Cast aluminium',(.33,.36,.33),.82,.5)
copper=mat('Copper brass',(.43,.25,.065),.7,.4)
wire_red=mat('Positive cable',(.28,.025,.018),.02,.58)
wire_yellow=mat('Wire yellow',(.6,.37,.06),0,.65)
battery_mat=mat('Bakelite battery',(.018,.026,.024),.05,.5)
labelmat=mat('Printed ivory',(.74,.69,.49),0,.7)
rust=mat('Warm exposed iron',(.17,.08,.035),.3,.9)
# Tiny woven fabric texture with correctly repeatable UVs, generated analytically.
import numpy as np
N=512;yy,xx=np.mgrid[0:N,0:N];rng=np.random.default_rng(1980)
weave=.87+.07*np.sin(xx*math.pi/2)*np.sin(yy*math.pi/2)+rng.normal(0,.018,(N,N))
a=np.ones((N,N,4),np.float32);a[:,:,:3]=np.clip(weave[:,:,None]*np.array([.68,.60,.41]),0,1)
img=bpy.data.images.new('Canvas woven cotton',width=N,height=N);img.pixels.foreach_set(a.ravel());img.filepath_raw=str(OUT/'canvas-weave.png');img.file_format='PNG';img.save()
for mm in [canvas,seam]:
    nodes=mm.node_tree.nodes;tex=nodes.new('ShaderNodeTexImage');tex.image=img
    uv=nodes.new('ShaderNodeTexCoord');mapping=nodes.new('ShaderNodeVectorMath');mapping.operation='SCALE';mapping.inputs[3].default_value=3.0
    mm.node_tree.links.new(uv.outputs['UV'],mapping.inputs[0]);mm.node_tree.links.new(mapping.outputs[0],tex.inputs['Vector'])
    mix=nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.4;mix.inputs[1].default_value=mm.diffuse_color
    mm.node_tree.links.new(tex.outputs['Color'],mix.inputs[2]);mm.node_tree.links.new(mix.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])
def empty(name,pos=(0,0,0),parent=None,**extras):
    o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.empty_display_type='PLAIN_AXES';ORIGIN[name]=Vector(pos)
    if parent:o.parent=parent;o.location=Vector(pos)-ORIGIN[parent.name]
    else:o.location=pos
    for k,v in extras.items():o[k]=v
    return o
def finish(o,name,pos,material,parent,bevel=0,smooth=True):
    o.name=name
    if material:o.data.materials.append(material)
    if parent:o.parent=parent;o.location=Vector(pos)-ORIGIN[parent.name]
    else:o.location=pos
    if bevel:
        mod=o.modifiers.new('Manufactured edge radius','BEVEL');mod.width=bevel;mod.segments=3
        mod=o.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL')
    if smooth:
        for p in o.data.polygons:p.use_smooth=True
    return o
def box(name,pos,size,material,parent=None,bevel=.008):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos);o=bpy.context.object;o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,name,pos,material,parent,bevel,False)
def cyl(name,pos,r,depth,material,parent=None,axis='Z',verts=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=depth,location=pos)
    o=bpy.context.object
    if axis=='X':o.rotation_euler.y=math.pi/2
    if axis=='Y':o.rotation_euler.x=math.pi/2
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    return finish(o,name,pos,material,parent,.002,True)
def sphere(name,pos,size,material,parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=1,location=pos);o=bpy.context.object;o.scale=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,name,pos,material,parent,0,True)
def rounded_path(points,radius=.03):
    pts=[Vector(p) for p in points];closed=(pts[0]-pts[-1]).length<1e-6
    if closed:pts.pop()
    out=[]
    for i,b in enumerate(pts):
        if not closed and i in (0,len(pts)-1):out.append(b);continue
        a=pts[(i-1)%len(pts)];c=pts[(i+1)%len(pts)]
        before=min(radius,(a-b).length*.3);after=min(radius,(c-b).length*.3)
        entry=b+(a-b).normalized()*before;exit=b+(c-b).normalized()*after
        for k in range(7):
            t=k/6;out.append(entry*(1-t)**2+b*(2*(1-t)*t)+exit*t*t)
    return out,closed

def tube(name,points,r,material,parent=None):
    # Bounded fillets; automatic Bezier handles used to bow beyond the door/window aperture.
    points,closed=rounded_path(points,max(.025,min(.075,r*3)))
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.resolution_u=1;cu.bevel_depth=r;cu.bevel_resolution=3
    spline=cu.splines.new('POLY');spline.points.add(len(points)-1);spline.use_cyclic_u=closed
    origin=ORIGIN[parent.name] if parent else Vector((0,0,0))
    for p,co in zip(spline.points,points):p.co=(*(co-origin),1)
    o=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(o);o.data.materials.append(material)
    if parent:o.parent=parent
    return o
def bar(name,a,b,r,material,parent=None):
    d=Vector(b)-Vector(a);mid=(Vector(a)+Vector(b))*.5
    o=cyl(name,mid,r,d.length,material,parent)
    o.rotation_euler=d.to_track_quat('Z','Y').to_euler();return o
def torus(name,pos,major,minor,material,parent=None,axis='X',segments=64):
    bpy.ops.mesh.primitive_torus_add(major_segments=segments,minor_segments=12,location=pos,major_radius=major,minor_radius=minor)
    o=bpy.context.object
    if axis=='X':o.rotation_euler.y=math.pi/2
    if axis=='Y':o.rotation_euler.x=math.pi/2
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    return finish(o,name,pos,material,parent,0,True)
def surface(name,verts,faces,material,parent=None,solid=.004,bevel=0):
    origin=ORIGIN[parent.name] if parent else Vector((0,0,0));mesh=bpy.data.meshes.new(name);mesh.from_pydata([Vector(v)-origin for v in verts],[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
    if parent:o.parent=parent
    mesh.materials.append(material)
    uv=mesh.uv_layers.new(name='UVMap')
    for loop in mesh.loops:
        v=mesh.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(v.y*2+v.x,v.z*2+v.x*.25)
    for p in mesh.polygons:p.use_smooth=True
    if solid:
        mod=o.modifiers.new('Real sheet thickness','SOLIDIFY');mod.thickness=solid
    if bevel:
        mod=o.modifiers.new('Pressed metal edge','BEVEL');mod.width=bevel;mod.segments=3
        o.modifiers.new('Corner normals','WEIGHTED_NORMAL')
    return o
def panel(name,x,coords,material,parent=None,thickness=.024):
    return surface(name,[(x,y,z)for y,z in coords],[tuple(range(len(coords)))],material,parent,thickness,.006)
def bolt(name,p,parent,axis='X',r=.009):return cyl(name,p,r,.012,boltmat,parent,axis,6)
def text(name,words,pos,size,material,parent,rotation=(math.pi/2,0,0)):
    cu=bpy.data.curves.new(name,'FONT');cu.body=words;cu.size=size;cu.extrude=.0003;cu.align_x='CENTER'
    o=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(o);o.data.materials.append(material);o.rotation_euler=rotation;o.parent=parent;o.location=Vector(pos)-ORIGIN[parent.name];return o

def tape(name,points,width,material,parent):
    pts,closed=rounded_path(points,.025);vs=[];fs=[]
    for i,p in enumerate(pts):
        before=pts[(i-1)%len(pts)];after=pts[(i+1)%len(pts)]
        d=(after-before).normalized();normal=Vector((0,-d.z,d.y))*width/2
        vs += [p-normal,p+normal]
    for i in range(len(pts) if closed else len(pts)-1):
        j=(i+1)%len(pts);fs.append((2*i,2*j,2*j+1,2*i+1))
    return surface(name,vs,fs,material,parent,.0012)

def rounded_rectangle(x0,x1,z0,z1,r):
    result=[]
    for x,z,start in [(x1-r,z0+r,-math.pi/2),(x1-r,z1-r,0),(x0+r,z1-r,math.pi/2),(x0+r,z0+r,math.pi)]:
        for a in np.linspace(start,start+math.pi/2,9):result.append((x+r*math.cos(a),z+r*math.sin(a)))
    return result

def wind_plane(x,z):return (x,.28-(z-1.28)*.2,z)
def wind_ring(name,outer,inner,material,parent,thickness):
    vs=[wind_plane(x,z)for x,z in outer+inner];n=len(outer)
    faces=[(i+n,(i+1)%n+n,(i+1)%n,i)for i in range(n)]
    return surface(name,vs,faces,material,parent,thickness,.002)

RIM_TEMPLATE=None
def vented_rim(name,pos,parent):
    global RIM_TEMPLATE
    if RIM_TEMPLATE is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=.196,depth=.012)
        disc=bpy.context.object;disc.rotation_euler.y=math.pi/2
        bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
        for i in range(6):
            if i==5:cy,cz,rr=0,0,.049
            else:a=i*math.tau/5;cy,cz,rr=.132*math.sin(a),.132*math.cos(a),.026
            bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=rr,depth=.08,location=(0,cy,cz))
            cutter=bpy.context.object;cutter.rotation_euler.y=math.pi/2
            mod=disc.modifiers.new('Real stamped wheel opening','BOOLEAN');mod.operation='DIFFERENCE';mod.solver='EXACT';mod.object=cutter
            bpy.context.view_layer.objects.active=disc;bpy.ops.object.modifier_apply(modifier=mod.name)
            bpy.data.objects.remove(cutter,do_unlink=True)
        RIM_TEMPLATE=disc.data.copy();bpy.data.objects.remove(disc,do_unlink=True)
    o=bpy.data.objects.new(name,RIM_TEMPLATE.copy());bpy.context.collection.objects.link(o)
    return finish(o,name,pos,cream,parent,.002,False)

root=empty('MonsoonJeep',asset='vehicle.monsoon-jeep',credit='Original procedural model authored for this project',wheel_radius=.367,wheelbase=2.032,track=1.30)
body=empty('body',parent=root)
# Separate ladder chassis, riveted crossmembers, fuel tank and running boards.
for s in [-1,1]:
    box('chassis_rail_'+str(s),(s*.42,-.02,.43),(.075,2.92,.13),steel,body,.012)
    for y in [-1.25,-.6,.2,.85,1.35]:bolt('chassis_rivet',(s*.464,y,.44),body)
    box('side_step',(s*.77,-.15,.49),(.28,.73,.045),steel,body,.015)
    for y in np.linspace(-.46,.15,8):box('step_grip',(s*.77,float(y),.518),(.22,.012,.012),black,body,.002)
for y in [-1.34,-.48,.42,1.3]:box('chassis_crossmember',(0,y,.43),(.88,.065,.09),steel,body,.008)
box('fuel_tank',(0,-.83,.445),(.66,.66,.19),steel,body,.035)
for x in [-.22,.22]:box('fuel_tank_strap',(x,-.83,.338),(.035,.68,.018),chrome,body,.002)
# Tub and visibly rolled top lips.
box('tub_floor',(0,-.61,.64),(1.4,1.94,.048),paint,body,.012)
for s in [-1,1]:
    coords=[(-1.58,.64),(-1.369,.64)]
    for a in np.linspace(2.47,.67,18):coords.append((-1.016+.44*math.cos(a),.367+.44*math.sin(a)))
    coords += [(-.54,.64),(-.54,1.15),(-1.58,1.15)]
    panel('tub_quarter_'+str(s),s*.72,coords,paint,body)
    tube('tub_rolled_lip',[(s*.72,-1.58,1.15),(s*.72,-1.06,1.15),(s*.72,-.54,1.15)],.018,paint,body)
    box('inner_wheel_box',(s*.57,-1.04,.89),(.29,.9,.045),paint,body,.025)
    box('lower_sill',(s*.72,-.12,.66),(.045,.85,.12),paint,body,.012)
    for y in [-1.5,-1.35,-.67]:bolt('tub_bolt',(s*.739,y,.96),body)
    tube('quarter_panel_seam',[(s*.739,-1.54,.85),(s*.739,-1.54,1.08)],.002,edge,body)
# Firewall, high bonnet cowl and dashboard.
box('firewall',(0,.3,.94),(1.35,.045,.58),paint,body,.025)
box('cowl_top',(0,.22,1.245),(1.37,.29,.07),paint,body,.027)
box('dashboard',(0,.19,1.15),(1.32,.055,.23),paint,body,.012)
for s in [-1,1]:
    box('cowl_cheek',(s*.67,.19,.99),(.045,.29,.46),paint,body,.018)
# Front fenders, their downward lips, pressed braces and side ventilation.
for s in [-1,1]:
    box('flat_fender',(s*.64,.98,.865),(.36,1.24,.035),paint,body,.022)
    box('fender_lip',(s*.808,.98,.82),(.025,1.21,.09),paint,body,.014)
    panel('engine_bay_side',s*.49,[(.34,.86),(1.43,.86),(1.43,1.22),(.34,1.22)],paint,body,.018)
    tube('fender_brace',[(s*.43,.47,.72),(s*.69,.74,.825),(s*.79,1.21,.838)],.012,steel,body)
    for y in [.5,1.25]:bolt('fender_fastener',(s*.65,y,.888),body,'Z')
# Grille has actual empty slots, separate pressed bars, inset radiator fins.
box('grille_bottom',(0,1.47,.64),(1.19,.05,.16),paint,body,.02)
box('grille_top',(0,1.47,1.235),(1.19,.05,.09),paint,body,.022)
for s in [-1,1]:box('grille_lamp_cheek',(s*.47,1.47,.95),(.25,.05,.54),paint,body,.025)
for x in np.linspace(-.3,.3,8):box('grille_vertical_rib',(float(x),1.48,.94),(.035,.055,.51),paint,body,.017)
box('radiator',(0,1.345,.96),(.72,.10,.47),steel,body,.025)
for x in np.linspace(-.32,.32,28):box('radiator_fins',(float(x),1.405,.94),(.007,.018,.38),alloy,body,.001)
for z in [.8,.93,1.06]:box('radiator_cross_strip',(0,1.418,z),(.69,.014,.008),black,body,.001)
# Round fluted headlamps, hardware, turn signals, bumper and tow loops.
for s in [-1,1]:
    torus('headlamp_rim',(s*.475,1.515,1.015),.104,.012,chrome,body,'Y')
    cyl('headlamp_lens_'+('left'if s<0 else'right'),(s*.475,1.515,1.015),.096,.018,lamp,body,'Y',64)
    for x in np.linspace(-.075,.075,9):
        h=math.sqrt(max(0,.09**2-x*x));bar('lens_fluting',(s*.475+float(x),1.529,1.015-h),(s*.475+float(x),1.529,1.015+h),.0018,chrome,body)
    cyl('indicator_front_'+('left'if s<0 else'right'),(s*.49,1.516,.78),.035,.016,amber,body,'Y')
    for z in [.78,1.16]:bolt('grille_screw',(s*.58,1.506,z),body,'Y',.007)
box('front_bumper',(0,1.67,.53),(1.68,.13,.11),steel,body,.018)
for s in [-1,1]:
    box('bumper_mount',(s*.41,1.51,.49),(.095,.28,.12),steel,body,.008)
    box('tow_shackle_mount',(s*.52,1.742,.54),(.09,.04,.06),steel,body,.008)
    torus('tow_shackle',(s*.52,1.755,.49),.047,.012,steel,body,'Y',32)
    bolt('bumper_bolt',(s*.66,1.744,.54),body,'Y',.012)
# Bonnet rear hinge; the shell, inner ribbing and side latches are separate.
bonnet=empty('bonnet',(0,.36,1.25),body,open=1.12,motion='hinge-x')
verts=[];faces=[]
for i in range(21):
    y=.35+i*(1.17/20)
    for j in range(17):
        x=-.55+j*1.1/16;z=1.265+.028*(1-(x/.55)**2)+.005*math.cos(y*2)
        verts.append((x,y,z))
for i in range(20):
    for j in range(16):k=i*17+j;faces.append((k,k+1,k+18,k+17))
surface('bonnet_steel_skin',verts,faces,paint,bonnet,.018,.008)
for x in [-.48,.48]:box('bonnet_inner_lip',(x,.93,1.246),(.024,1.08,.035),paint,bonnet,.005)
for y in [.51,1.26]:box('bonnet_inner_rib',(0,y,1.235),(.93,.045,.03),paint,bonnet,.008)
for x in [-.36,.36]:
    cyl('bonnet_hinge',(x,.36,1.263),.018,.13,chrome,body,'X')
    for y in [.51,1.25]:cyl('bonnet_buffer',(x,y,1.232),.018,.025,black,body)
for s in [-1,1]:
    box('bonnet_latch_base',(s*.568,.58,1.055),(.018,.065,.06),chrome,body,.005)
    bar('bonnet_latch',(s*.57,.58,1.06),(s*.57,.58,1.22),.01,black,body)
    torus('latch_ring',(s*.57,.58,1.2),.019,.005,chrome,body,'X',24)
# Engine bay, block, rocker cover, manifold, mechanical pump, alternator and wiring.
engine=empty('engine_assembly',(0,.8,.83),body)
box('diesel_cast_block',(0,.81,.82),(.39,.65,.36),enginepaint,engine,.045)
box('rocker_cover',(0,.79,1.035),(.29,.59,.13),alloy,engine,.05)
for y in [.57,.73,.9,1.05]:
    bolt('rocker_cover_bolt',(0,y,1.11),engine,'Z',.012)
    cyl('injector',( -.175,y,.99),.018,.07,chrome,engine)
    tube('injector_high_pressure_pipe',[(-.175,y,1.025),(-.23,y,1.09),(-.26,.62,.98)],.003,copper,engine)
box('injection_pump',(-.26,.65,.91),(.12,.28,.16),alloy,engine,.014)
cyl('oil_filler',(0,.63,1.127),.037,.028,black,engine)
for y in [.54,.7,.86,1.02]:tube('exhaust_header',[(.185,y,.93),(.28,y,.88),(.31,.83,.73)],.018,rust,engine)
tube('exhaust_pipe',[(.31,.83,.73),(.48,.25,.39),(.50,-.40,.30),(.50,-.79,.30),(.50,-1.02,.52),(.50,-1.36,.39),(.57,-1.53,.29),(.80,-1.53,.29)],.022,steel,body)
cyl('exhaust_muffler',(.50,-.57,.30),.06,.48,steel,body,'Y')
for y in [-.33,-.81]:torus('muffler_end_seam',(.50,y,.30),.061,.004,steel,body,'Y',32)
for i,y in enumerate([-.38,-.77]):
    mount=empty('exhaust_hanger_'+str(i),(.5,y,.43),body)
    bar('exhaust_hanger_bracket',(.44,y,.45),(.50,y,.38),.009,steel,mount)
    torus('exhaust_rubber_isolator',(.50,y,.36),.025,.009,black,mount,'X',24)
    bar('exhaust_hanger_pin',(.50,y,.35),(.50,y,.31),.006,chrome,mount)
empty('exhaust_tip',(.80,-1.53,.29),body,direction='right-side')
torus('side_exhaust_outlet',(.80,-1.53,.29),.022,.003,rust,body,'X',40)
box('starter_motor',(-.24,.47,.72),(.12,.24,.12),steel,engine,.04)
alt=cyl('alternator',(.29,1.05,.87),.082,.14,alloy,engine,'Y')
for y in [1.0,1.03,1.06,1.09]:torus('alternator_cooling',(.29,y,.87),.073,.004,steel,engine,'Y',32)
fan=empty('fan',(0,1.2,.96),engine)
cyl('fan_hub',(0,1.2,.96),.035,.06,alloy,fan,'Y')
for i in range(6):
    a=i*math.tau/6;o=box('fan_blade',(math.cos(a)*.115,1.2,.96+math.sin(a)*.115),(.18,.025,.055),black,fan,.012);o.rotation_euler.y=-a
for x,z,r in [(0,.76,.07),(.29,.87,.044),(0,.99,.055)]:cyl('belt_pulley',(x,1.14,z),r,.023,steel,engine,'Y')
tube('fan_belt',[(0,1.163,.69),(.3,1.163,.83),(.31,1.163,.91),(.03,1.163,1.04),(-.055,1.163,1.01),(-.07,1.163,.76),(0,1.163,.69)],.012,black,engine)
tube('upper_radiator_hose',[(0,1.31,1.14),(.04,1.19,1.17),(.08,1.02,1.08)],.032,black,engine)
tube('lower_radiator_hose',[(.26,1.3,.76),(.22,1.12,.67),(.16,.88,.71)],.028,black,engine)
for p in [(0,1.29,1.14),(.08,1.02,1.08)]:torus('hose_clamp',p,.034,.003,chrome,engine,'Y',32)
cyl('radiator_cap',(.1,1.33,1.225),.023,.018,chrome,body)
cyl('air_filter',(-.33,.99,1.0),.12,.21,steel,body)
cyl('air_filter_lid',(-.33,.99,1.115),.127,.018,chrome,body)
tube('air_intake_hose',[(-.33,.99,1.08),(-.29,.89,1.16),(-.06,.8,1.15),(0,.8,1.09)],.035,black,body)
battery=empty('battery',(.35,.48,.98),body)
box('battery_case',(.35,.48,.98),(.235,.30,.21),battery_mat,battery,.017)
box('battery_cover',(.35,.48,1.092),(.25,.31,.02),black,battery,.007)
for y in [.39,.45,.51,.57]:cyl('battery_cell_cap',(.35,y,1.109),.013,.015,black,battery)
cyl('battery_positive',(.42,.38,1.12),.016,.025,copper,battery)
cyl('battery_negative',(.28,.58,1.12),.016,.025,chrome,battery)
box('battery_hold_down',(.35,.48,1.122),(.018,.31,.016),steel,battery,.003)
text('battery_label','12V',(.35,.319,1.0),.046,labelmat,battery)
tube('positive_cable',[(.42,.38,1.13),(.44,.35,1.06),(.43,.34,.83),(-.24,.47,.76)],.011,wire_red,body)
tube('negative_cable',[(.28,.58,1.13),(.27,.57,1.06),(.32,.31,.84),(.42,.25,.7)],.009,black,body)
loom=empty('wiring_loom',parent=body)
tube('main_wiring_loom',[(.43,.34,1.05),(.43,.64,1.11),(.43,1.23,.98),(.42,1.36,1.0),(-.42,1.36,1.0)],.009,black,loom)
for i in range(5):tube('firewall_wire',[(.45,.3,.99+i*.02),(.1+i*.05,.28,1.03),(-.13,.25,1.07+i*.013)],.0025,wire_yellow if i%2 else wire_red,loom)
for y in [.52,.77,1.01,1.25]:box('loom_clip',(.43,y,1.11),(.025,.018,.023),chrome,loom,.003)
tube('fuel_line',[(-.2,-.8,.51),(-.31,-.1,.61),(-.34,.4,.77),(-.28,.62,.9)],.006,copper,body)
box('brake_master_cylinder',(.38,.32,.94),(.17,.1,.075),alloy,body,.018)
tube('brake_pipe',[(.38,.3,.94),(.48,.24,.75),(.43,.22,.48),(.43,1.01,.42)],.003,copper,body)
# Cabin, stitched seats, cushions, seat bases and utilitarian grab rails.
for s in [-1,1]:
    x=s*.37
    for yy in [-.56,-.06]:bar('seat_leg',(x-.12,yy,.66),(x-.12,yy,.81),.016,steel,body);bar('seat_leg',(x+.12,yy,.66),(x+.12,yy,.81),.016,steel,body)
    box('front_seat_cushion',(x,-.30,.85),(.49,.52,.13),seatmat,body,.06)
    back=box('front_seat_back',(x,-.57,1.12),(.49,.13,.51),seatmat,body,.065);back.rotation_euler.x=-.1
    for yy in [-.48,-.12]:tube('seat_stitched_seam',[(x-.175,yy,.916),(x,yy,.916),(x+.175,yy,.916)],.0008,thread,body)
    for xx in [-.15,.15]:tube('seat_back_stitch',[(x+xx,-.57+.0661*math.cos(-.1)-zz*math.sin(-.1),1.12+.0661*math.sin(-.1)+zz*math.cos(-.1))for zz in [-.19,0,.20]],.0008,thread,body)
    box('rear_bench',(s*.54,-1.07,1.0),(.3,.77,.12),seatmat,body,.045)
    for yy in [-.78,-1.35]:box('bench_support_bracket',(s*.54,yy,.925),(.16,.08,.04),steel,body,.005)
    tube('rear_grab_rail',[(s*.69,-.67,1.15),(s*.69,-.67,1.23),(s*.69,-1.47,1.23),(s*.69,-1.47,1.15)],.014,steel,body)
    for end,yy in [('front',-.67),('rear',-1.47)]:
        mount=empty('grab_rail_mount_'+('left'if s<0 else'right')+'_'+end,(s*.69,yy,1.15),body)
        box('grab_rail_foot',(s*.69,yy,1.15),(.065,.065,.014),steel,mount,.006)
        for dx in [-.023,.023]:bolt('grab_rail_mount_bolt',(s*.69+dx,yy,1.162),mount,'Z',.006)
box('transmission_tunnel',(0,-.1,.72),(.35,.86,.17),paint,body,.055)
# Steering column, articulated steering wheel and actual dashboard controls.
bar('steering_column',(.37,.23,1.02),(.37,.04,1.27),.023,steel,body)
wheel=empty('steering_wheel',(.37,.04,1.27),body)
torus('steering_rim',(.37,.04,1.27),.2039,.012,black,wheel,'Z')
for a in [0,math.tau/3,2*math.tau/3]:bar('steering_spoke',(.37,.04,1.27),(.37+math.cos(a)*.194,.04+math.sin(a)*.194,1.27),.008,chrome,wheel)
cyl('steering_horn_button',(.37,.04,1.289),.025,.012,black,wheel)
wheel.rotation_euler.x=.65
speedo=empty('speedometer_dial',(0,.148,1.18),body)
for x,r in [(0,.067),(-.17,.036),(.17,.036)]:
    torus('dashboard_gauge_bezel',(x,.15,1.18),r,.006,chrome,body,'Y',48)
    cyl('dashboard_gauge_face',(x,.145,1.18),r-.004,.006,black,body,'Y',48)
for x in [-.29,-.23,.24,.30]:cyl('dashboard_knob',(x,.139,1.10),.012,.033,black,body,'Y')
for x in [-.105,.105]:cyl('dashboard_warning_lamp',(x,.135,1.09),.009,.01,red if x<0 else amber,body,'Y',24)
key=empty('ignition_key',(.27,.126,1.13),body)
box('key_blade',(.27,.1,1.13),(.009,.06,.006),chrome,key,.002)
box('key_bow',(.27,.066,1.13),(.025,.023,.006),black,key,.005)
torus('key_ring',(.27,.045,1.116),.016,.0017,chrome,key,'X',32)
text('dashboard_plate','DIESEL  •  4 WHEEL DRIVE',(-.36,.142,1.19),.018,labelmat,body)
tube('passenger_grab_handle',[(-.48,.17,1.08),(-.48,.07,1.08),(-.19,.07,1.08),(-.19,.17,1.08)],.010,black,body)
for x in [-.48,-.19]:box('passenger_handle_mount',(x,.156,1.08),(.045,.02,.045),chrome,body,.005)
for name,x,y,h in [('gear_lever',.04,-.1,.34),('transfer_lever',.18,.02,.22)]:
    p=empty(name,(x,y,.8),body)
    torus(name+'_gaiter',(x,y,.81),.037,.012,black,p,'Z',32)
    tube(name+'_rod',[(x,y,.82),(x,y+.03,.82+h*.7),(x,y-.02,.82+h)],.009,chrome,p)
    sphere(name+'_knob',(x,y-.02,.82+h),(.032,.032,.03),black,p)
handbrake=empty('handbrake',(-.1,.1,1.1),body)
bar('handbrake_stem',(-.1,.1,1.1),(-.1,-.02,1.1),.009,chrome,handbrake)
cyl('handbrake_grip',(-.1,-.04,1.1),.016,.06,black,handbrake,'Y')
for name,x in [('clutch_pedal',.19),('brake_pedal',.35),('accelerator',.50)]:
    p=empty(name,(x,.27,.94),body);bar(name+'_arm',(x,.27,.94),(x,.11,.72),.008,steel,p);box(name+'_rubber',(x,.095,.715),(.085,.075,.018),black,p,.008)
# Folding windscreen frame with real transparent panes and rubber seals.
screen=empty('windscreen',(0,.28,1.28),body,fold=-1.45,motion='hinge-x')
outer=rounded_rectangle(-.71,.71,1.265,1.915,.055)
inner=rounded_rectangle(-.657,.657,1.328,1.858,.035)
wind_ring('windscreen_frame',outer,inner,paint,screen,.060)
seal_outer=rounded_rectangle(-.662,.662,1.323,1.863,.038)
seal_inner=rounded_rectangle(-.651,.651,1.334,1.852,.031)
wind_ring('windscreen_glazing_seal',seal_outer,seal_inner,black,screen,.004)
pane=rounded_rectangle(-.653,.653,1.331,1.855,.032)
surface('windscreen_pane',[wind_plane(x,z)for x,z in pane],[tuple(range(len(pane)))],glass,screen,.004)
for s in [-1,1]:
    cyl('windscreen_lower_hinge',(s*.59,.28,1.28),.018,.12,chrome,body,'X')
    p=empty('wiper_'+('left'if s<0 else'right'),(s*.27,.292,1.32),screen)
    bar('wiper_arm',(s*.27,.295,1.30),(s*.19,.225,1.65),.004,chrome,p)
    bar('wiper_blade',(s*.19,.255,1.515),(s*.19,.203,1.775),.006,black,p)
    tube('mirror_arm',[(s*.7,.26,1.31),(s*.87,.26,1.38),(s*.94,.23,1.52)],.009,chrome,body)
    mirror=empty('side_mirror_'+('left'if s<0 else'right'),(s*.94,.23,1.52),body)
    sphere('mirror_housing',(s*.94,.23,1.52),(.075,.024,.075),black,mirror)
    cyl('mirror_glass_'+('left'if s<0 else'right'),(s*.94,.205,1.52),.066,.004,chrome,mirror,'Y',48)
# Two framed soft doors: complete perimeter, a real open window aperture, stitched padutha and flexible clear inserts.
for s,side in [(-1,'left'),(1,'right')]:
    x=s*.75;door=empty('door_'+side,(x,.24,.72),body,open=s*1.25,motion='hinge-y')
    outline=[(.24,.69),(-.53,.69),(-.62,1.15),(-.62,1.88),(.13,1.88),(.24,1.3),(.24,.69)]
    tube('soft_door_frame_'+side,[(x,y,z)for y,z in outline],.007,steel,door)
    panel('door_canvas_lower_'+side,x,[(.24,.7),(-.53,.7),(-.62,1.15),(-.62,1.34),(.24,1.34)],canvas,door,.005)
    # Four binding pieces surround the see-through upper window.
    panel('door_canvas_rear_'+side,x,[(-.62,1.34),(-.55,1.34),(-.55,1.82),(-.62,1.88)],canvas,door,.005)
    panel('door_canvas_top_'+side,x,[(-.62,1.88),(.13,1.88),(.14,1.81),(-.55,1.81)],canvas,door,.005)
    panel('door_canvas_front_'+side,x,[(.14,1.81),(.24,1.3),(.18,1.34),(.08,1.81)],canvas,door,.005)
    panel('door_vinyl_window_'+side,x,[(-.55,1.35),(.18,1.35),(.08,1.81),(-.55,1.81)],vinylglass,door,.003)
    tape('door_binding_'+side,[(x+s*.008,y,z)for y,z in outline],.026,seam,door)
    for yy in np.linspace(-.52,.18,26):bar('door_stitch',(x+s*.014,float(yy),1.31),(x+s*.014,float(yy)+.009,1.31),.0006,thread,door)
    for z in [.81,1.15]:cyl('door_hinge',(x,.25,z),.018,.075,chrome,body)
    bar('door_latch',(x+s*.02,-.49,1.16),(x+s*.02,-.41,1.16),.008,chrome,door)
# Hood bows, curved roof canvas with analytic sag supported by actual bows.
hoodframe=empty('hood_frame',parent=body)
for y in [-.67,-1.51]:
    tube('hood_bow',[(-.69,y,1.14),(-.69,y,1.78),(-.61,y,1.905),(0,y,1.925),(.61,y,1.905),(.69,y,1.78),(.69,y,1.14)],.014,steel,hoodframe)
for s in [-1,1]:
    bar('hood_longitudinal_rail',(s*.60,.16,1.91),(s*.60,-1.51,1.91),.012,steel,hoodframe)
    for yy in [-.67,-1.51]:
        box('hood_bow_socket',(s*.69,yy,1.142),(.07,.075,.035),steel,body,.006)
        for dx in [-.024,.024]:bolt('hood_bow_socket_bolt',(s*.69+dx,yy,1.164),body,'Z',.006)
verts=[];faces=[]
for i in range(49):
    y=.18-i*1.76/48
    for j in range(33):
        x=-.76+j*1.52/32
        roof=1.94-.035*(abs(x)/.76)**6
        sag=.012*math.sin(math.pi*(y+.67)/.8)**2
        fold=.0035*math.sin(x*53+y*13)*(abs(x)/.76)**4
        verts.append((x,y,roof-sag+fold))
for i in range(48):
    for j in range(32):k=i*33+j;faces.append((k,k+1,k+34,k+33))
surface('canvas_roof',verts,faces,canvas,body,.006)
for s in [-1,1]:tube('roof_sewn_binding',[(s*.76,float(y),1.902-.012*math.sin(math.pi*(y+.67)/.8)**2)for y in np.linspace(.18,-1.58,40)],.012,seam,body)
# Rain sheets: separate upper/lower cloth sections around the translucent window, plus sewn frames, snaps, rolled alternatives.
for s,side in [(-1,'left'),(1,'right')]:
    x=s*.755;curtain=empty('curtain_'+side,(x,-.65,1.905),body)
    panel('rain_sheet_lower_'+side,x,[(-.65,1.14),(-1.58,1.14),(-1.58,1.35),(-.65,1.35)],canvas,curtain,.005)
    panel('rain_sheet_upper_'+side,x,[(-.65,1.82),(-1.58,1.82),(-1.58,1.905),(-.65,1.905)],canvas,curtain,.005)
    for y in [-.65,-1.58]:panel('rain_sheet_edge_'+side,x,[(y-.025,1.34),(y+.025,1.34),(y+.025,1.83),(y-.025,1.83)],canvas,curtain,.005)
    panel('rain_sheet_window_'+side,x,[(-.69,1.35),(-1.54,1.35),(-1.54,1.82),(-.69,1.82)],vinylglass,curtain,.003)
    tube('rain_sheet_window_binding_'+side,[(x+s*.005,-.69,1.35),(x+s*.005,-1.54,1.35),(x+s*.005,-1.54,1.82),(x+s*.005,-.69,1.82),(x+s*.005,-.69,1.35)],.009,seam,curtain)
    for y in np.linspace(-.72,-1.53,7):cyl('rain_sheet_press_stud',(x+s*.012,float(y),1.16),.008,.009,chrome,curtain,'X',16)
    roll=empty('curtain_roll_'+side,(x,-1.11,1.855),body)
    cyl('rolled_padutha_'+side,(x,-1.11,1.855),.045,.94,canvas,roll,'Y',48)
    for y in [-.83,-1.4]:torus('padutha_retaining_strap',(x,y,1.855),.047,.005,seam,roll,'Y',32)
rear=empty('curtain_rear',(0,-1.59,1.905),body)
box('rear_sheet_bottom',(0,-1.59,1.23),(1.48,.009,.18),canvas,rear,.015)
box('rear_sheet_top',(0,-1.59,1.85),(1.48,.009,.11),canvas,rear,.015)
for x in [-.69,.69]:box('rear_sheet_edge',(x,-1.59,1.56),(.10,.009,.63),canvas,rear,.012)
box('rear_clear_window',(0,-1.59,1.56),(1.25,.006,.47),vinylglass,rear,.025)
rearroll=empty('curtain_roll_rear',(0,-1.6,1.855),body)
cyl('rear_rolled_padutha',(0,-1.6,1.855),.045,1.46,canvas,rearroll,'X',48)
for x in [-.5,.5]:torus('rear_roll_retaining_strap',(x,-1.6,1.855),.047,.005,seam,rearroll,'X',32)
# Rear gate and spare, fuel filler, rear lamps, tailgate chains.
gate=empty('tailgate',(-.535,-1.59,.76),body,open=-1.45,motion='hinge-y')
box('tailgate_panel',(0,-1.59,.94),(1.35,.035,.39),paint,gate,.022)
for z in [.81,1.08]:box('tailgate_pressed_rib',(0,-1.615,z),(1.17,.024,.025),paint,gate,.012)
for z in [.81,1.06]:cyl('tailgate_hinge',(-.69,-1.61,z),.018,.09,chrome,body)
bar('tailgate_latch',(.53,-1.63,1.06),(.62,-1.63,1.06),.008,chrome,gate)
for s in [-1,1]:
    box('tail_lamp_'+('left'if s<0 else'right'),(s*.66,-1.635,.82),(.11,.035,.10),red,body,.018)
    box('rear_reflector',(s*.64,-1.635,1.08),(.07,.012,.04),red,body,.008)
box('rear_bumper',(0,-1.74,.49),(1.57,.12,.12),steel,body,.018)
box('rear_number_plate',(-.4,-1.81,.65),(.33,.012,.11),labelmat,body,.004)
text('rear_plate_letters','KLK  1980',(-.4,-1.82,.625),.046,black,body,rotation=(math.pi/2,0,0))
box('front_number_plate',(0,1.748,.57),(.42,.012,.11),labelmat,body,.004)
text('front_plate_letters','KLK  1980',(0,1.758,.547),.054,black,body,rotation=(math.pi/2,0,math.pi))
filler=empty('fuel_filler',(-.744,-1.39,.98),body)
torus('filler_neck_lip',(-.757,-1.39,.98),.045,.006,chrome,filler,'X',48)
cyl('filler_throat',(-.746,-1.39,.98),.040,.006,black,filler,'X',48)
tube('fuel_filler_neck',[(-.715,-1.39,.98),(-.52,-1.35,.81),(-.32,-1.08,.58),(-.23,-.92,.535)],.034,steel,body)
cap=empty('fuel_cap',(-.782,-1.39,.98),body,open=1.2,motion='twist-x')
cyl('fuel_cap_cover',(-.782,-1.39,.98),.044,.022,black,cap,'X',48)
for z in [-.017,.017]:bar('fuel_cap_grip',(-.798,-1.415,.98+z),(-.798,-1.365,.98+z),.004,chrome,cap)
text('fuel_cap_diesel_mark','D',(-.798,-1.39,.972),.022,labelmat,cap,rotation=(math.pi/2,0,-math.pi/2))
# Axles, open differential housings, propshafts, transfer and drums.
box('gearbox',(0,.17,.56),(.26,.44,.27),alloy,body,.04)
box('transfer_case',(.12,-.14,.48),(.3,.27,.23),steel,body,.035)
for name,y in [('front',1.016),('rear',-1.016)]:
    axle=empty(name+'_axle',(0,y,.367),root)
    cyl(name+'_axle_tube',(0,y,.367),.044,1.33,steel,axle,'X')
    sphere(name+'_differential',(.10,y,.367),(.145,.15,.14),steel,axle)
    cyl(name+'_diff_cover',(.1,y-.13,.367),.118,.02,steel,axle,'Y',32)
    for a in np.linspace(0,math.tau,10,endpoint=False):bolt('differential_cover_bolt',(.1+.10*math.cos(a),y-.148,.367+.10*math.sin(a)),axle,'Y',.008)
    for s,side in [(-1,'left'),(1,'right')]:
        cyl('brake_drum',(s*.62,y,.367),.14,.12,steel,axle,'X')
        # Leaf pack pivot and each individual steel leaf with real camber.
        leaf=empty('leaf_'+name+'_'+side,(s*.42,y,.43),root)
        empty('leaf_mount_'+name+'_'+side+'_front',(s*.42,y+.43,.495),body)
        empty('leaf_mount_'+name+'_'+side+'_rear',(s*.42,y-.43,.495),body)
        for k in range(5):
            length=.91-k*.11;points=[]
            for t in np.linspace(-1,1,17):points.append((s*.42,y+float(t)*length/2,.43+k*.008+.065*float(t)**2))
            tube('leaf_pack_strip',points,.0085,steel,leaf)
        for dy in [-.43,.43]:
            box('spring_hanger',(s*.42,y+dy,.52),(.08,.055,.14),steel,body,.008)
            cyl('spring_eye',(s*.42,y+dy,.50),.026,.07,steel,leaf,'X',32)
        for dy in [-.055,.055]:tube('axle_U_bolt',[(s*.42-.035,y+dy,.48),(s*.42-.035,y+dy,.31),(s*.42+.035,y+dy,.31),(s*.42+.035,y+dy,.48)],.006,chrome,axle)
        empty('shock_top_'+name+'_'+side,(s*.48,y-.17,.69),body)
        empty('shock_bottom_'+name+'_'+side,(s*.55,y+.08,.38),axle)
        upper=empty('shock_upper_'+name+'_'+side,(s*.48,y-.17,.69),body)
        bar('shock_absorber_body',(s*.48,y-.17,.69),(s*.52,y-.03,.51),.025,black,upper)
        lower=empty('shock_lower_'+name+'_'+side,(s*.55,y+.08,.38),axle)
        bar('shock_chrome_rod',(s*.55,y+.08,.38),(s*.51,y-.07,.57),.011,chrome,lower)
        if name=='front':
            steer=empty('steer_'+side,(s*.65,y,.367),axle)
            cyl('kingpin',(s*.60,y,.367),.035,.15,steel,steer)
        else:steer=axle
        w=empty(name+'_'+side+'_wheel',(s*.65,y,.367),steer,motion='spin-x')
        # Detailed cross-ply profile: revolved tread carcass with rounded shoulder, then individual chevron lugs.
        profile=[(-.078,.203),(-.083,.225),(-.092,.265),(-.094,.305),(-.083,.338),(-.064,.351),(-.03,.356),(.03,.356),(.064,.351),(.083,.338),(.094,.305),(.092,.265),(.083,.225),(.078,.203)]
        vs=[];fs=[];seg=96
        for xx,rr in profile:
            for i in range(seg):a=i*math.tau/seg;vs.append((s*.65+xx,y+rr*math.sin(a),.367+rr*math.cos(a)))
        for j in range(len(profile)-1):
            for i in range(seg):a=j*seg+i;b=j*seg+(i+1)%seg;fs.append((a,b,b+seg,a+seg))
        surface(name+'_'+side+'_tyre',vs,fs,black,w,0)
        for i in range(48):
            for row,xx in enumerate([-.065,-.022,.022,.065]):
                a=(i+(.5 if row%2 else 0))*math.tau/48
                rr=.359 if abs(xx)<.05 else .355
                o=box('utility_tread_block',(s*.65+xx,y+rr*math.sin(a),.367+rr*math.cos(a)),(.032,.036,.014),treadmat,w,.003)
                o.rotation_euler=(Euler((-a,0,0)).to_matrix()@Matrix.Rotation(.28 if xx>0 else -.28,3,'Z')).to_euler()
        for out in [-1,1]:
            torus('tyre_sidewall_rib',(s*.65+out*.094,y,.367),.287,.002,treadmat,w,'X',72)
            torus('tyre_bead',(s*.65+out*.078,y,.367),.206,.010,black,w,'X',72)
        barrel=[(-.08,.194),(-.08,.210),(-.067,.210),(-.057,.202),(.057,.202),(.067,.210),(.08,.210),(.08,.194)]
        vs=[];fs=[]
        for xx,rr in barrel:
            for i in range(seg):a=i*math.tau/seg;vs.append((s*.65+xx,y+rr*math.sin(a),.367+rr*math.cos(a)))
        for j in range(len(barrel)):
            for i in range(seg):a=j*seg+i;b=j*seg+(i+1)%seg;k=(j+1)%len(barrel)*seg;fs.append((a,b,k+(i+1)%seg,k+i))
        surface('hollow_steel_rim_barrel',vs,fs,cream,w,0)
        for out in [-1,1]:torus('rim_rolled_flange',(s*.65+out*.081,y,.367),.207,.006,cream,w,'X',72)
        vented_rim('stamped_vented_wheel_disc',(s*.65+s*.037,y,.367),w)
        cyl('rim_hat',(s*.65+s*.062,y,.367),.085,.046,cream,w,'X',64)
        for i in range(5):
            a=i*math.tau/5
            cyl('wheel_nut',(s*.65+s*.096,y+.067*math.sin(a),.367+.067*math.cos(a)),.011,.018,boltmat,w,'X',6)
        cyl('wheel_hub',(s*.65+s*.112,y,.367),.049,.055,chrome,w,'X',48)
        if name=='front':
            hub=empty('hub_'+side,(s*.65+s*.144,y,.367),w)
            box('freewheel_hub_knob',(s*.65+s*.144,y,.367),(.020,.050,.014),black,hub,.004)
        cyl('tyre_valve',(s*.65+s*.090,y+.172,.412),.004,.022,black,w,'X',16)
        text('tyre_size_mark','7.00-16  6PR',(s*.65+s*.095,y,.642),.021,treadmat,w,rotation=(math.pi/2,0,s*math.pi/2))
    bar(name+'_prop',(.12,-.13,.48),(.10,y,.367),.025,steel,body)
    for yy in [y,-.13]:sphere('propshaft_U_joint',(.10,yy,.4),(.044,.04,.04),alloy,body)
empty('steering_box_anchor',(.45,.28,.56),body)
# Front tie rod and steering drag link.
bar('tie_rod',(-.6,.93,.4),(.6,.93,.4),.013,steel,root)
bar('drag_link',(.47,.91,.43),(.45,.28,.56),.014,steel,root)
# Spare duplicated from the authored road wheel, retaining deep lug geometry.
original=bpy.data.objects['rear_right_wheel'];spare=empty('spare_wheel',(0,-1.76,1.01),gate)
def copy_children(source,target):
    for ch in list(source.children):
        cp=ch.copy();cp.data=ch.data.copy() if ch.data else None;bpy.context.collection.objects.link(cp);cp.parent=target;cp.location=ch.location;cp.rotation_euler=ch.rotation_euler;cp.scale=ch.scale
        copy_children(ch,cp)
copy_children(original,spare);spare.rotation_euler.z=-math.pi/2
# Canvas/doors are closed in the source; runtime offers every configuration.
for side in ['left','right','rear']:bpy.data.objects['curtain_roll_'+side].hide_render=True;bpy.data.objects['curtain_roll_'+side].hide_set(True)
# Reference-led coachwork replaces slab primitives before the chassis stretch.
import sys
sys.path.insert(0,str(ROOT/'source'))
from coachwork import rebuild
rebuild(globals())
from assembly_fit import rebuild as fit_assembly
fit_assembly(globals())
# Corrected long utility-body proportions: keep circular/mechanical parts rigid.
WB=2.3114;DELTA=(WB-2.032)/2
PRESERVE={'front_left_wheel','front_right_wheel','rear_left_wheel','rear_right_wheel','spare_wheel','steering_wheel','gear_lever','transfer_lever','handbrake','ignition_key','side_mirror_left','side_mirror_right','fuel_tank_mount'}
def family(obj,names):
    while obj:
        if obj.name in names:return obj
        obj=obj.parent
    return None

MECHANICAL_PREFIXES=('chassis_','fuel_tank','fuel_line','fuel_filler_neck','exhaust_','side_exhaust_','muffler_','front_prop','rear_prop','propshaft_','spring_','leaf_','shock_','axle_U_bolt','tie_rod','drag_link','steering_box_anchor','gearbox','transfer_case','inner_wheel_box','wheelwell_','rear_wheel_arch_bead')
MECHANICAL_FAMILIES={'engine_assembly','battery','wiring_loom','front_axle','rear_axle','fuel_tank_mount'}
def mechanical(obj):
    return family(obj,MECHANICAL_FAMILIES) or any(obj.name.startswith(p)for p in MECHANICAL_PREFIXES)
def remap(co,kind='body'):
    p=Vector(co);y=p.y
    if p.z>1.3:p.z=1.3+(p.z-1.3)*.91
    if kind=='door' and p.z<1.15:p.z-=.08*max(0,min(1,(1.15-p.z)/.37))
    if kind=='mechanical':
        if y>=.25:p.y=y+DELTA
        elif y>=0:p.y=y+DELTA*y/.25
        elif y>-.6:p.y=y+DELTA*y/.6
        else:p.y=y-DELTA
    else:
        # The utility-wheelbase extension belongs behind the front seats.
        if y>=-.65:p.y=y+DELTA
        elif y<=-1.016:p.y=y-DELTA
        else:p.y=y+DELTA*(1-2*(-.65-y)/.366)
    return p
bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get()
objects=list(bpy.data.objects);targets={};new_geometry={}
for obj in objects:
    original=obj.matrix_world.copy();rigid=family(obj,PRESERVE);kind='mechanical' if mechanical(obj) else 'windscreen' if family(obj,{'windscreen'}) else 'door' if family(obj,{'door_left','door_right'}) else 'canopy' if family(obj,{'hood_frame','canvas_roof','roof_front_header'}) else 'body'
    target=original.copy()
    if rigid:shift=remap(rigid.matrix_world.translation,kind)-rigid.matrix_world.translation;target.translation=original.translation+shift
    else:target.translation=original.translation if obj.name in {'MonsoonJeep','body'} else remap(original.translation,kind)
    targets[obj.name]=target
    if obj.type in {'MESH','CURVE','FONT'}:
        mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(deps),preserve_all_data_layers=True,depsgraph=deps)
        inverse=target.inverted()
        for v in mesh.vertices:
            world=original@v.co
            mapped=world+shift if rigid else remap(world,kind)
            if obj.name.startswith('shaped_rear_quarter') and abs(math.hypot(world.y+1.016,world.z-.367)-.49)<.018 and world.z<.90:mapped.y=world.y-DELTA
            v.co=inverse@mapped
        new_geometry[obj.name]=mesh
for obj in objects:
    if obj.name in new_geometry:
        name=obj.name;parent=obj.parent;mesh=new_geometry[name];bpy.data.objects.remove(obj,do_unlink=True)
        fresh=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(fresh);fresh.parent=parent
        fresh.matrix_world=targets[name]
# Empties first, then geometry: their original hierarchy and pivots remain explicit.
def hierarchy_depth(obj):
    n=0
    while obj.parent:n+=1;obj=obj.parent
    return n
for obj in sorted(list(bpy.data.objects),key=hierarchy_depth):
    obj.matrix_world=targets[obj.name]
bpy.context.view_layer.update()
from assembly_fit import finish_fits
finish_fits()
bpy.context.view_layer.update()
root['wheelbase']=WB;root['reference_basis']='91-inch utility-body Mahindra proportions'
# Geometry-derived attachment/bounds checks, recorded with the asset rather than inferred from a screenshot.
wiring=[]
for obj in bpy.data.objects:
    if obj.type=='MESH' and (obj.name in {'positive_cable','negative_cable'} or family(obj,{'wiring_loom'})):
        wiring.extend([obj.matrix_world@v.co for v in obj.data.vertices])
frame=bpy.data.objects['soft_door_frame_left'];fp=[frame.matrix_world@v.co for v in frame.data.vertices]
y0=remap(Vector((0,-.62,0)),'door').y;y1=remap(Vector((0,.24,0)),'door').y
overshoot=max(max(y0-v.y,v.y-y1,.61-v.z,v.z-1.83,0)for v in fp)
CHECKS={'engine_wiring_inside_bay':max(abs(v.x)for v in wiring)<.49,'bounded_frame_curves':overshoot<.012,'frame_overshoot_m':overshoot,'grab_rail_mounts':sum(o.name.startswith('grab_rail_mount_')for o in bpy.data.objects if o.type=='EMPTY'),'exhaust_exit':'right side ahead of rear wheel'}
grille=bpy.data.objects['pressed_grille'].data
CHECKS['grille_openings']=(2-(len(grille.vertices)-len(grille.edges)+len(grille.polygons)))//2
assert CHECKS['grille_openings']==9, 'Grille vents or lamp apertures are missing'
assert CHECKS['engine_wiring_inside_bay'], 'Electrical routing escaped engine bay'
assert CHECKS['bounded_frame_curves'], 'Door frame escaped its aperture'
print('ASSEMBLY_CHECKS',CHECKS,flush=True)
# Export both editable source and production GLB. Only this newly authored mesh is exported.
bpy.context.view_layer.update()
verts=sum(len(o.data.vertices)for o in bpy.data.objects if o.type=='MESH')
tris=sum(sum(len(p.vertices)-2 for p in o.data.polygons)for o in bpy.data.objects if o.type=='MESH')
report={'source':'authored from scratch','objects':len(bpy.data.objects),'vertices':verts,'triangles':tris,'wheelbase':2.3114,'track':1.3,'wheel_radius':.367,'materials':len(M),'assembly_checks':CHECKS,'dimensions_note':'CJ-derived estate Jeep, intentionally not a museum-specific chassis-number replica'}
(OUT/'asset-report.json').write_text(json.dumps(report,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'source/monsoon-jeep.blend'))
for o in bpy.data.objects:o.hide_set(False);o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'monsoon-jeep.glb'),export_format='GLB',export_extras=True,export_yup=True,export_apply=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
print('MONSOON_JEEP_DONE',json.dumps(report))
