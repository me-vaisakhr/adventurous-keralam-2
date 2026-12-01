"""A garment may hang in empty space between limbs; don't fill a body envelope."""
import bpy,bmesh,sys
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from surface_clearance import clear_surfaces
verts=[];faces=[]
for center in [Vector((0,0,0)),Vector((0,.4,0))]:
 bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=32,v_segments=16,radius=.08);bm.verts.ensure_lookup_table();bm.verts.index_update();offset=len(verts);verts.extend(v.co+center for v in bm.verts);faces.extend([offset+v.index for v in f.verts]for f in bm.faces);bm.free()
tree=BVHTree.FromPolygons(verts,faces)
gap=Vector((0,.2,0));p=clear_surfaces(gap,[tree],.010)
assert (p-gap).length<1e-6,'Do not inflate fabric across the empty gap between limbs'
inside=Vector((0,.4,0));p=clear_surfaces(inside,[tree],.010)
hit,normal,_,_=tree.find_nearest(p);assert (p-hit).dot(normal)>.009,'Actual skin penetration was not resolved'
near=Vector((0,.485,0));p=clear_surfaces(near,[tree],.010);assert .488<p.y<.493,'Small real-surface clearance should stay small'
flipped=BVHTree.FromPolygons(verts,[list(reversed(f))for f in faces]);outside=Vector((0,.60,0));p=clear_surfaces(outside,[flipped],.010)
assert (p-outside).length<1e-6,'A backward normal must not drag an outside garment into the body'
print('DRESSING_SURFACE_CLEARANCE_PASS')
