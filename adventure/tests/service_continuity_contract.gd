extends SceneTree
const Service=preload('res://adventure/service_motion.gd')
var failures:Array[String]=[]
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func _initialize()->void:call_deferred('run')
func run()->void:
 for action in ['bonnet','door-right','tailgate','fuel-cap','battery','rear-curtain','curtains','hubs','vent-left','job','windscreen','doors-fit']:
  for opening in [true,false]:
   var duration=float(Service.profile(action,opening).duration)
   var start=Service.sample(action,0,opening,Transform3D.IDENTITY,Transform3D.IDENTITY)
   var finish=Service.sample(action,duration,opening,Transform3D.IDENTITY,Transform3D.IDENTITY)
   check(absf(float(start.lean))+absf(float(start.squat))+absf(float(finish.lean))+absf(float(finish.squat))<.001,action+' eases into and out of its stance '+str(opening))
   if action not in ['rear-curtain','curtains']:continue
   var previous=start;var maximum=0.0
   for frame in range(1,1001):
    var pose=Service.sample(action,duration*frame/1000.0,opening,Transform3D.IDENTITY,Transform3D.IDENTITY)
    for index in range(pose.hands.size()):maximum=maxf(maximum,Vector3(pose.hands[index].point).distance_to(previous.hands[index].point)/(duration/1000.0))
    previous=pose
   check(maximum<3.0,action+' moves continuously between strap, hem and fastening '+str(opening)+' (max '+str(snappedf(maximum,.01))+' m/s)')
 print('SERVICE_CONTINUITY_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
