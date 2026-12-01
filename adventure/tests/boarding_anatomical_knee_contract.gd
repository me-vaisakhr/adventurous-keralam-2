extends SceneTree
const Person=preload('res://adventure/person_visual.gd')
const Boarding=preload('res://adventure/boarding_motion.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var failures:Array[String]=[]
var jeep
var person
var pillar_faces=PackedVector3Array()
func _initialize()->void:call_deferred('run')
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func place(id:String,phase:float)->void:
 var sample=Boarding.sample(id,phase)
 person.global_transform=jeep.nodes.body.global_transform*Transform3D(Basis(Vector3.UP,float(sample.yaw)),Vector3(sample.hip)-Vector3(0,.975,0))
 person.tick(1.0/60);person.pose_boarding(jeep,sample)
func forward_knee(side:String)->float:
 var hip=person.world_point('thigh_'+side);var knee=person.world_point('calf_'+side);var ankle=person.world_point('foot_'+side)
 var line=ankle-hip
 var bend=knee-(hip+line*((knee-hip).dot(line)/line.length_squared()))
 return bend.dot(person.global_basis.z.normalized())
func lower_points()->PackedVector3Array:
 var geometry=Surface.skin_geometry(person,[]);var points=PackedVector3Array()
 for i in range(geometry.points.size()):
  var label=String(geometry.labels[i])
  if label=='pelvis'or label.begins_with('thigh_')or label.begins_with('calf_')or label.begins_with('foot_')or label.begins_with('ball_'):points.append(geometry.points[i])
 return points
func pillar_gap(point:Vector3)->float:
 var minimum=INF
 for i in range(0,pillar_faces.size(),3):
  var hit=Geometry3D.segment_intersects_triangle(point+Vector3.RIGHT*.04,point-Vector3.RIGHT*.04,pillar_faces[i],pillar_faces[i+1],pillar_faces[i+2])
  if hit!=null:minimum=minf(minimum,point.distance_to(Vector3(hit)))
 return minimum
func run()->void:
 jeep=Fixtures.new();root.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):
  jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
  if node is MeshInstance3D and String(node.name)=='windscreen_frame':
   for point in node.mesh.get_faces():pillar_faces.append(node.to_global(point))
 person=Person.new();root.add_child(person)
 for id in ['driver','passenger']:
  var backward:Array=[];var crossed:Array=[];var minimum=INF;var minimum_phase=0.;var minimum_side='';var length_error=0.;var maximum_joint_step=0.;var maximum_step_at:Dictionary={};var previous:Dictionary={};var maximum_palm_error=0.;var maximum_pillar_gap=0.;var pillar_at:Dictionary={};var support_samples=0
  for frame in range(181):
   var phase=frame/180.0;place(id,phase)
   for side in ['l','r']:
    var distance=forward_knee(side)
    if distance<minimum:minimum=distance;minimum_phase=phase;minimum_side=side
    if distance<-.002:backward.append([frame,side,distance])
    for pair in [['thigh_','calf_'],['calf_','foot_']]:
     var start=person.world_point(pair[0]+side);var end=person.world_point(pair[1]+side)
     var rest_start=person.rig.get_bone_global_rest(person.rig.find_bone(pair[0]+side)).origin;var rest_end=person.rig.get_bone_global_rest(person.rig.find_bone(pair[1]+side)).origin
     length_error=maxf(length_error,absf(start.distance_to(end)-rest_start.distance_to(rest_end)))
    for name in ['thigh_'+side,'calf_'+side,'foot_'+side]:
     var point=person.world_point(name)
     if previous.has(name)and point.distance_to(previous[name])>maximum_joint_step:
      maximum_joint_step=point.distance_to(previous[name]);maximum_step_at={'frame':frame,'bone':name}
     previous[name]=point
   var separation=(person.world_point('foot_l')-person.world_point('foot_r')).dot(person.global_basis.x.normalized())
   if separation<-.002:crossed.append([frame,separation])
   var sample=Boarding.sample(id,phase)
   for grip in sample.hands:
    if float(grip.weight)<.999:continue
    var goal=jeep.nodes.body.to_global(grip.point)
    maximum_palm_error=maxf(maximum_palm_error,person.world_point('middle_02_'+String(grip.side)).distance_to(goal))
    var gap=pillar_gap(goal)
    if gap>maximum_pillar_gap:maximum_pillar_gap=gap;pillar_at={'phase':phase,'goal':goal}
    support_samples+=1
  check(backward.is_empty(),id+' actual knees stay anatomically forward through all181 phases; min '+str(minimum)+' at '+str(minimum_phase)+' '+minimum_side)
  check(crossed.is_empty(),id+' actual left/right ankles retain anatomical order through all181 phases')
  check(length_error<.00001,id+' preserves actual adult femur/calf lengths ('+str(length_error)+'m)')
  check(maximum_joint_step<.060,id+' actual hip/knee/ankle paths stay continuous at181 samples ('+str(maximum_joint_step)+'m)')
  check(support_samples>0 and maximum_palm_error<.015,id+' full-weight support palm reaches the post throughout peg rise ('+str(maximum_palm_error)+'m)')
  check(maximum_pillar_gap<.002,id+' sliding grip lies on actual windshield-pillar triangles ('+str(maximum_pillar_gap)+'m, '+str(pillar_at)+')')
  print('ANATOMICAL_KNEE_PATH ',{'seat':id,'backward_count':backward.size(),'backward_first':backward.slice(0,3),'crossed_ankles':crossed,'max_joint_step_m':maximum_joint_step,'maximum_step_at':maximum_step_at})
  place(id,1.0);var boarding=lower_points()
  person.global_transform=jeep.nodes.body.global_transform*Layout.root_transform(id)
  if id=='driver':
   var state={'jeep':{'steered':0.,'accel':0.},'controls':{'throttle':0.,'brake':0.,'clutch':0.,'key':'off'}}
   for frame in range(30):person.tick(1./60);person.pose_driver(jeep,state)
  else:person.tick(1./60);person.pose_rider(jeep,id)
  var seated=lower_points();var maximum=0.
  for i in range(boarding.size()):maximum=maxf(maximum,boarding[i].distance_to(seated[i]))
  check(maximum<.0001,id+' final actual lower skin equals the existing seated pose ('+str(maximum)+'m)')
 person.free();print('BOARDING_ANATOMICAL_KNEE_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
