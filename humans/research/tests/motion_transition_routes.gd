extends SceneTree
func _initialize()->void:
 var router=load("res://humans/research/scripts/motion_router.gd")
 assert(router!=null)
 var floor_exit=router.route("Floor","Walk",.85,true)
 assert(floor_exit[0].kind=="blend"and floor_exit[0].motion=="Floor"and floor_exit[0].floor_motion)
 assert(floor_exit[1].kind=="play"and floor_exit[1].end<floor_exit[1].start)
 assert(floor_exit[-1].motion=="Walk")
 var chair_exit=router.route("Chair","Jog",.56,false)
 assert(chair_exit[0].kind=="play"and chair_exit[0].end==1.0)
 for target in ["Walk","Jog","Standing","Chair","Floor","Jump","Vault"]:
  assert(not router.route("Standing",target,0,false).is_empty())
 print("MOTION_TRANSITION_ROUTES_PASS");quit()
