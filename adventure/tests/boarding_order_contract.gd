extends SceneTree
const Boarding=preload('res://adventure/boarding_motion.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
var failures:Array[String]=[]
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func _initialize()->void:call_deferred('run')
func inside(point:Vector3)->bool:return absf(point.x)<.72 and point.y>.66
func on_peg(point:Vector3)->bool:return absf(point.y-.585)<.004 and absf(point.x)>.78 and absf(point.x)<1.08
func upright(pose:Dictionary,blue:String,red:String)->bool:
 var cabin_yaw=-float(Layout.seat(pose.seat_id).side)*PI/2
 return Vector3(pose.hip).y>=1.30 and absf(Vector3(pose.hip).x)>.82 and absf(float(pose.lean))<=.025 and absf(float(pose.get('duck',0)))<=.025 and absf(wrapf(float(pose.yaw)-cabin_yaw,-PI,PI))<.15 and on_peg(pose[blue])and on_peg(pose[red])
func run()->void:
 for id in ['driver','passenger']:
  var seat=Layout.seat(id)
  # BLUE (driver left) steps onto the peg AND enters the cabin first.
  # RED (driver right) supports on the front peg until seated, entering last.
  var blue='left_foot'if id=='driver'else 'right_foot';var red='right_foot'if id=='driver'else 'left_foot'
  var blue_peg=-1.0;var red_peg=-1.0;var stand_first=-1.0;var stand_last=-1.0
  var blue_inside=-1.0;var red_inside=-1.0;var pelvis_supported=-1.0;var descent=0.0
  var maximum_step=0.0;var maximum_hip_step=0.0;var previous=Boarding.sample(id,0)
  for frame in range(1001):
   var progress=frame/1000.0;var pose=Boarding.sample(id,progress)
   if blue_peg<0 and on_peg(pose[blue]):blue_peg=progress
   if red_peg<0 and on_peg(pose[red]):red_peg=progress
   if upright(pose,blue,red):
    if stand_first<0:stand_first=progress
    stand_last=progress
   if blue_inside<0 and inside(pose[blue]):
    blue_inside=progress
    descent=Vector3(Boarding.sample(id,minf(1,progress+.005)).hip).y-Vector3(Boarding.sample(id,maxf(0,progress-.005)).hip).y
   if red_inside<0 and inside(pose[red]):red_inside=progress
   if pelvis_supported<0 and Vector3(pose.hip).distance_to(seat.hip)<.025:pelvis_supported=progress
   maximum_step=maxf(maximum_step,maxf(Vector3(pose[blue]).distance_to(previous[blue]),Vector3(pose[red]).distance_to(previous[red])))
   maximum_hip_step=maxf(maximum_hip_step,Vector3(pose.hip).distance_to(previous.hip));previous=pose
  check(blue_peg>0 and red_peg>blue_peg,id+' BLUE '+blue+' reaches the .585 m peg before RED '+red)
  check(stand_first>blue_peg and stand_last-stand_first>=.035,id+' stands upright with level gaze into the cabin on the peg before entering')
  check(stand_first>=0 and blue_inside>stand_last and red_inside>stand_last,id+' keeps both feet outside until the upright peg-supported stage finishes')
  check(blue_inside>stand_last and blue_inside<pelvis_supported and descent<-.0003,id+' brings BLUE '+blue+' into the cabin FIRST while lowering onto the seat')
  check(pelvis_supported>0 and red_inside>pelvis_supported,id+' brings RED '+red+' inside LAST only after seat support')
  var anchored=stand_first>=0 and pelvis_supported>stand_first;var maximum_drift=0.0
  if anchored:
   var anchor:Vector3=Boarding.sample(id,stand_first)[red]
   for frame in range(ceili(stand_first*1000),floori(pelvis_supported*1000)+1):
    var point:Vector3=Boarding.sample(id,frame/1000.0)[red];maximum_drift=maxf(maximum_drift,point.distance_to(anchor))
    if not on_peg(point):anchored=false
  check(anchored and maximum_drift<.015,id+' keeps RED '+red+' planted on its peg through BLUE entry and seat descent')
  check(maximum_step<.015 and maximum_hip_step<.015,id+' hip and foot paths stay continuous')
  var finish=Boarding.sample(id,1.0)
  check(Vector3(finish.hip).distance_to(seat.hip)<.0001 and Vector3(finish.left_foot).distance_to(seat.feet.l)<.0001 and Vector3(finish.right_foot).distance_to(seat.feet.r)<.0001 and absf(wrapf(float(finish.yaw)-PI,-PI,PI))<.0001,id+' finishes facing forward on the actual Layout seat and foot targets')
  var exit_red_out=-1.0;var exit_seat_lift=-1.0;var exit_blue_out=-1.0;var exit_upright=-1.0;var exit_blue_ground=-1.0
  for frame in range(1001):
   var progress=frame/1000.0;var pose=Boarding.sample(id,1-progress)
   if exit_red_out<0 and not inside(pose[red]):exit_red_out=progress
   if exit_seat_lift<0 and Vector3(pose.hip).distance_to(seat.hip)>=.025:exit_seat_lift=progress
   if exit_blue_out<0 and not inside(pose[blue]):exit_blue_out=progress
   if exit_upright<0 and upright(pose,blue,red):exit_upright=progress
   if exit_upright>=0 and exit_blue_ground<0 and Vector3(pose[blue]).y<.12:exit_blue_ground=progress
  check(exit_red_out>=0 and exit_red_out<exit_seat_lift and exit_seat_lift<exit_blue_out and exit_blue_out<exit_upright and exit_upright<exit_blue_ground,id+' reverses exit: RED out, rise, BLUE out, stand on peg, then BLUE steps down')
  print('BOARDING_ORDER ',{'seat':id,'blue_peg':blue_peg,'red_peg':red_peg,'upright_begin':stand_first,'upright_end':stand_last,'BLUE_inside_FIRST':blue_inside,'blue_entry_hip_descent':descent,'pelvis_supported':pelvis_supported,'RED_inside_LAST':red_inside,'red_peg_drift':maximum_drift,'maximum_foot_step':maximum_step,'maximum_hip_step':maximum_hip_step,'reverse_exit':[exit_red_out,exit_seat_lift,exit_blue_out,exit_upright,exit_blue_ground]})
 print('BOARDING_ORDER_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
