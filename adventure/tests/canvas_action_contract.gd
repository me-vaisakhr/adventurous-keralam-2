extends SceneTree
func _initialize()->void:call_deferred('run')
func run()->void:
 if not FileAccess.file_exists('res://adventure/canvas_action.gd'):
  print('FAIL rear padutha needs progressive rolling independent of its fixed surround');quit(1);return
 var motion=load('res://adventure/canvas_action.gd');var bottom=Vector3(.25,1.14,1.7813)
 var half:Vector3=motion.roll_point(bottom,4,.5)
 var top:Vector3=motion.roll_point(Vector3(.25,1.755,1.7813),4,.5)
 assert(half.y>bottom.y+.20,'rolling actually raises the lower hem')
 assert(top.distance_to(Vector3(.25,1.755,1.7813))<.001,'upper attachment stays pinned during rolling')
 assert(absf(half.z-bottom.z)<.09,'canvas roll stays bounded around the panel plane')
 assert(motion.roll_point(bottom,4,0).distance_to(bottom)<.001,'fully lowered cloth preserves its authored surface')
 print('CANVAS_ACTION_PASS raised hem, pinned upper edge, bounded roll, exact lowered state');quit()
