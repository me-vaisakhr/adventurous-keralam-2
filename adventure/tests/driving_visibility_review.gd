extends SceneTree
const Person=preload('res://adventure/person_visual.gd')
const Jeep=preload('res://scripts/jeep_visual.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const CameraRig=preload('res://adventure/camera_rig.gd')
class Policy extends RefCounted:
 enum Mode { DRIVING, RIDING, ENTERING, EXITING }
 var mode=Mode.DRIVING
 var seat_id='driver'
 func is_seated()->bool:return true
class Fixture extends Node3D:
 var person
 var jeep
 var walker:CharacterBody3D
 var camera:Camera3D
 var scenery:Node3D
 var policy=Policy.new()
 var camera_rig=CameraRig.new()
 var state={'doorsFitted':true,'doorRight':false,'doorLeft':false,'wet':false,'jeep':{'steered':0.,'accel':0.,'speed':4.,'gear':'2','engine':'running'},'controls':{'key':'on','brake':0.,'throttle':.25,'clutch':0.}}
var output='/tmp/monsoon-driving-visibility'
var stage='current'
var evidence:Array=[]
var sources:Dictionary={}
func _initialize()->void:
 for argument in OS.get_cmdline_user_args():
  if argument.begins_with('--review-output='):output=argument.trim_prefix('--review-output=')
  if argument.begins_with('--review-stage='):stage=argument.trim_prefix('--review-stage=')
 call_deferred('run')
func make_fixture()->Fixture:
 var f=Fixture.new();root.add_child(f)
 f.scenery=Node3D.new();f.add_child(f.scenery)
 f.jeep=Jeep.new();f.add_child(f.jeep);f.jeep.update_top('curtains-up',true)
 f.jeep.pose('gear_lever',Vector3.RIGHT,-.25)
 f.walker=CharacterBody3D.new();f.add_child(f.walker)
 # Match Game→Walker creation at origin, followed by boarding reparenting.
 f.person=Person.new();f.walker.add_child(f.person);f.person.reparent(f.jeep.nodes.body,false);f.person.transform=Layout.root_transform('driver')
 f.camera=Camera3D.new();f.camera.near=.07;f.camera.far=450;f.add_child(f.camera);f.camera.make_current();f.camera_rig.vehicle_view=1
 var environment=WorldEnvironment.new();var sky=Environment.new();sky.background_mode=Environment.BG_COLOR;sky.background_color=Color('#9aada9');sky.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR;sky.ambient_light_color=Color('#d2dedc');sky.ambient_light_energy=.65;environment.environment=sky;f.add_child(environment)
 var light=DirectionalLight3D.new();light.rotation_degrees=Vector3(-42,-35,0);light.light_energy=1.7;light.shadow_enabled=true;f.add_child(light)
 var floor=MeshInstance3D.new();var plane=PlaneMesh.new();plane.size=Vector2(20,20);floor.mesh=plane;var material=StandardMaterial3D.new();material.albedo_color=Color('#77816b');material.roughness=1;floor.material_override=material;floor.position.y=-.025;f.add_child(floor)
 return f
func pose(f:Fixture,steered:float,key:String,action:String='',phase:float=0.0)->void:
 f.state.jeep.steered=steered;f.state.controls.key=key
 f.jeep.pose('steering_wheel',Vector3.UP,steered*16)
 f.jeep.pose('ignition_key',Vector3.BACK,{'off':0.,'on':.55,'heat':1.,'start':1.45}[key])
 f.person.tick(1.0/60);f.person.request_motion('Chair',.2);f.person.pose_driver(f.jeep,f.state,1.0,action,phase);f.camera_rig.update(f,1.0/60)
func capture(f:Fixture,name:String,scenario:Dictionary)->void:
 await process_frame;await RenderingServer.frame_post_draw;await process_frame;await RenderingServer.frame_post_draw
 var path=output+'/'+name+'.png';var result=root.get_texture().get_image().save_png(path)
 var row=scenario.duplicate(true);row['name']=name;row['path']=path;row['saved']=result==OK;row['camera_mask']=f.camera.cull_mask;row['camera_fov']=f.camera.fov;row['camera_near']=f.camera.near;row['camera_position']=str(f.camera.global_position);row['eye_position']=str(f.person.eye_world_position());row['key_reach']=f.person.key_reach;row['first_person_surfaces']=f.person.first_person_body.mesh.get_surface_count();row['grips']=f.person.grip_state.duplicate(true);row['left_palm']=str(f.person.world_point('middle_02_l'));row['right_palm']=str(f.person.world_point('middle_02_r'));evidence.append(row);print('DRIVING_VISIBILITY_CAPTURE ',JSON.stringify(row))
func scenario(name:String,steered:float,key:String,action:String='',phase:float=0.0)->void:
 var f=make_fixture()
 for frame in range(24):pose(f,lerpf(0,steered,frame/23.0),'on')
 for frame in range(72):pose(f,steered,key,action,phase)
 await capture(f,name,{'steered':steered,'key':key,'hand_action':action,'hand_phase':phase})
 if name=='01-neutral-run-fp':
  f.camera.cull_mask=5;f.camera.fov=50;f.camera.global_position=f.jeep.nodes.body.to_global(Vector3(2.65,1.43,.38));f.camera.look_at(f.jeep.nodes.body.to_global(Vector3(.37,1.09,.08)),Vector3.UP);f.jeep.nodes.door_right.visible=false
  await capture(f,'07-external-driver-side',{'steered':steered,'key':key,'view':'exterior side diagnostic with right door hidden for limb visibility'})
 f.free();await process_frame
func run()->void:
 root.size=Vector2i(1280,720);root.title='MONSOON · Driving visibility review';DirAccess.make_dir_recursive_absolute(output)
 sources={'person':FileAccess.get_sha256('res://adventure/person_visual.gd'),'grips':FileAccess.get_sha256('res://adventure/steering_grips.gd'),'camera':FileAccess.get_sha256('res://adventure/camera_rig.gd'),'layout':FileAccess.get_sha256('res://adventure/occupant_layout.gd')}
 await scenario('01-neutral-run-fp',0,'on')
 await scenario('02-held-turn-fp',.1,'on')
 await scenario('03-key-heat-held-turn-fp',.1,'heat')
 await scenario('04-key-start-held-turn-fp',.1,'start')
 await scenario('05-gear-held-turn-fp',.1,'on','gear',.5)
 await scenario('06-handbrake-held-turn-fp',.1,'on','handbrake',.5)
 FileAccess.open(output+'/evidence.json',FileAccess.WRITE).store_string(JSON.stringify({'stage':stage,'sources':sources,'captures':evidence},' '));print('DRIVING_VISIBILITY_COMPLETE ',output);quit()
