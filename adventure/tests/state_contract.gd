extends SceneTree
var failures:Array[String]=[]
func check(value:bool,label:String)->void:
 print(('PASS 'if value else 'FAIL ')+label)
 if not value:failures.append(label)
func _initialize()->void:call_deferred('run')
func run()->void:
 var path='res://adventure/control_state.gd'
 check(FileAccess.file_exists(path),'person and jeep share an explicit control policy')
 if not failures.is_empty():quit(1);return
 var state=load(path).new()
 check(not state.can_drive_input(true),'walking never owns vehicle pedals')
 check(not state.request_enter(3.0,0.0).ok,'distant vehicle cannot be entered')
 check(not state.request_enter(1.0,2.0).ok,'moving vehicle cannot be entered')
 check(state.request_enter(1.0,0.0).ok,'nearby stopped vehicle can be entered')
 check(not state.request_enter(1.0,0.0).ok,'repeated entry cannot overlap a transition')
 check(not state.can_drive_input(true),'entry animation does not own the accelerator')
 state.complete_transition()
 check(state.can_drive_input(true),'settled driver owns the vehicle controls')
 check(not state.can_drive_input(false),'disconnect releases vehicle controls')
 check(not state.request_exit(2.0,true).ok,'moving exit is rejected')
 check(not state.request_exit(0.0,false).ok,'blocked exit retains the driver seat')
 check(state.request_exit(0.0,true).ok,'stationary clear exit begins')
 check(not state.can_drive_input(true),'exit releases throttle immediately')
 state.complete_transition()
 check(state.is_on_foot(),'completed exit returns control to walking')
 check(not state.request_service(4.0,0.0).ok,'service actions require proximity')
 check(state.request_service(1.0,0.0).ok,'nearby service gesture can begin')
 check(not state.request_enter(1.0,0.0).ok,'service and entry cannot overlap')
 state.cancel_service()
 check(state.is_on_foot(),'cancelling service never leaves control locked')
 print('ADVENTURE_STATE_FAILURES ',failures)
 quit(0 if failures.is_empty()else 1)
