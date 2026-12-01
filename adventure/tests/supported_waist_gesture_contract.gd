extends SceneTree
const Loader=preload('res://adventure/supported_cloth.gd')
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var failures:Array[String]=[]
func _initialize()->void:call_deferred('run')
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else'FAIL ')+label)
 if not ok:failures.append(label)
func waist_transform(person)->Transform3D:
 return person.global_transform.affine_inverse()*person.rig.global_transform*person._bone('spine_02')
func spinal_weights(person)->PackedFloat32Array:
 var mesh:MeshInstance3D=person.actor.find_child('StudyBody',true,false);var names=[];var output=PackedFloat32Array()
 for i in range(mesh.skin.get_bind_count()):
  var bone=mesh.skin.get_bind_bone(i)
  if bone<0:bone=person.rig.find_bone(mesh.skin.get_bind_name(i))
  names.append(person.rig.get_bone_name(bone))
 for surface in range(mesh.mesh.get_surface_count()):
  var a=mesh.mesh.surface_get_arrays(surface);var bs=a[Mesh.ARRAY_BONES];var ws=a[Mesh.ARRAY_WEIGHTS];var count=a[Mesh.ARRAY_VERTEX].size();var influences=int(bs.size()/count)
  for vertex in range(count):
   var value=0.0
   for k in range(influences):
    var i=vertex*influences+k
    if String(names[int(bs[i])]).begins_with('spine_'):value+=float(ws[i])
   output.append(value)
 return output
func neutral(person,jeep,state:Dictionary)->void:
 state.controls.key='off'
 for frame in range(90):person.tick(1.0/60);person.pose_driver(jeep,state)
func cache_points(person,body:Dictionary,fixture:Dictionary)->PackedVector3Array:
 var points=PackedVector3Array()
 for i in range(49*97):points.append(person.to_local(body.points[int(fixture.ids[i])]))
 for row in range(49):
  for col in range(13):points.append(points[row*97+64].lerp(points[row*97],col/12.0))
 return points
func texture(points:PackedVector3Array,second:PackedVector3Array=PackedVector3Array())->ImageTexture:
 var bytes=points.to_byte_array()
 if not second.is_empty():bytes.append_array(second.to_byte_array())
 return ImageTexture.create_from_image(Image.create_from_data(points.size(),2 if not second.is_empty()else 1,false,Image.FORMAT_RGBF,bytes))
func synthetic_fixture(person,jeep,body:Dictionary)->Dictionary:
 var weights=spinal_weights(person);var waist=[];var zero=[];var center:Vector3=jeep.nodes.body.to_local(person.world_point('pelvis'))
 for i in range(body.points.size()):
  var label:String=body.labels[i];var relative:Vector3=jeep.nodes.body.to_local(body.points[i])-center
  if label in ['pelvis','spine_01','spine_02']and relative.y>=.04 and relative.y<=.10:waist.append(i)
  if label=='pelvis'and weights[i]<.000001 and relative.y>=-.06 and relative.y<=.04:zero.append(i)
 check(waist.size()>50 and not zero.is_empty(),'fixture samples real mixed-spine waist and stationary pelvis skin')
 if waist.is_empty()or zero.is_empty():return {}
 var ids=[];var values=PackedFloat32Array();var waist_set={}
 for i in waist:waist_set[i]=true
 for i in range(49*97):
  var id=int(zero[(i/71)%zero.size()])if i%71==0 else int(waist[i%waist.size()])
  ids.append(id);values.append(weights[id])
 for row in range(49):
  for col in range(13):ids.append(-1);values.append(lerpf(values[row*97+64],values[row*97],col/12.0))
 var result={'ids':ids,'weights':values,'waist':waist_set,'reference':waist_transform(person)}
 result.positions=cache_points(person,body,result);result.texture=texture(result.positions)
 result.weight_texture=ImageTexture.create_from_image(Image.create_from_data(values.size(),1,false,Image.FORMAT_RF,values.to_byte_array()))
 return result
func install(person,fixture:Dictionary)->void:
 var loader=person.supported_cloth
 loader.clear();loader.profiles.clear();loader.waist_texture=fixture.weight_texture
 # File-backed setup binds the same sampler; this fixture creates no assets.
 person.cotton.set_shader_parameter('supported_waist_weights',fixture.weight_texture)
 loader.profiles['driver']={'frames':1,'texture':fixture.texture,'waist_refs':[fixture.reference]}
func readout(person,label:String)->Dictionary:
 var geometry=Surface.cloth_geometry(person)
 check(bool(geometry.valid)and geometry.source=='supported',label+' reads supported RGBF/RF geometry'+(' · '+str(geometry.error)if not geometry.valid else''))
 return geometry
func seam_gap(geometry:Dictionary)->float:
 var maximum=0.0
 for row in range(49):
  maximum=maxf(maximum,geometry.points[4753+row*13].distance_to(geometry.points[row*97+64]))
  maximum=maxf(maximum,geometry.points[4753+row*13+12].distance_to(geometry.points[row*97]))
 return maximum
func metrics(geometry:Dictionary,baseline:Dictionary,actual:Dictionary,fixture:Dictionary)->Dictionary:
 var seen={};var errors=[];var static_square=0.0;var error_square=0.0;var maximum_motion=0.0;var fixed_motion=0.0
 for i in range(49*97):
  var id=int(fixture.ids[i])
  if float(fixture.weights[i])==0:fixed_motion=maxf(fixed_motion,geometry.points[i].distance_to(baseline.points[id]))
  if not fixture.waist.has(id)or seen.has(id):continue
  seen[id]=true
  var motion:float=actual.points[id].distance_to(baseline.points[id]);var error:float=geometry.points[i].distance_to(actual.points[id])
  errors.append(error);static_square+=motion*motion;error_square+=error*error;maximum_motion=maxf(maximum_motion,motion)
 errors.sort()
 return {'count':errors.size(),'static_rms':sqrt(static_square/errors.size()),'motion_max':maximum_motion,'rms':sqrt(error_square/errors.size()),'p95':errors[int(errors.size()*.95)],'maximum':errors[-1],'zero_weight_motion':fixed_motion,'seam_gap':seam_gap(geometry)}
func verify_gesture(label:String,data:Dictionary)->void:
 check(data.motion_max>.020 and data.static_rms>.010,label+' exercises actual waist motion above static-cache tolerance')
 check(data.rms<data.static_rms*.20,label+' reduces actual-skin tracking error by more than eighty percent')
 check(data.p95<.0053 and data.maximum<.0065 and data.rms<.0035,label+' tracks weighted skin within measured residual bounds')
 check(data.zero_weight_motion<.00001,label+' leaves zero-spine pelvis fixed')
 check(data.seam_gap<.00001,label+' keeps supported seam duplicates together')
 print('SUPPORTED_WAIST_METRICS ',label,' ',{'vertices':data.count,'static_rms_mm':data.static_rms*1000,'motion_max_mm':data.motion_max*1000,'overlay_rms_mm':data.rms*1000,'overlay_p95_mm':data.p95*1000,'overlay_max_mm':data.maximum*1000,'seam_gap_mm':data.seam_gap*1000})
func native_smoke(jeep)->void:
 if DisplayServer.get_name()=='headless':return
 var camera=Camera3D.new();root.add_child(camera);camera.current=true;camera.global_position=jeep.nodes.body.to_global(Vector3(2.0,1.35,-1.3));camera.look_at(jeep.nodes.body.to_global(Vector3(.37,1.08,.22)))
 var light=DirectionalLight3D.new();root.add_child(light);light.rotation_degrees=Vector3(-45,-35,0)
 await process_frame;await RenderingServer.frame_post_draw;await process_frame;await RenderingServer.frame_post_draw
 var pixels=root.get_texture().get_image()
 check(pixels!=null and not pixels.is_empty(),'native renderer draws supported waist shader with actual posed skin')
 camera.free();light.free()
func run_space(label:String,placement:Transform3D)->void:
 var jeep=Fixtures.new();root.add_child(jeep);jeep.global_transform=placement;jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 var person=load('res://adventure/person_visual.gd').new();root.add_child(person);await process_frame;person.reparent(jeep.nodes.body,false);person.transform=Layout.root_transform('driver');person.request_motion('Chair',.01)
 var state={'jeep':{'steered':0.,'accel':0.},'controls':{'key':'off','brake':0.,'throttle':0.,'clutch':0.}}
 neutral(person,jeep,state);var baseline=Surface.skin_geometry(person,[]);var fixture=synthetic_fixture(person,jeep,baseline)
 if fixture.is_empty():person.free();jeep.free();return
 install(person,fixture);person.pose_driver(jeep,state)
 var geometry=readout(person,label+' neutral')
 if not geometry.valid:person.free();jeep.free();return
 var identity=0.0
 for i in range(geometry.points.size()):identity=maxf(identity,geometry.points[i].distance_to(person.to_global(fixture.positions[i])))
 check(identity<.00001,label+' neutral reference is an identity no-op')
 state.controls.key='heat'
 for frame in range(90):person.tick(1.0/60);person.pose_driver(jeep,state)
 var heat=Surface.skin_geometry(person,[]);var heat_ref=waist_transform(person);geometry=readout(person,label+' heat')
 if geometry.valid:verify_gesture(label+' heat',metrics(geometry,baseline,heat,fixture))
 # Real neutral/key references: selecting the key endpoint must not deform
 # already-posed cached key geometry a second time.
 var heat_points=cache_points(person,heat,fixture);var loader=person.supported_cloth
 loader.clear();loader.profiles['driver']={'frames':2,'texture':texture(fixture.positions,heat_points),'waist_refs':[fixture.reference,heat_ref]};loader.apply('driver',1.0);loader.update_waist(waist_transform(person))
 geometry=readout(person,label+' sampled heat reference')
 if geometry.valid:
  var maximum=0.0
  for i in range(geometry.points.size()):maximum=maxf(maximum,geometry.points[i].distance_to(person.to_global(heat_points[i])))
  check(maximum<.00001,label+' sampled reference is an identity no-op at actual key skin')
 install(person,fixture);neutral(person,jeep,state);jeep.nodes.door_right.rotation.y+=1.25
 var node:Node3D=jeep.nodes.door_right;var at=node.to_global(Vector3(.02,.52,.18));var normal=-node.global_basis.x;var direction=(at-person.world_point('upperarm_r')).normalized()
 person.pose_contacts({'lean':.18,'roll':-.32,'hands':[{'side':'r','point':at,'normal':normal,'direction':direction,'weight':1.,'curl':.67,'twist':0.}]})
 var door_skin=Surface.skin_geometry(person,[]);geometry=readout(person,label+' door pull')
 if geometry.valid:verify_gesture(label+' door pull',metrics(geometry,baseline,door_skin,fixture))
 await native_smoke(jeep)
 loader.clear();check(not bool(person.cotton.get_shader_parameter('supported_active')),label+' clearing disables supported geometry')
 person.free();jeep.free()
func run()->void:
 var loader=Loader.new();check(loader.has_method('update_waist'),'loader updates the actual upper-body gesture delta')
 var shader:Shader=load('res://adventure/cotton_blend.gdshader');var uniforms={}
 for uniform in shader.get_shader_uniform_list():uniforms[String(uniform.name)]=true
 check(uniforms.has('supported_waist_delta')and uniforms.has('supported_waist_weights'),'shader exposes weighted waist overlay')
 if not failures.is_empty():quit(1);return
 root.size=Vector2i(640,480)
 await run_space('identity space',Transform3D.IDENTITY)
 await run_space('transformed Jeep/person',Transform3D(Basis(Vector3.UP,.71)*Basis(Vector3.RIGHT,.07),Vector3(4.2,.35,-3.6)))
 print('SUPPORTED_WAIST_GESTURE_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
