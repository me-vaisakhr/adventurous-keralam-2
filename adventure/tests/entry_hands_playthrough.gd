extends 'res://adventure/tests/playthrough.gd'
## Focused native review of the real controller. The actor starts at the
## doorway; this is an interaction check, not a traversal demonstration.
const OUTPUT='res://adventure/review/interaction-v3/'
class ReviewCamera extends 'res://adventure/camera_rig.gd':
 var review
 func update(owner,dt:float)->void:
  if review.interior:super.update(owner,dt)
  else:review.place_camera()
var interior=false
var failures:Array[String]=[]
var observations:Array=[]
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func place_camera()->void:
 if game==null or not game.adventure_ready:return
 var body:Node3D=game.jeep.nodes.body
 game.camera.cull_mask=5;game.camera.fov=48
 game.camera.global_position=body.to_global(Vector3(2.8,2.65,3.10))
 game.camera.look_at(body.to_global(Vector3(.70,1.0,.20)))
func shot(label:String)->void:
 await process_frame;await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png(OUTPUT+'entry-hands-'+label+'.png')
 var cloth_profile:String=game.person.supported_cloth.active_profile
 if label in ['first-step','upright-on-peg','blue-inside','red-enters-last']:
  check(cloth_profile=='enter_driver','entry uses the fitted mundu at '+label)
 elif label=='exit-forward-knee':
  check(cloth_profile=='exit_driver','exit uses the reversed fitted mundu')
 elif label.begins_with('interior-'):
  check(cloth_profile=='driver','seated driver uses the pedal-specific mundu at '+label)
 var joints={}
 for side in ['l','r']:
  var hip=game.person.world_point('thigh_'+side);var knee=game.person.world_point('calf_'+side);var foot=game.person.world_point('foot_'+side)
  var axis=(foot-hip).normalized();var bend=(knee-hip).slide(axis)
  joints[side]={'hip':hip,'knee':knee,'ankle':foot,'forward_bend_m':bend.dot(game.person.global_basis.z.normalized())}
 observations.append({'label':label,'cloth_profile':cloth_profile,'progress':game.director.boarding_sample.get('progress',-1),'mode':game.policy.mode,'joints':joints,'grips':game.person.grip_state.duplicate(true)})
 print('ENTRY_HANDS_SHOT ',label)
func run()->void:
 if DisplayServer.get_name()=='headless':push_error('Use the native renderer.');quit(1);return
 for property in root.get_property_list():
  if property.name=='unfocusable':root.set('unfocusable',true)
 root.size=Vector2i(1234,772);root.content_scale_size=root.size
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,30):game.finish(1);return
 game.set_process_input(false);game.notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_IN)
 game.camera_rig=ReviewCamera.new();game.camera_rig.review=self
 DirAccess.make_dir_recursive_absolute(directory);DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUTPUT))
 game.walker.settle(game.director.stance('enter'),game.jeep.rotation.y-PI/2)
 # Finish the first village draw before starting the interaction clock.
 place_camera()
 for warmup in range(3):await process_frame;await RenderingServer.frame_post_draw
 AudioServer.add_bus_effect(0,audio);audio.set_recording_active(true)
 RenderingServer.frame_post_draw.connect(capture_frame);started=Time.get_ticks_usec();recording=true
 stage('Driver entry · blue foot first');game.request_action('enter')
 for milestone in [[.25,'first-step'],[.40,'upright-on-peg'],[.65,'blue-inside'],[.94,'red-enters-last']]:
  var progress=float(milestone[0]);var label=String(milestone[1])
  check(await wait_for(func():return float(game.director.boarding_sample.get('progress',0))>=progress,7),'entry reaches '+label)
  await shot(label)
 check(await wait_for(func():return game.policy.mode==game.policy.Mode.DRIVING,7),'driver entry completes')
 interior=true;game.camera_rig.vehicle_view=1;game.camera_rig.interior_yaw=0;game.camera_rig.interior_pitch=-.65
 stage('Interior hand contact');await create_timer(.4).timeout;await shot('interior-neutral')
 for key in [KEY_A,KEY_D]:
  game.held_keys[key]=true;await create_timer(.7).timeout;await shot('interior-'+('left'if key==KEY_A else 'right'));game.held_keys.clear()
 await create_timer(.4).timeout
 game.request_action('range-reverse');await create_timer(.3).timeout;await shot('interior-gear');await create_timer(.7).timeout
 interior=false;stage('Driver exit · reverse support order');game.request_action('exit')
 check(await wait_for(func():return not game.director.boarding_sample.is_empty()and float(game.director.boarding_sample.get('progress',1))<=.30,7),'exit reaches first-step reversal')
 await shot('exit-forward-knee')
 check(await wait_for(func():return game.policy.is_on_foot(),7),'driver exit completes')
 await shot('on-foot')
 recording=false;audio.set_recording_active(false);var audio_path=directory+'/audio.wav';audio.get_recording().save_to_wav(audio_path)
 var result={'directory':directory,'audio':audio_path,'frames':frames,'stages':stages,'observations':observations,'failures':failures,'duration':(Time.get_ticks_usec()-started)/1000000.0,'scope':'Live driver entry, steering, gear selection and exit with the fitted mundu. Actor staged at doorway.'}
 FileAccess.open(OUTPUT+'entry-hands-playthrough.json',FileAccess.WRITE).store_string(JSON.stringify(result,'  '))
 print('ENTRY_HANDS_PLAYTHROUGH_FAILURES ',failures);game.finish(0 if failures.is_empty()else 1)
