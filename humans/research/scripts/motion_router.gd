extends RefCounted
# Action routing keeps authored action phases; only boundaries blend poses.
var study
var queue:Array=[]
var segment:Dictionary={}
var elapsed:=0.0
var paused:=false
var pending:=-1
var source_bones:Array=[]
var target_bones:Array=[]
var skeleton:Skeleton3D
var source_offset:=Vector3.ZERO
var target_offset:=Vector3.ZERO
var temporary:MeshInstance3D
var cache_data:Dictionary={}
var source_camera:=Vector3.ZERO
var target_camera:=Vector3.ZERO
var source_size:=0.0
var target_size:=0.0

static func blend(motion:String,phase:float=0.0,floor_motion:bool=false,duration:float=.45)->Dictionary:
 return {"kind":"blend","motion":motion,"phase":phase,"floor_motion":floor_motion,"duration":duration}
static func play(motion:String,start:float,end:float,floor_motion:bool=false)->Dictionary:
 return {"kind":"play","motion":motion,"start":start,"end":end,"floor_motion":floor_motion}
static func route(source:String,target:String,phase:float,floor_hold:bool)->Array:
 var result:Array=[]
 if source==target and target in ["Standing","Walk","Jog"]:return [blend(target,phase if target!="Standing"else 0.0,false,.3)]
 if source in ["Walk","Jog"]and target in ["Walk","Jog"]:return [blend(target,phase,false,.3)]
 if source=="Floor"and floor_hold:
  result.append(blend("Floor",.68,true,.55));result.append(play("Floor",.68,0.0,true))
 elif source=="Floor"and phase>0:result.append(play("Floor",phase,0.0,true))
 elif source=="Chair"and phase<1:result.append(play("Chair",phase,1.0))
 elif source in ["Jump","Vault"]and phase<1:result.append(play(source,phase,1.0))
 result.append(blend("Standing"))
 match target:
  "Standing":pass
  "Chair":result.append(blend(target));result.append(play(target,0.0,109.0/195.0))
  "Floor":result.append(blend(target,0.0,true));result.append(play(target,0.0,.68,true));result.append(blend(target,.85,false,.55))
  "Jump","Vault":result.append(blend(target,0.0,false,.55));result.append(play(target,0.0,1.0));result.append(blend("Standing",0.0,false,.55))
  _:result.append(blend(target,0.0,false,.4))
 return result

func _init(owner)->void:study=owner
func active()->bool:return not segment.is_empty()or not queue.is_empty()
func _index(label:String)->int:
 for i in range(study.caches.size()):
  if study.caches[i].label==label:return i
 return -1
func _skeleton(node:Node)->Skeleton3D:
 if node is Skeleton3D:return node
 for child in node.get_children():
  var found=_skeleton(child)
  if found:return found
 return null
func _poses()->Array:
 var values:Array=[]
 for i in range(skeleton.get_bone_count()):values.append(skeleton.get_bone_pose(i))
 return values
func _pelvis()->Vector3:
 var index=skeleton.find_bone("pelvis")
 return skeleton.global_transform*skeleton.get_bone_global_pose(index).origin
func request(index:int)->void:
 if active():pending=index;return
 var source=String(study.caches[study.selected].label)
 queue=route(source,String(study.caches[index].label),study.phase,bool(study.active_cache.get("static_drape",false)))
 study.playing=false;paused=false;_next()
func _next()->void:
 segment={};elapsed=0
 if queue.is_empty():
  if pending>=0:
   var wanted=pending;pending=-1;request(wanted);return
  study.playing=String(study.caches[study.selected].label)in ["Walk","Jog"]
  study.play_button.text="Pause"if study.playing else "Replay"
  study.garment_choices.disabled=false;study.shirt_choices.disabled=false;study.fold_choices.disabled=false
  study.timeline.editable=not study.active_cache.get("static_drape",false)and String(study.caches[study.selected].label)!="Standing"
  study.play_button.disabled=String(study.caches[study.selected].label)=="Standing"
  if String(study.caches[study.selected].label)in ["Chair","Floor"]:study.play_button.text="Stand up"
  return
 segment=queue.pop_front()
 study.garment_choices.disabled=true;study.shirt_choices.disabled=true;study.fold_choices.disabled=true;study.timeline.editable=false;study.play_button.disabled=false;study.play_button.text="Pause"
 if segment.kind=="blend":_begin_blend()
 else:
  study.phase=float(segment.start);study.playing=false;study._pose()
  segment.duration=abs(float(segment.end)-float(segment.start))*float(study.caches[study.selected].duration)
func _sample(cache:Dictionary,phase:float)->PackedVector3Array:
 var file=String(cache.file)
 if cache.has("fold_variants"):file=cache.fold_variants["pouch"if study.fold_style==0 else "gathered"]
 if not cache_data.has(file):cache_data[file]=FileAccess.get_file_as_bytes(study.ASSETS+file).to_float32_array()
 var data:PackedFloat32Array=cache_data[file];var count=int(cache.cols)*int(cache.rows);var f=clamp(phase,0.,1.)*(int(cache.frames)-1);var a=int(f);var b=min(a+1,int(cache.frames)-1);var points=PackedVector3Array();points.resize(count)
 for k in range(count):
  var x=(a*count+k)*3;var y=(b*count+k)*3
  points[k]=Vector3(data[x],data[x+1],data[x+2]).lerp(Vector3(data[y],data[y+1],data[y+2]),f-a)
 return points
func _open_angles(cache:Dictionary,row_fraction:float)->Vector2:
 if cache.get("construction","")=="single-rectangular-wrap"or cache.get("angular_pattern","")=="full-open":return Vector2(-1.75-PI/2,TAU+.18-PI/2)
 var depth=(2*row_fraction if row_fraction<=.5 else 2*(1-row_fraction))if cache.get("folded",false)else row_fraction
 var span=TAU+1.5*(1-depth)+.12*depth
 return Vector2(-PI/2-span,-PI/2)
func _column(source:Dictionary,target:Dictionary,row_fraction:float,col:int)->Vector2:
 var source_inner=int(source.get("inner_columns",0));var target_inner=int(target.get("inner_columns",0));var u=float(col)/(int(target.cols)-1)
 if source_inner>0 and target_inner==0:
  var angles=_open_angles(target,row_fraction);var theta=lerp(angles.x,angles.y,u)
  if u>1.0-1.48/(angles.y-angles.x):
   while theta<-PI/2-1.45:theta+=TAU
   while theta>-PI/2+.03:theta-=TAU
   return Vector2(source_inner+clamp((theta+PI/2+1.45)/1.48,0.,1.)*(int(source.cols)-source_inner-1),0)
  return Vector2(fposmod(theta+PI/2,TAU)/TAU*source_inner,source_inner)
 if source_inner==0 and target_inner>0:
  var outer=col>=target_inner;var theta=(-PI/2-1.45+1.48*float(col-target_inner)/(int(target.cols)-target_inner-1))if outer else -PI/2+TAU*float(col)/target_inner
  var angles=_open_angles(source,row_fraction);var start=angles.y-1.5 if outer else angles.x
  while theta<start:theta+=TAU
  while theta>start+TAU:theta-=TAU
  return Vector2(clamp((theta-angles.x)/(angles.y-angles.x),0.,1.)*(int(source.cols)-1),0)
 return Vector2(u*(int(source.cols)-1),0)
func _resample(points:PackedVector3Array,source:Dictionary,target:Dictionary)->PackedVector3Array:
 var result=PackedVector3Array();result.resize(int(target.cols)*int(target.rows))
 for row in range(int(target.rows)):
  var y=float(row)/(int(target.rows)-1)*(int(source.rows)-1);var a=int(y);var b=min(a+1,int(source.rows)-1)
  for col in range(int(target.cols)):
   var mapping=_column(source,target,float(row)/(int(target.rows)-1),col);var x=mapping.x;var i=int(x);var j=(i+1)%int(mapping.y)if mapping.y>0 else min(i+1,int(source.cols)-1)
   result[row*int(target.cols)+col]=points[a*int(source.cols)+i].lerp(points[a*int(source.cols)+j],x-i).lerp(points[b*int(source.cols)+i].lerp(points[b*int(source.cols)+j],x-i),y-a)
 return result
func _begin_blend()->void:
 skeleton=_skeleton(study.actor);source_bones=_poses();source_offset=study.actor.position
 var pelvis=_pelvis();var old_cache:Dictionary=study.active_cache.duplicate();var old_points=_sample(old_cache,study.phase)
 source_camera=study.view_target;source_size=study.camera.size
 study.floor_motion_bridge=bool(segment.floor_motion);study._load_clip(_index(segment.motion));study.phase=float(segment.phase);study.playing=false;study._pose()
 skeleton=_skeleton(study.actor);target_bones=_poses();var destination_pelvis=_pelvis();target_offset=source_offset+Vector3(pelvis.x-destination_pelvis.x,0,pelvis.z-destination_pelvis.z)
 if study.props_reposition:study.props.position=target_offset
 target_camera=study.view_target+target_offset;target_size=study.camera.size
 var new_points=_sample(study.active_cache,study.phase);old_points=_resample(old_points,old_cache,study.active_cache)
 var bytes=PackedFloat32Array()
 for p in old_points:
  p+=source_offset;bytes.append_array(PackedFloat32Array([p.x,p.y,p.z]))
 for p in new_points:
  p+=target_offset;bytes.append_array(PackedFloat32Array([p.x,p.y,p.z]))
 temporary=MeshInstance3D.new();temporary.mesh=study.cloth.mesh;temporary.custom_aabb=AABB(Vector3(-5,-.2,-5),Vector3(10,3,10));study.add_child(temporary)
 var material:ShaderMaterial=study.cloth_material.duplicate();material.set_shader_parameter("position_cache",ImageTexture.create_from_image(Image.create_from_data(new_points.size(),2,false,Image.FORMAT_RGBF,bytes.to_byte_array())));material.set_shader_parameter("frame_count",2);material.set_shader_parameter("phase",0.0);temporary.material_override=material;study.cloth.hide()
 study.timeline.editable=false;study.play_button.disabled=false;study.play_button.text="Pause"
 _apply_blend(0.0)
func _apply_blend(weight:float)->void:
 for i in range(source_bones.size()):skeleton.set_bone_pose(i,source_bones[i].interpolate_with(target_bones[i],weight))
 study.actor.position=source_offset.lerp(target_offset,weight)
 temporary.material_override.set_shader_parameter("phase",weight)
 study.view_target=source_camera.lerp(target_camera,weight);study.camera.size=lerp(source_size,target_size,weight);study._camera()
 study.status.text="Transition · "+String(segment.motion)
func tick(delta:float)->bool:
 if not active():return false
 if paused:return true
 elapsed+=delta*study.playback_speed
 var t=min(elapsed/max(.001,float(segment.duration)),1.0)
 if segment.kind=="blend":
  var weight=t*t*t*(10+t*(-15+6*t));_apply_blend(weight)
  if t>=1:
   study.actor.position=target_offset;study.cloth.position=target_offset;temporary.queue_free();temporary=null;study.cloth.show();study._pose();_next()
 else:
  study.phase=lerp(float(segment.start),float(segment.end),t);study._pose()
  if t>=1:_next()
 if pending>=0:study.status.text+=" · queued "+String(study.caches[pending].label)
 return true
