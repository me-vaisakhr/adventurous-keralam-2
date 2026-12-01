extends SceneTree
const Boarding=preload('res://adventure/boarding_motion.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
const UpperSkin=preload('res://adventure/tests/upper_skin_coverage.gd')
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var person
var jeep
var camera:Camera3D
var sentinel:MeshInstance3D
var result:Array=[]
var failures:Array[String]=[]
var output='res://adventure/review/interaction-v3/'
func _initialize()->void:call_deferred('run')
func mark_upper_skin()->void:
 sentinel.mesh=UpperSkin.mesh(person)
func capture(label:String,save:bool=true)->void:
 mark_upper_skin();sentinel.show();await process_frame;await RenderingServer.frame_post_draw
 var pixels=root.get_texture().get_image();var exposed=UpperSkin.exposed_pixels(pixels)
 if save or exposed>0:pixels.save_png(output+label+'-coverage.png')
 sentinel.hide()
 await process_frame;await RenderingServer.frame_post_draw
 if save or exposed>0:root.get_texture().get_image().save_png(output+label+'.png')
 var row={'phase':label,'exposed_upper_skin_pixels':exposed,'pose_errors':person.pose_errors.duplicate(true)};result.append(row)
 print('COVERAGE_SAMPLE ',row)
 if exposed>0:failures.append(label+' exposes covered upper skin ('+str(exposed)+' pixels)')
func run()->void:
 if DisplayServer.get_name()=='headless':push_error('Actual GPU coverage validation requires the native renderer.');quit(1);return
 root.size=Vector2i(960,800);root.content_scale_size=Vector2i(960,800);DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(output))
 var world=Node3D.new();root.add_child(world)
 var environment=WorldEnvironment.new();var settings=Environment.new();settings.background_mode=Environment.BG_COLOR;settings.background_color=Color('#dce1d6');settings.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR;settings.ambient_light_color=Color.WHITE;settings.ambient_light_energy=.7;environment.environment=settings;world.add_child(environment)
 var sun=DirectionalLight3D.new();sun.rotation_degrees=Vector3(-45,-35,0);world.add_child(sun)
 jeep=Fixtures.new();world.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 jeep.nodes.door_right.rotation.y+=1.25;jeep.nodes.door_left.rotation.y-=1.25
 person=load('res://adventure/person_visual.gd').new();world.add_child(person);await process_frame
 sentinel=MeshInstance3D.new();world.add_child(sentinel);sentinel.material_override=UpperSkin.material();sentinel.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
 camera=Camera3D.new();world.add_child(camera);camera.current=true;camera.fov=48;camera.cull_mask=5
 var short='--baseline-only'in OS.get_cmdline_user_args();var dense='--dense'in OS.get_cmdline_user_args();var steps=120
 if not short and person.supported_cloth.profiles.size()<6:push_error('Validated supported cloth assets are required.');quit(1);return
 for seat_id in ['driver']if short else ['driver','passenger']:
  var side=1.0 if seat_id=='driver'else -1.0
  for exiting in [false,true]:
   person.reparent(jeep.nodes.body,false);person.transform=Layout.root_transform(seat_id)if exiting else Transform3D.IDENTITY
   person.request_motion('Chair'if exiting else 'Standing',.01)
   for warmup in range(40):person.tick(1.0/60)
   if exiting:
    if seat_id=='driver':person.pose_driver(jeep,{'jeep':{'steered':0.,'accel':0.},'controls':{'key':'off','brake':0.}})
    else:person.pose_rider(jeep,seat_id)
   for frame in range(steps+1):
    var t=frame/float(steps);var progress=1-smoothstep(0,1,t)if exiting else smoothstep(0,1,t)
    var pose=Boarding.sample(seat_id,progress);pose.exiting=exiting
    person.transform=Transform3D(Basis(Vector3.UP,float(pose.yaw)),Vector3(pose.hip)-Vector3(0,.975,0))
    person.request_motion('Chair'if float(pose.sit)>.15 else 'Standing',.65);person.tick((3.65 if exiting else 3.35)/steps);person.pose_boarding(jeep,pose)
    if short and(frame%30!=0 or frame==0 or frame==steps):continue
    if not short and not dense and frame%15!=0:continue
    for view in ['right']if short else ['side','front','rear','cabin']:
     camera.fov=65 if view=='cabin'else 48
     var at=Vector3(side*.06,1.66,-.05)if view=='cabin'else Vector3(side*3.5,1.2,.35)if view in ['right','side']else Vector3(side*2.6,1.30,-1.45)if view=='front'else Vector3(side*2.8,1.2,1.65)
     camera.position=at;camera.look_at(Vector3(side*.45,1.01,.14)if view=='cabin'else Vector3(side*.60,.96,.15))
     await capture(seat_id+'-'+('exit'if exiting else 'enter')+'-%03d-'%frame+view,not dense or frame%30==0)
     if failures.size()>=6:break
    if failures.size()>=6:break
   if failures.size()>=6:break
  if failures.size()>=6:break
 var file=FileAccess.open(output+'coverage-results.json',FileAccess.WRITE);file.store_string(JSON.stringify(result,'  '));file.close()
 print('BOARDING_COVERAGE_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
