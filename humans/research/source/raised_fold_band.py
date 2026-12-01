"""Carry the returned hem over the front and hips; leave the original waist under the shirt."""
import bpy,math,array
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from recorded_motion import apply_pose

def lift_returned_band(values,info,rig,shirt,body,clip,height):
 cols=info['cols'];rows=info['rows'];inner=info['inner_columns'];stride=cols*rows*3;source=array.array('f',values);checks=0
 for frame,pose in enumerate(clip['frames']):
  apply_pose(rig,pose);bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get()
  ev=shirt.evaluated_get(deps)
  arm_groups={g.index for g in shirt.vertex_groups if g.name.startswith(('upperarm_','lowerarm_','hand_'))}
  torso_faces=[list(p.vertices)for p in ev.data.polygons if all(sum(g.weight for g in ev.data.vertices[i].groups if g.group in arm_groups)<.20 for i in p.vertices)]
  # A passing sleeve is not the torso's hem and must not push the waist
  # return outward or make its height jump with the arm swing.
  tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],torso_faces)
  ev=body.evaluated_get(deps);body_tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
  center=rig.pose.bones['pelvis'].head.copy();rotation=rig.pose.bones['pelvis'].matrix.to_quaternion()@rig.data.bones['pelvis'].matrix_local.to_quaternion().inverted();forward=rotation@Vector((0,-1,0));yaw=math.atan2(forward.x,-forward.y)
  profiles={}
  def profile(angle):
   key=round(angle,2)
   if key not in profiles:
    direction=Vector((math.sin(angle),-math.cos(angle),0));found=None
    # Locate the actual moving hem at this azimuth, rather than guessing
    # its height from the pelvis or from a fixed world-space plane.
    candidates=[]
    for offset in [-.12,0,.12]:
     ray=Vector((math.sin(angle+offset),-math.cos(angle+offset),0))
     for step in range(45):
      z=center.z-.18+step*.008;origin=Vector((center.x,center.y,z));hit,normal,_,distance=tree.ray_cast(origin+ray*.45,-ray,.9)
      distance=.45-distance if hit is not None else 0
      if hit is not None and normal.dot(ray)>.1 and distance>.04:
       envelope=distance
       for sample in range(1,11):
        probe=Vector((center.x,center.y,z+sample*.008));outer,_,_,travel=tree.ray_cast(probe+ray*.45,-ray,.9)
        if outer is not None:envelope=max(envelope,.45-travel)
       candidates.append((z,envelope));break
    if candidates:found=(min(v[0]for v in candidates),max(v[1]for v in candidates))
    assert found is not None,('No shirt hem profile',frame,angle)
    profiles[key]=found
   return profiles[key]
  for row in range(rows-5,rows):
   stage=row-(rows-5)
   for col in range(cols):
    i=frame*stride+(row*cols+col)*3;p=Vector((source[i],-source[i+2],source[i+1]));d=p-Vector((center.x,center.y,p.z));radius=d.length
    if radius<.001:continue
    direction=d.normalized();angle=math.atan2(direction.x,-direction.y)
    hem,hem_radius=profile(angle)
    # Route the material around the hem: inside/below -> outside/below
    # -> outside/above -> crest -> turned-down end. No inside-to-outside
    # segment is allowed to pass through the shirt itself.
    if stage==0:z=min(p.z,hem-.025)
    else:z=hem+[-.025,-.025,.005,.035,.020][stage]
    origin=Vector((center.x,center.y,z))
    if stage>0:
     query=Vector((center.x,center.y,max(z,hem+.016)if stage==1 else z));hit,normal,_,distance=tree.ray_cast(query+direction*.45,-direction,.9)
     distance=.45-distance if hit is not None else hem_radius
     if hit is None:distance=hem_radius
     clearance=.012 if col>=inner else .008
     radius=(max(distance,hem_radius)if stage==1 else distance)+clearance+(.003 if stage==3 else 0)
     if stage==4:
      assert z>=hem+.0199
      assert radius>=distance+clearance-.0001
      checks+=1
    else:
     radius=min(radius,hem_radius-.008)
    hit,_,_,_=body_tree.ray_cast(origin+direction*.6,-direction,1.2)
    if hit is not None:radius=max(radius,(hit-origin).dot(direction)+.003)
    q=origin+direction*radius;values[i:i+3]=array.array('f',(q.x,q.z,-q.y))
 values[-stride:]=values[:stride]
 assert checks>100,('Insufficient above-shirt fold checks',checks)
 print('RAISED_BAND_STACK_PASS',checks,'minimum_visible_overlap_m',.020,flush=True)
 return values
