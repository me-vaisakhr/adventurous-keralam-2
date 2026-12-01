extends SceneTree
const Person=preload('res://adventure/person_visual.gd')
const Service=preload('res://adventure/service_motion.gd')
var failures:Array[String]=[]
func _initialize()->void:call_deferred('run')
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func project(point:Vector3,origin:Vector3,lateral:Vector3,up:Vector3)->Vector2:
 var delta=point-origin
 return Vector2(delta.dot(lateral),delta.dot(up))
func crossed_arms(person,origin:Vector3,lateral:Vector3,up:Vector3)->bool:
 var left:Array[Vector2]=[];var right:Array[Vector2]=[]
 for bone in ['upperarm_','lowerarm_','middle_02_']:
  left.append(project(person.world_point(bone+'l'),origin,lateral,up))
  right.append(project(person.world_point(bone+'r'),origin,lateral,up))
 for a in range(2):
  for b in range(2):
   if Geometry2D.segment_intersects_segment(left[a],left[a+1],right[b],right[b+1])!=null:return true
 return false
func run()->void:
 var person=Person.new();root.add_child(person)
 for heading in [0.0,.71,-2.19]:
  var body=Transform3D(Basis(Vector3.UP,heading),Vector3(7.4,.18,-5.2))
  for action in ['curtains','top','rear-curtain']:
   var rear=action=='rear-curtain'
   for side in ([1.0]if rear else [-1.0,1.0]):
    var feet=Vector3(0,0,2.16)if rear else Vector3(side*1.18,0,1.20)
    var actor_yaw=PI if rear else -side*PI/2
    person.global_transform=body*Transform3D(Basis(Vector3.UP,actor_yaw),feet)
    for opening in [true,false]:
     var duration=float(Service.profile(action,opening).duration)
     var target_side=INF;var palm_side=INF;var crossings=0;var loaded=0;var error=0.0
     for frame in range(101):
      person.tick(0)
      var pose=Service.sample(action,duration*frame/100.0,opening,body,body,side)
      person.pose_contacts(pose)
      if float(pose.hands[0].weight)<.995:continue
      loaded+=1
      var left=person.world_point('upperarm_l');var right=person.world_point('upperarm_r')
      var middle=(left+right)*.5;var lateral=(left-right).slide(body.basis.y).normalized()
      for contact in pose.hands:
       var sign_hand=1.0 if contact.side=='l'else -1.0
       var palm:Vector3=person.world_point('middle_02_'+contact.side)
       target_side=minf(target_side,sign_hand*(Vector3(contact.point)-middle).dot(lateral))
       palm_side=minf(palm_side,sign_hand*(palm-middle).dot(lateral))
       error=maxf(error,palm.distance_to(contact.point))
      if crossed_arms(person,middle,lateral,body.basis.y):crossings+=1
     var label=action+' '+('rear'if rear else 'left'if side<0 else 'right')+' '+('roll'if opening else 'unroll')+' heading '+str(heading)
     check(loaded>0 and target_side>.10 and palm_side>.10 and crossings==0,label+' keeps targets and articulated arms on their shoulder side (target '+str(snappedf(target_side,.001))+', palm '+str(snappedf(palm_side,.001))+', crossings '+str(crossings)+')')
     check(error<.045,label+' keeps loaded palms on the canvas (error '+str(snappedf(error,.001))+')')
 person.queue_free()
 print('CANVAS_HAND_ORDER_FAILURES ',failures)
 quit(0 if failures.is_empty()else 1)
