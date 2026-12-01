"""Check reference stance support and crossed-hand contact geometrically."""
import bpy,sys,json,math
from pathlib import Path
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();data=json.loads((R/'assets/standing-gestures.json').read_text());pose=data['ArmsCrossed']['pose'];apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());positions=[v.co.copy()for v in ev.data.vertices]
for side in ['l','r']:
 upper=rig.pose.bones['upperarm_'+side].head;elbow=rig.pose.bones['lowerarm_'+side].head;wrist=rig.pose.bones['hand_'+side].head;d=wrist-elbow;inclination=math.degrees(math.atan2(abs(d.z),(d.x*d.x+d.y*d.y)**.5));print('FOREARM_REFERENCE',side,'inclination_degrees',inclination,'elbow',list(elbow),'wrist',list(wrist),flush=True);assert inclination<20,'Crossed forearms are too diagonal'
 opposite='r'if side=='l'else'l';group=body.vertex_groups['upperarm_'+opposite].index;target={v.index for v in body.data.vertices if any(g.group==group and g.weight>.4 for g in v.groups)};polys=[list(p.vertices)for p in body.data.polygons if all(i in target for i in p.vertices)];tree=BVHTree.FromPolygons(positions,polys);hand_groups={g.index for g in body.vertex_groups if g.name.endswith('_'+side)and g.name.startswith(('hand_','index_','middle_','ring_','pinky_','thumb_'))};ids=[v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in hand_groups)>.5];minimum=min(tree.find_nearest(positions[i])[3]for i in ids);print('HAND_UPPER_ARM_GAP',side,minimum,flush=True);assert minimum<.06,'Crossed hand is too far from opposite arm'
 # Contact belongs on the garment, not on the bare skin beneath its sleeve.
 garment=shirt.evaluated_get(bpy.context.evaluated_depsgraph_get());gpositions=[v.co.copy()for v in garment.data.vertices];groups={g.index for g in shirt.vertex_groups if g.name in ['upperarm_'+opposite,'lowerarm_'+opposite]};eligible={v.index for v in garment.data.vertices if sum(g.weight for g in v.groups if g.group in groups)>.4};faces=[list(p.vertices)for p in garment.data.polygons if all(i in eligible for i in p.vertices)];surface=BVHTree.FromPolygons(gpositions,faces);gap=min(surface.find_nearest(positions[i])[3]for i in ids);print('HAND_SLEEVE_GAP',side,gap,flush=True);assert gap<.010,'Crossed hand does not rest near the sleeve'
 thigh=rig.pose.bones['thigh_'+side].head;knee=rig.pose.bones['calf_'+side].head;ankle=rig.pose.bones['foot_'+side].head;angle=math.degrees((knee-thigh).angle(ankle-knee));print('SOFT_KNEE',side,angle,flush=True)
 foot_groups={g.index for g in body.vertex_groups if g.name in ['foot_'+side,'ball_'+side]};ids=[v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in foot_groups)>.5];low=min(positions[i].z for i in ids);assert -.001<low<.008,('Foot not planted',side,low)
print('STANDING_REFERENCE_CONTACTS_PASS',flush=True)
