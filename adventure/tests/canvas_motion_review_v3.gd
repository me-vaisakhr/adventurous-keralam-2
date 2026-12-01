extends SceneTree
const Service=preload('res://adventure/service_motion.gd')
class Fixture extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var output='res://adventure/review/interaction-v3/'
var directory='/tmp/monsoon-canvas-v3-'+str(OS.get_process_id())
var frames:Array=[]
var stages:Array=[]
var started=0
func _initialize()->void:call_deferred('run')
func run()->void:
 if DisplayServer.get_name()=='headless':push_error('Native renderer required.');quit(1);return
 Engine.max_fps=30;root.size=Vector2i(1100,850);root.content_scale_size=root.size
 DirAccess.make_dir_recursive_absolute(directory);DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(output))
 var world=Node3D.new();root.add_child(world)
 var env=WorldEnvironment.new();var settings=Environment.new();settings.background_mode=Environment.BG_COLOR;settings.background_color=Color('#dce1d6');settings.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR;settings.ambient_light_color=Color.WHITE;settings.ambient_light_energy=.75;env.environment=settings;world.add_child(env)
 var sun=DirectionalLight3D.new();sun.rotation_degrees=Vector3(-50,-35,0);world.add_child(sun)
 var floor=MeshInstance3D.new();var plane=PlaneMesh.new();plane.size=Vector2(20,20);floor.mesh=plane;world.add_child(floor)
 var jeep=Fixture.new();world.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 var canvas=load('res://adventure/canvas_action.gd').new();canvas.setup(jeep)
 var person=load('res://adventure/person_visual.gd').new();world.add_child(person)
 var camera=Camera3D.new();world.add_child(camera);camera.current=true;camera.cull_mask=5;camera.fov=48
 started=Time.get_ticks_usec()
 for action in ['curtains','rear-curtain']:
  var rear=action=='rear-curtain'
  for side in [1.0]if rear else [1.0,-1.0]:
   person.transform=Transform3D(Basis(Vector3.UP,PI if rear else -side*PI/2),Vector3(0,.012,2.16)if rear else Vector3(side*1.18,.012,1.20))
   camera.position=Vector3(2.6,1.7,4.7)if rear else Vector3(side*3.6,1.7,2.85)
   camera.look_at(Vector3(0,1.25,1.5)if rear else Vector3(side*.55,1.25,1.15))
   for opening in [true,false]:
    var label=('rear'if rear else 'right'if side>0 else 'left')+'-'+('roll'if opening else 'unroll')
    stages.append({'label':label,'time':(Time.get_ticks_usec()-started)/1000000.0})
    print('CANVAS_NATIVE_STAGE ',label)
    for frame in range(145):
     var phase=frame/144.0;person.tick(1.0/30)
     person.pose_contacts(Service.sample(action,4.8*phase,opening,Transform3D.IDENTITY,Transform3D.IDENTITY,side))
     var amount=smoothstep(.27,.73,phase);canvas.apply(action,amount if opening else 1-amount,false)
     await process_frame;await RenderingServer.frame_post_draw
     if frame%2==0:
      var path=directory+'/frame-%05d.jpg'%frames.size();root.get_texture().get_image().save_jpg(path,.92)
      frames.append({'file':path,'at':(Time.get_ticks_usec()-started)/1000000.0})
     if frame in [36,72,108]:root.get_texture().get_image().save_png(output+'canvas-'+label+'-%03d.png'%frame)
    canvas.clear()
 var file=FileAccess.open(output+'canvas-frames.json',FileAccess.WRITE);file.store_string(JSON.stringify({'frames':frames,'stages':stages,'directory':directory,'capture':'Native rendered fixture of actual service and canvas motion.'},'  '));file.close()
 print('CANVAS_NATIVE_COMPLETE ',frames.size());quit()
