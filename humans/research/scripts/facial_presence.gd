extends RefCounted
# Independent facial idle: bounded anatomy morphs, coordinated gaze and finite blinks.
var actor:Node
var body:MeshInstance3D
var eyes:MeshInstance3D
var brows:MeshInstance3D
var enabled:=true
var clock:=0.0
var blink:=0.0
var gaze:=Vector2.ZERO
var target_gaze:=Vector2.ZERO
var rng:=RandomNumberGenerator.new()
var next_blink:=2.4
var blink_start:=-100.0
var next_gaze:=1.3
var brow_amount:=.32
var mouth_amount:=.16
func _init()->void:rng.seed=26112026
func _mesh(node:Node,label:String)->MeshInstance3D:
 if node is MeshInstance3D and String(node.name)==label:return node
 for child in node.get_children():
  var found=_mesh(child,label)
  if found:return found
 return null
func bind(node:Node)->void:
 if actor==node and is_instance_valid(body):return
 actor=node;body=_mesh(node,"StudyBody");eyes=_mesh(node,"Eyes");brows=_mesh(node,"Brows")
 apply()
func _shape(mesh:MeshInstance3D,label:String,value:float)->void:
 if not is_instance_valid(mesh):return
 var index=mesh.find_blend_shape_by_name(label)
 if index>=0:mesh.set_blend_shape_value(index,clamp(value,0.0,1.0))
func tick(delta:float)->void:
 clock+=max(delta,0.0)
 if clock>=next_blink:
  blink_start=clock;next_blink=clock+rng.randf_range(2.8,5.6)
 var elapsed=clock-blink_start
 if elapsed>=0 and elapsed<.075:blink=smoothstep(0.0,.075,elapsed)
 elif elapsed<.115:blink=1.0
 elif elapsed<.26:blink=1.0-smoothstep(.115,.26,elapsed)
 else:blink=0.0
 if clock>=next_gaze:
  target_gaze=Vector2(rng.randf_range(-.30,.30),rng.randf_range(-.12,.15));next_gaze=clock+rng.randf_range(1.8,4.2)
 gaze=gaze.lerp(target_gaze,1.0-exp(-max(delta,0.0)*10.0))
 apply()
func apply()->void:
 if not is_instance_valid(body):return
 var strength=1.0 if enabled else 0.0
 _shape(body,"BlinkLeft",blink*strength);_shape(body,"BlinkRight",blink*strength)
 var expression=(.012*sin(clock*.72)+.006*sin(clock*1.31))*strength
 _shape(body,"BrowSoft",brow_amount*strength+expression);_shape(brows,"BrowSoft",brow_amount*strength+expression)
 _shape(body,"MouthSoft",mouth_amount*strength+.008*sin(clock*.46)*strength)
 _shape(eyes,"LookRight",max(0.0,gaze.x)*strength);_shape(eyes,"LookLeft",max(0.0,-gaze.x)*strength)
 _shape(eyes,"LookUp",max(0.0,gaze.y)*strength);_shape(eyes,"LookDown",max(0.0,-gaze.y)*strength)
