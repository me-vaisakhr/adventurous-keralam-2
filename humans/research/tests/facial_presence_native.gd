extends SceneTree
func _initialize()->void:call_deferred("run")
func run()->void:
 var study=load("res://humans/research/study.tscn").instantiate();root.add_child(study);await process_frame;study.set_process(false)
 assert(study.get("face")!=null,"No facial presence controller: the face is static")
 var face=study.face;face.bind(study.actor)
 assert(face.body!=null and face.eyes!=null and face.brows!=null)
 for name in ["BlinkLeft","BlinkRight","BrowSoft","MouthSoft"]:assert(face.body.find_blend_shape_by_name(name)>=0,"Missing facial control "+name)
 var blinks:=0;var previous:=0.0;var max_gaze:=0.0
 for frame in range(1800):
  face.tick(1.0/60.0)
  assert(face.blink>=0 and face.blink<=1)
  if face.blink>.95 and previous<=.95:blinks+=1
  previous=face.blink;max_gaze=max(max_gaze,face.gaze.length())
 assert(blinks>=4 and blinks<=15,"Blink timing is missing or excessive")
 assert(max_gaze>.03 and max_gaze<.65,"Gaze is static or exaggerated")
 face.enabled=false;face.tick(.1)
 for i in range(face.body.get_blend_shape_count()):assert(abs(face.body.get_blend_shape_value(i))<.0001,"Off toggle leaves facial deformation")
 print("FACIAL_PRESENCE_NATIVE_PASS blinks ",blinks," max gaze ",max_gaze);quit()
