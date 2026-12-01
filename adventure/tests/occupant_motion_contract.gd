extends SceneTree
var failures:Array[String]=[]
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func _initialize()->void:call_deferred('run')
func run()->void:
 for name in ['occupant_layout','boarding_motion','service_motion']:
  check(FileAccess.file_exists('res://adventure/'+name+'.gd'),'dedicated '+name+' supplies measured contact choreography')
 if not failures.is_empty():quit(1);return
 var layout=load('res://adventure/occupant_layout.gd')
 var boarding=load('res://adventure/boarding_motion.gd')
 var service=load('res://adventure/service_motion.gd')
 for id in ['driver','passenger','rear-left','rear-right']:
  var seat:Dictionary=layout.seat(id);var first:Dictionary=boarding.sample(id,0.0);var last:Dictionary=boarding.sample(id,1.0)
  check(last.hip.distance_to(seat.hip)<.001,'boarding finishes on the actual '+id+' cushion')
  check(first.hip.distance_to(last.hip)>.60,'boarding crosses the correct doorway for '+id)
  var previous=first
  for i in range(1,101):
   var sample:Dictionary=boarding.sample(id,i/100.0)
   check(sample.hip.distance_to(previous.hip)<.07,'bounded pelvis path '+id+' '+str(i))
   previous=sample
  var step:Dictionary=boarding.sample(id,.35)
  check(step.left_foot.y>.40 or step.right_foot.y>.40,'lead foot contacts a real step before lifting into '+id)
 var signatures:Dictionary={}
 for action in ['bonnet','door-right','tailgate','rear-curtain','fuel-cap','battery','hubs','vent-left','job']:
  var profile:Dictionary=service.profile(action,true)
  check(float(profile.duration)>float(profile.commit)and float(profile.commit)>.20,'contact precedes commit and release for '+action)
  var signature=profile.kind+str(profile.duration)+str(profile.commit)
  signatures[signature]=true
 check(signatures.size()==9,'bonnet, padutha, cap, door, gate, cable, hub, vent and cargo have distinct choreography')
 print('OCCUPANT_MOTION_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
