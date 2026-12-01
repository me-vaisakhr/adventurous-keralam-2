extends SceneTree
func _initialize()->void:call_deferred('run')
func run()->void:
 var service=load('res://adventure/service_motion.gd');var failures=[]
 for action in ['bonnet','fuel-cap','hubs','battery','rear-curtain','tailgate','vent-left','job']:
  var profile=service.profile(action,true);var sample=service.sample(action,profile.commit,true,Transform3D.IDENTITY,Transform3D.IDENTITY,1)
  var maximum=0.0
  for hand in sample.hands:maximum=maxf(maximum,float(hand.weight))
  var good=maximum>.995;print(('PASS 'if good else 'FAIL ')+action+' stays in contact through its mechanical commit')
  if not good:failures.append(action)
 print('CONTACT_COMMIT_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
