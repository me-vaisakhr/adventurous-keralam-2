extends SceneTree
## Development preview only: reads partial offline outputs without installing
## them as game assets or treating them as a validated result.
const Boarding=preload('res://adventure/boarding_motion.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const UpperSkin=preload('res://adventure/tests/upper_skin_coverage.gd')
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
func _initialize()->void:call_deferred('run')
func run()->void:
 var args=OS.get_cmdline_user_args();var directory=args[0];var profile=args[1]
 var requested=int(args[2])if args.size()>2 else -1
 var path=directory+'/'+profile+'.partial.positions.f32'
 if not FileAccess.file_exists(path):path=directory+'/'+profile+'.positions.f32'
 var seed_mode='--seed'in args
 if seed_mode:path=directory+'/'+profile+'-seed.f32'
 var bytes=FileAccess.get_file_as_bytes(path);var frames=bytes.size()/(5390*12)
 if frames<1:push_error('No complete preview frames.');quit(1);return
 var index=frames-1 if requested<0 else mini(requested,frames-1)
 var pose_index=index
 var pose_argument=args.find('--pose')
 if pose_argument>=0:pose_index=int(args[pose_argument+1])
 if seed_mode:
  var roots=FileAccess.get_file_as_bytes(directory+'/'+profile+'-roots.f32').to_float32_array();var r=index*12
  var transform=Transform3D(Basis(Vector3(roots[r],roots[r+1],roots[r+2]),Vector3(roots[r+3],roots[r+4],roots[r+5]),Vector3(roots[r+6],roots[r+7],roots[r+8])),Vector3(roots[r+9],roots[r+10],roots[r+11])).affine_inverse()
  var world_points=bytes.slice(index*5390*12,(index+1)*5390*12).to_float32_array();var points=PackedVector3Array()
  for vertex in range(5390):points.append(transform*Vector3(world_points[vertex*3],world_points[vertex*3+1],world_points[vertex*3+2]))
  bytes=points.to_byte_array();frames=1;index=0
 root.size=Vector2i(1000,850);root.content_scale_size=root.size
 var world=Node3D.new();root.add_child(world)
 var env=WorldEnvironment.new();var settings=Environment.new();settings.background_mode=Environment.BG_COLOR;settings.background_color=Color('#dce1d6');settings.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR;settings.ambient_light_color=Color.WHITE;settings.ambient_light_energy=.7;env.environment=settings;world.add_child(env)
 var sun=DirectionalLight3D.new();sun.rotation_degrees=Vector3(-45,-35,0);world.add_child(sun)
 var jeep=Fixtures.new();world.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 jeep.nodes.door_right.rotation.y+=1.25;jeep.nodes.door_left.rotation.y-=1.25
 var person=load('res://adventure/person_visual.gd').new();world.add_child(person)
 var seat='passenger'if 'passenger'in profile else 'driver';var side=-1.0 if seat=='passenger'else 1.0
 var phase=pose_index/180.0;var pose=Boarding.sample(seat,1-phase if profile.begins_with('exit')else phase)
 person.transform=Transform3D(Basis(Vector3.UP,float(pose.yaw)),Vector3(pose.hip)-Vector3(0,.975,0));person.tick(1.0/60)
 person.pose_boarding(jeep,pose)
 if profile=='driver':
  person.transform=Layout.root_transform('driver')
  for frame in range(30):person.tick(1.0/60);person.pose_driver(jeep,{'jeep':{'steered':0.},'controls':{'brake':pose_index/4.0,'key':'off'}})
 elif profile=='passenger':person.transform=Layout.root_transform('passenger');person.pose_rider(jeep,'passenger')
 # A source snapshot can replay the precise rig used by the offline solver,
 # even while a later choreography candidate is being edited independently.
 var input_argument=args.find('--input')
 if input_argument>=0:
  var source_dir=String(args[input_argument+1]);var metadata:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(source_dir+'/manifest.json'));var source:Dictionary={}
  for item in metadata.profiles:
   if item.id==profile:source=item
  if source.has('pose'):
   var roots=FileAccess.get_file_as_bytes(source_dir+'/'+String(source.roots)).to_float32_array();var r=pose_index*12
   person.transform=Transform3D(Basis(Vector3(roots[r],roots[r+1],roots[r+2]),Vector3(roots[r+3],roots[r+4],roots[r+5]),Vector3(roots[r+6],roots[r+7],roots[r+8])),Vector3(roots[r+9],roots[r+10],roots[r+11]))
   var poses=FileAccess.get_file_as_bytes(source_dir+'/'+String(source.pose)).to_float32_array();var first=pose_index*int(metadata.bone_count)*12
   for bone in range(int(metadata.bone_count)):
    var k=first+bone*12
    person.rig.set_bone_pose(bone,Transform3D(Basis(Vector3(poses[k],poses[k+1],poses[k+2]),Vector3(poses[k+3],poses[k+4],poses[k+5]),Vector3(poses[k+6],poses[k+7],poses[k+8])),Vector3(poses[k+9],poses[k+10],poses[k+11])))
   person.rig.force_update_all_bone_transforms()
   var actual=preload('res://adventure/tests/skinned_surface_audit.gd').skin_geometry(person,[]).points;var expected=FileAccess.get_file_as_bytes(source_dir+'/'+String(source.skin)).to_float32_array();var maximum=0.0
   for vertex in range(actual.size()):
    var k=(pose_index*actual.size()+vertex)*3
    maximum=maxf(maximum,Vector3(actual[vertex]).distance_to(Vector3(expected[k],expected[k+1],expected[k+2])))
   print('PREVIEW_FROZEN_SKIN_REPLAY_MAX ',maximum)
   if maximum>.0001:push_error('Preview body does not match the solver input.');quit(1);return
 var texture=ImageTexture.create_from_image(Image.create_from_data(5390,frames,false,Image.FORMAT_RGBF,bytes.slice(0,frames*5390*12)))
 person.cotton.set_shader_parameter('supported_cache',texture);person.cotton.set_shader_parameter('supported_frames',frames);person.cotton.set_shader_parameter('supported_phase',index/float(maxi(1,frames-1)));person.cotton.set_shader_parameter('supported_active',true)
 var sentinel:MeshInstance3D
 if '--coverage'in args:
  sentinel=MeshInstance3D.new();world.add_child(sentinel);sentinel.mesh=UpperSkin.mesh(person);sentinel.material_override=UpperSkin.material();sentinel.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF;sentinel.hide()
 var coverage_failures=[]
 var camera=Camera3D.new();world.add_child(camera);camera.current=true;camera.cull_mask=5;camera.fov=48
 for view in ['side','front','rear','cabin']:
  camera.fov=65 if view=='cabin'else 48
  camera.position=Vector3(side*.06,1.66,-.05)if view=='cabin'else Vector3(side*3.5,1.2,.35)if view=='side'else Vector3(side*2.6,1.30,-1.45)if view=='front'else Vector3(side*2.8,1.2,1.65)
  camera.look_at(Vector3(side*.45,1.01,.14)if view=='cabin'else Vector3(side*.60,.96,.15))
  await process_frame;await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png('/tmp/supported-cloth-'+('seed-'if seed_mode else '')+profile+'-%03d-'%pose_index+view+'.png')
  if sentinel:
   sentinel.show();await process_frame;await RenderingServer.frame_post_draw
   var image=root.get_texture().get_image();var exposed=UpperSkin.exposed_pixels(image)
   image.save_png('/tmp/supported-cloth-'+profile+'-%03d-'%pose_index+view+'-coverage.png');sentinel.hide()
   print('SUPPORTED_CLOTH_PREVIEW_COVERAGE ',{'profile':profile,'pose':pose_index,'view':view,'exposed_upper_skin_pixels':exposed})
   if exposed>0:coverage_failures.append(view)
 print('SUPPORTED_CLOTH_PREVIEW ',profile,' frame ',pose_index,' / ',frames,' coverage failures ',coverage_failures);quit(0 if coverage_failures.is_empty()else 1)
