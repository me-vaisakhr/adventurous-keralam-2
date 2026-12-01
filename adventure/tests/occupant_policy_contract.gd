extends SceneTree
var failures:Array[String]=[]
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func _initialize()->void:call_deferred('run')
func run()->void:
 var state=load('res://adventure/control_state.gd').new()
 check(state.has_method('is_seated'),'policy distinguishes occupied seats from walking and transition')
 if not state.has_method('is_seated'):quit(1);return
 for seat in ['driver','passenger','rear-left','rear-right']:
  state.reset_on_foot()
  check(state.request_enter(1.0,0.0,seat).ok,'stopped reachable '+seat+' can board')
  check(not state.can_drive_input(true),'boarding '+seat+' cannot feed pedals')
  state.complete_transition()
  check(state.is_seated(),'completed '+seat+' entry remains seated')
  check(state.can_drive_input(true)==(seat=='driver'),'only the driver owns controls: '+seat)
  check(not state.request_exit(1.0,true).ok,'moving '+seat+' exit is refused')
  check(state.request_exit(0.0,true).ok,'clear stopped '+seat+' exit begins')
  state.complete_transition();check(state.is_on_foot(),'completed '+seat+' exit restores walking')
 state.reset_on_foot();check(not state.request_enter(1.0,0.0,'roof').ok,'invalid seat is rejected')
 print('OCCUPANT_POLICY_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
