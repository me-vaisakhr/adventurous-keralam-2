extends 'res://scripts/main.gd'
const Walker=preload('res://adventure/walker.gd')
const State=preload('res://adventure/control_state.gd')
const Director=preload('res://adventure/interactions.gd')
const CameraRig=preload('res://adventure/camera_rig.gd')
const Extension=preload('res://adventure/world_extension.gd')
const AdventureHUD=preload('res://adventure/hud.gd')
const SeatLayout=preload('res://adventure/occupant_layout.gd')
const WorldAudio=preload('res://adventure/world_audio.gd')
const World=preload('res://scripts/test_world.gd')
const DriveFeedback=preload('res://adventure/drive_feedback.gd')
var frame_monitor=preload("res://adventure/frame_monitor.gd").new()
var policy=State.new()
var director
var walker:CharacterBody3D
var person:Node3D
var world_extension:Node3D
var camera_rig=CameraRig.new()
var estate_jeep_detail
var adventure_hud:CanvasLayer
var adventure_ready=false
var menu_open=false
var initialized_world=false
var vehicle_collision:StaticBody3D
var roof_collision:CollisionShape3D
var last_recoveries=0
var last_gear='N'
var hand_action=''
var hand_clock=1.0
var waypoint=Vector3(-25,0,0)
var custom_waypoint=false
var objective_marker:Node3D
var cargo_model:Node3D
var cargo_animating=false
var last_job='available'
var intro_clock=0.0
var interaction_marker:MeshInstance3D
var last_sim_notice=''
var sim_notice_until=0.0
var world_audio:Node
var canvas_action=preload('res://adventure/canvas_action.gd').new()
var part_highlight:Node3D
var feedback_presenter=DriveFeedback.new()
var driving_feedback:Dictionary={}
var dashboard_pointer=false
var villagers=preload("res://adventure/villager_profile.gd").new()
var feedback_tone='info'
var water_lift=preload('res://adventure/water_lift.gd').new()
const RiceCalendar=preload('res://adventure/paddy_calendar.gd')
var next_field_sync:=0.
var vegetation=preload("res://scripts/plant_contacts.gd").new()
var tyre_fx=preload("res://adventure/tyre_ground_fx.gd").new()
var foot_in_swing := [false, false]
var reaper=preload('res://adventure/rice_reaping.gd').new()
var pending_transfer=''
var livestock_sync_at:=0.
var sent_livestock_contacts:=false
var transfer_request_until=0.0

var weather=preload("res://adventure/village_weather.gd").new()

func simulation_save_path()->String:
 if World.Chunks.bank:return ProjectSettings.globalize_path('user://estate-voxel-jeep.json')
 if World.Chunks.enabled:return ProjectSettings.globalize_path('user://estate-pilot-jeep.json')
 return ProjectSettings.globalize_path('res://adventure/adventure-progress.json')

func _ready()->void:
 get_viewport().msaa_3d=Viewport.MSAA_DISABLED
 _fit_render_resolution()
 get_viewport().size_changed.connect(_fit_render_resolution)
 var args:=OS.get_cmdline_user_args()
 World.Chunks.enabled=("--estate-pilot" in args or "--estate-voxel" in args or OS.has_feature("estate_showcase")) and not "--original-village" in args
 World.Chunks.bank=null
 if "--estate-voxel" in args and World.Chunks.enabled:
  var state_file:=OS.get_user_data_dir().path_join("estate-drain-v1.json")
  if "--test-session" in args:state_file=OS.get_temp_dir().path_join("estate-drain-"+str(OS.get_process_id())+".json")
  for arg in args:
   if arg.begins_with("--estate-voxel-state="):state_file=arg.trim_prefix("--estate-voxel-state=")
  var bank:=preload("res://adventure/voxel_bank.gd").new()
  if bank.configure(World.Chunks.survey_height,state_file):World.Chunks.bank=bank
  else:push_warning("Drain bank unavailable; using the surveyed estate")
 preload("res://scripts/water_depth.gd").active=true
 super._ready()
 if World.Chunks.enabled:
  estate_jeep_detail=load("res://adventure/estate_jeep_detail.gd").new()
  estate_jeep_detail.setup(jeep)
 get_window().title=ProjectSettings.get_setting('application/config/name')
 world_extension=Extension.new();world_extension.name='Village';add_child(world_extension);world_extension.setup(scenery)
 scenery.trunks_changed.connect(func(_indices):scenery_sent=false)
 add_child(weather)
 scenery.life.day_seconds=1440.
 scenery.start_landscape(not test_session)
 walker=Walker.new();add_child(walker);person=walker.visual
 walker.deep_water.connect(func():tell("Too deep to wade · follow the bank",3.))
 if not test_session:villagers.load_profiles()
 _place_residents()
 apply_villager(villagers.active)
 add_child(vegetation);vegetation.setup(self)
 add_child(tyre_fx)
 add_child(water_lift)
 water_lift.configure(world_extension.field)
 add_child(reaper)
 director=Director.new(self)
 camera.attributes=null;camera.far=450
 scenery.sunlight.shadow_normal_bias=.45
 scenery.sunlight.directional_shadow_mode=DirectionalLight3D.SHADOW_ORTHOGONAL
 scenery.sunlight.directional_shadow_max_distance=48.
 scenery.sunlight.light_angular_distance=0.
 _make_vehicle_collision();_make_cargo();_make_markers();canvas_action.setup(jeep)
 part_highlight=preload('res://adventure/interaction_highlight.gd').new();add_child(part_highlight);part_highlight.setup(jeep,{'tea_cargo':cargo_model})
 world_audio=WorldAudio.new();add_child(world_audio);world_audio.setup(self)
 var wild_birds:=preload('res://scripts/village_birds.gd').new()
 wild_birds.name='WildBirds';add_child(wild_birds);wild_birds.setup(self)
 var cattle_insects:=preload('res://scripts/cattle_insects.gd').new()
 cattle_insects.name='CattleInsects';add_child(cattle_insects);cattle_insects.setup(self)
 var meadow:=preload('res://scripts/village_meadow.gd').new()
 meadow.name='VillageMeadow';add_child(meadow);meadow.setup(self)
 var gardens:=preload('res://scripts/household_gardens.gd').new()
 gardens.name="HouseholdGardens";add_child(gardens);gardens.setup(self)
 var foodweb:=preload('res://scripts/garden_foodweb.gd').new()
 foodweb.name="GardenFoodweb";add_child(foodweb);foodweb.setup(self,gardens)
 var squirrels:=preload('res://scripts/palm_squirrels.gd').new()
 squirrels.name="PalmSquirrels";add_child(squirrels);squirrels.setup(self)
 wild_birds.connect_food_sites(squirrels)
 for reflection in jeep.get_node('MirrorReflections').mirrors:reflection.camera.cull_mask=CameraRig.EXTERIOR_LAYERS
 adventure_hud.action_requested.connect(request_action)
 adventure_hud.resume_requested.connect(func():set_menu(false))
 adventure_hud.quit_requested.connect(func():finish())
 adventure_hud.waypoint_requested.connect(set_waypoint)
 adventure_hud.map_visibility_changed.connect(_map_visibility_changed)
 print('ADVENTURE_LOADING · shared person, jeep and village')

var render_width:=1080.
var frame_sum:=0.
var frame_count:=0
var frame_stamp:=0
var hud_elapsed:=0.
func _pace_rendering()->void:
 var now:=Time.get_ticks_usec()
 if frame_stamp!=0:
  var seconds:float=(now-frame_stamp)*.000001
  if seconds>0. and seconds<.16:
   frame_sum+=seconds
   frame_count+=1
 frame_stamp=now
 if frame_sum<1.25:return
 var mean:=frame_sum/frame_count
 frame_sum=0.;frame_count=0
 var next:=render_width
 if mean>.0178:next=maxf(800.,render_width-96.)
 elif mean<.0145:next=minf(1280.,render_width+64.)
 if next!=render_width:
  render_width=next
  _fit_render_resolution()

func _fit_render_resolution()->void:
 var view:=get_viewport()
 view.scaling_3d_scale=clampf(render_width/maxf(1.,get_window().size.x),.25,1.)

func _place_residents()->void:
 # Stand on the raised verandas alongside the collection and delivery doors.
 _place_resident('Devika','tea_depot',Vector3(1.3,.24,2.95),.15,Color('#27645a'),0.0)
 _place_resident('Leela','tea_shed',Vector3(1.5,.26,-2.88),PI,Color('#985234'),.65)

func _place_resident(resident_name:String,place:String,offset:Vector3,yaw:float,colour:Color,idle_offset:float)->void:
 var landmark:Node3D=world_extension.landmarks[place]
 var resident=preload('res://adventure/village_resident.gd').new()
 resident.name=resident_name
 resident.blouse_colour=colour
 resident.idle_offset=idle_offset
 resident.position=landmark.position+offset+Vector3.UP*World.height_at(landmark.position.x,landmark.position.z)
 resident.rotation.y=yaw
 world_extension.add_child(resident)

func apply_villager(id:String)->void:
 villagers.active=id
 person.select_meera(id!='Ravi')
 person.fit_profile(villagers.people[id],id=="Meera")
 walker.fit_profile(villagers.people[id])
 for resident_id in ['Devika','Leela']:
  var resident=world_extension.get_node(resident_id)
  resident.configure_resident(villagers.people[resident_id],resident_id==id)
 if person.playing_meera:
  var blouse=person.wardrobe.get_node('EverydayClothes').get_active_material(0)
  blouse.albedo_color=Color('#27645a' if id=='Devika' else '#985234' if id=='Leela' else '#883651')

func save_and_play(id:String,values:Array)->void:
 if not policy.is_on_foot() or walker.locked or not id in villagers.people:return
 villagers.people[id]=villagers.clean(values)
 apply_villager(id)
 var saved:bool=test_session or villagers.save_profiles()==OK
 set_menu(false)
 tell(('Playing as '+id) if saved else 'Playing as '+id+' · profile could not be saved')

func build_hud()->void:
 adventure_hud=AdventureHUD.new();add_child(adventure_hud)
 # Base connection diagnostics keep a valid label; the adventure HUD presents
 # their public snapshot instead of the old vehicle-study panels.
 status=Label.new();status.hide();adventure_hud.add_child(status)
 adventure_hud.setup(self)
 adventure_hud.villager_editor.chosen.connect(save_and_play)
func update_hud()->void:pass
func update_camera(_dt:float)->void:pass

func _make_vehicle_collision()->void:
 vehicle_collision=StaticBody3D.new();vehicle_collision.name='JeepContact';vehicle_collision.collision_layer=2;vehicle_collision.collision_mask=0;jeep.add_child(vehicle_collision)
 for item in [[Vector3(1.45,.95,1.45),Vector3(0,.82,-1.04)],[Vector3(1.45,.67,2.0),Vector3(0,.63,.79)],[Vector3(1.49,.78,.09),Vector3(0,1.55,-.30)],[Vector3(1.56,.08,2.20),Vector3(0,1.94,.75)]]:
  var shape=CollisionShape3D.new();var box_shape=BoxShape3D.new();box_shape.size=item[0];shape.shape=box_shape;shape.position=item[1];vehicle_collision.add_child(shape);roof_collision=shape

func _make_cargo()->void:
 cargo_model=Node3D.new();cargo_model.name='TeaCargo';jeep.nodes.body.add_child(cargo_model);cargo_model.position=Vector3(0,.875,1.44)
 var sack=MeshInstance3D.new();var mesh=SphereMesh.new();mesh.radius=.29;mesh.height=.56;mesh.radial_segments=20;mesh.rings=12;sack.mesh=mesh;sack.scale=Vector3(1.32,.85,1.0)
 var mat=StandardMaterial3D.new();mat.albedo_color=Color('#ac9466');mat.roughness=1;sack.material_override=mat;cargo_model.add_child(sack)
 for side in [-1,1]:
  var strap=MeshInstance3D.new();var box_mesh=BoxMesh.new();box_mesh.size=Vector3(.035,.49,.59);strap.mesh=box_mesh;strap.position.x=side*.19
  var band=StandardMaterial3D.new();band.albedo_color=Color('#514b37');band.roughness=.95;strap.material_override=band;cargo_model.add_child(strap)
 var label3=Label3D.new();label3.text='KURINJI  TEA\n30 kg';label3.font_size=36;label3.pixel_size=.0016;label3.position=Vector3(0,.05,.30);label3.modulate=Color('#423c2e');label3.outline_size=0;cargo_model.add_child(label3);cargo_model.visible=false

func tea_delivery_position()->Vector3:
 var target:Dictionary=state.get("deliveryTarget",{"x":70.,"z":0.})
 return Vector3(target.x,0.,target.z)

func tea_delivery_label()->String:
 return str(state.get("deliveryTarget",{}).get("label","weighing shed"))

func _make_markers()->void:
 objective_marker=Node3D.new();objective_marker.name='Destination';add_child(objective_marker)
 var beam=MeshInstance3D.new();var pole=CylinderMesh.new();pole.top_radius=.035;pole.bottom_radius=.035;pole.height=3;beam.mesh=pole;beam.position.y=1.5
 var mat=StandardMaterial3D.new();mat.albedo_color=Color(.75,.60,.30,.20);mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA;mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED;beam.material_override=mat;objective_marker.add_child(beam)
 var badge=Label3D.new();badge.text='◆';badge.font_size=58;badge.pixel_size=.008;badge.position.y=3.2;badge.billboard=BaseMaterial3D.BILLBOARD_ENABLED;badge.modulate=Color('#dbb975');objective_marker.add_child(badge)
 interaction_marker=MeshInstance3D.new();var ring=TorusMesh.new();ring.inner_radius=.06;ring.outer_radius=.082;ring.rings=12;ring.ring_segments=12;interaction_marker.mesh=ring
 var gold=StandardMaterial3D.new();gold.albedo_color=Color('#e3bd75');gold.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED;interaction_marker.material_override=gold;add_child(interaction_marker);interaction_marker.hide()

func _initialize_adventure()->void:
 initialized_world=true;last_recoveries=int(state.get('recoveries',0));last_gear=String(state.jeep.gear);last_job=String(state.job);last_sim_notice=String(state.notice)
 if not custom_waypoint:waypoint=tea_delivery_position() if state.job=='loaded'else Vector3(0,0,0)if state.job=='delivered'else Vector3(-25,0,0)
 handbrake=true;gear='N';key_on=false
 if not state.doorsFitted:send_message({'type':'action','action':'doors-fit'})
 if state.jeep.top=='full':send_message({'type':'action','action':'curtains'})
 walker.settle(director.stance('enter')+jeep.global_basis.x*.35,jeep.rotation.y-PI/2)
 if "--flower-bed" in OS.get_cmdline_user_args():
  for bush in scenery.vegetation_nodes:
   if bush.get_meta("species")=="Thechi":
    walker.settle(bush.global_position+Vector3.BACK*.57,PI)
    camera_rig.yaw=0.;camera_rig.pitch=.52;camera_rig.initialized=false
    break
 adventure_ready=true;tell('The road home · approach the driver door and press E',7)
 if "--flower-bed" in OS.get_cmdline_user_args():tell('Garden flowers · E to interact',5.)
 add_child(frame_monitor)
 print('ADVENTURE_READY · on foot · live jeep · Kerala village')

func _process(dt:float)->void:
 super._process(dt)
 _pace_rendering()
 if not is_instance_valid(walker)or state.is_empty():return
 if not initialized_world:_initialize_adventure()
 weather.tick(self,dt)
 world_extension.valley.check_pole_impacts(state)
 world_extension.valley.update_clock+=dt
 if world_extension.valley.update_clock>=1.:
  world_extension.valley.update_clock=0.
  world_extension.valley.update_board()
 if elapsed>=livestock_sync_at:
  livestock_sync_at=elapsed+.05
  var contacts:Array=[]
  for animal:Node3D in get_tree().get_nodes_in_group(&"village_animals"):
   var at:=animal.global_position
   if Vector2(at.x-jeep.position.x,at.z-jeep.position.z).length_squared()>225.:continue
   var radius:=float(animal.get_meta(&"contact_radius"))
   var axis:=animal.global_basis.x.normalized()
   for part in [-1,0,1]:
    var center:Vector3=at+axis*radius*.55*float(part)
    contacts.append({"x":center.x,"z":center.z,"y":at.y,"r":radius*.46,"h":radius*1.8})
  if not contacts.is_empty() or sent_livestock_contacts:
   send_message({"type":"animals","contacts":contacts})
  sent_livestock_contacts=not contacts.is_empty()
 if elapsed>=next_field_sync:
  send_message({"type":"paddy-water","depths":scenery.life.paddy_depth,"channelRise":scenery.life.channel_rise,"drawdown":preload("res://scripts/water_depth.gd").drawdown})
  next_field_sync=elapsed+1.
 intro_clock+=dt
 if String(state.notice)!=last_sim_notice:
  last_sim_notice=String(state.notice);sim_notice_until=elapsed+5
 if int(state.get('recoveries',0))!=last_recoveries:
  last_recoveries=int(state.get('recoveries',0));director.reset();camera_rig.initialized=false
 var input=Vector2(float(is_held(KEY_D))-float(is_held(KEY_A)),float(is_held(KEY_S))-float(is_held(KEY_W)))
 if menu_open or adventure_hud.is_map_open()or dashboard_pointer or not focused:input=Vector2.ZERO
 if policy.mode==policy.Mode.SERVICE and input.length()>.1:director.cancel_service()
 walker.ground_speed=world_extension.field.walking_factor(walker.position)
 walker.set_controls(input,camera_rig.yaw,is_held(KEY_SHIFT))
 director.tick(dt*float(walker.gait.action));walker.animate(dt);director.apply_pose()
 reaper.update(self,dt if not menu_open and not adventure_hud.is_map_open() else 0.)
 if water_lift.active:water_lift.update(self,dt if not menu_open and not adventure_hud.is_map_open() else 0.)
 water_lift.advance_flow(dt if not menu_open and not adventure_hud.is_map_open() else 0.)
 scenery.life.treading_water=water_lift.active
 if not menu_open and not adventure_hud.is_map_open():tyre_fx.update(self,dt)
 if not menu_open and not adventure_hud.is_map_open():vegetation.tick(dt)
 _water_footfalls()
 world_audio.tick(self,dt)
 if policy.mode==policy.Mode.DRIVING:
  person.request_motion('Chair',.2);person.pose_driver(jeep,presentation_state if not presentation_state.is_empty()else state,1.0,hand_action,hand_clock/.7)
  if String(state.jeep.gear)!=last_gear:hand_action='gear';hand_clock=0;last_gear=String(state.jeep.gear)
 if policy.mode==policy.Mode.RIDING:
  person.request_motion('Chair',.2);person.pose_rider(jeep,policy.seat_id)
 if person.playing_meera:
  person.lower_drape.refresh(dt)
  if policy.is_on_foot() and reaper.action.is_empty() and not water_lift.active and walker.drawing_well==null:person.correct_sari_hands()
  elif director.action in ['enter','exit'] and not director.boarding_sample.is_empty():
   var underway:bool=(director.clock>=1.10 and director.clock<director.duration-1.05) if director.action=='enter' else (director.clock>.90 and director.clock<director.duration-.85)
   if underway:person.correct_sari_hands(director.boarding_sample)
 hand_clock+=dt*float(walker.gait.action)
 if hand_clock>.7:hand_action=''
 if String(state.job)!=last_job:
  last_job=String(state.job)
  if not custom_waypoint:waypoint=tea_delivery_position() if state.job=='loaded'else Vector3(0,0,0)if state.job=='delivered'else Vector3(-25,0,0)
  tell(('Tea secured · follow the marker to the '+tea_delivery_label()) if state.job=='loaded'else 'Delivery complete · ₹120 earned. The lanes are yours.',6)
 if not cargo_animating:
  cargo_model.visible=state.job=='loaded';cargo_model.position=Vector3(0,.875,1.44)
 roof_collision.set_deferred('disabled',state.jeep.top in ['off','frame'])
 if policy.is_on_foot():scenery.rain.global_position=walker.global_position+Vector3(0,15,0)
 objective_marker.position=Vector3(waypoint.x,World.height_at(waypoint.x,waypoint.z),waypoint.z)
 objective_marker.visible=walker.global_position.distance_to(objective_marker.position)>6
 _update_part_highlight();_update_driver_feedback(dt)
 camera_rig.update(self,dt)
 if estate_jeep_detail:estate_jeep_detail.update(jeep,state,camera,policy.is_on_foot())
 hud_elapsed+=dt
 if hud_elapsed>=.055:
  adventure_hud.refresh(self,hud_elapsed);hud_elapsed=0.

func _water_footfalls()->void:
 if walker.locked or not policy.is_on_foot() or person.motion not in ['Walk','Jog']:
  foot_in_swing.fill(false)
  return
 # The ankle rises before each step. Separate lift and contact thresholds
 # keep the planted foot from making repeated waves while weight shifts.
 var stature:float=person.body_scale.y
 for i in 2:
  var point:Vector3=person.world_point('foot_l' if i==0 else 'foot_r')
  var height:float=(point.y-walker.global_position.y)/stature
  if height>.14:
   foot_in_swing[i]=true
  elif height<.11 and foot_in_swing[i]:
   foot_in_swing[i]=false
   var mm:float=scenery.life.surface_depth_mm(point.x,point.z)
   var level:float=world_extension.field.waterline(point)
   if is_finite(level) or mm>1.:
    var at:=point
    at.y=level if is_finite(level) else scenery.height_at(point.x,point.z)+.018
    tyre_fx.throw_fan(at,walker.global_basis.x*(-1. if i==0 else 1.),walker.global_basis.z,.48,true,false)
   world_extension.field.disturb_water(point,.70 if person.motion=='Walk' else 1.)

func _update_part_highlight()->void:
 interaction_marker.hide()
 var current:Dictionary=director.current()
 if policy.is_on_foot()and not current.is_empty()and not menu_open and not adventure_hud.is_map_open():
  var side=1.0 if jeep.nodes.body.to_local(walker.global_position).x>=0 else -1.0
  part_highlight.select(current.id,policy.seat_id,bool(current.enabled),side)
 else:part_highlight.clear()

func _update_driver_feedback(dt:float)->void:
 if not pending_transfer.is_empty()and(String(state.jeep.transfer)==pending_transfer or elapsed>transfer_request_until):pending_transfer=''
 if policy.mode!=policy.Mode.DRIVING:
  feedback_presenter.reset();driving_feedback.clear();return
 var terrain='laterite'
 for road in World.config().roads:
  if World.road_distance(float(state.jeep.x),float(state.jeep.z),road)<=float(road.width)*.5:terrain=String(road.surface);break
 var estate_surface:=World.Chunks.material_at(state.jeep.x,state.jeep.z)
 if not estate_surface.is_empty():terrain=estate_surface
 scenery.life.travel(terrain,absf(float(state.jeep.speed))*minf(dt,.25),Vector2(state.jeep.x,state.jeep.z))
 jeep.get_node("CollisionEffects").tyre_trail(dt,float(state.jeep.speed),terrain,state.wet or scenery.life.moisture>.48)
 driving_feedback=feedback_presenter.update(state,{'connected':connected,'auto_start':auto_start,'auto_start_phase':auto_start_phase,'auto_start_clock':auto_start_clock,'drive_mode':drive_mode,'drive_range':drive_range,'parking':handbrake,'terrain':terrain,'dashboard_pointer':dashboard_pointer},dt)

func send_controls(dt:float)->void:
 # The helper starts in neutral. Preserve the player's visible D/N/R choice
 # when it catches instead of silently forcing every successful start to D.
 if auto_start and state.get('jeep',{}).get('engine','')=='running':
  auto_start=false;gear='1'if drive_range=='D'else drive_range
 var open_parts=PackedStringArray()
 for part in ['bonnet','tailgate','fuelCap','doorLeft','doorRight']:
  if bool(state.get(part,false)):open_parts.append({'bonnet':'bonnet','tailgate':'tailgate','fuelCap':'fuel cap','doorLeft':'passenger door','doorRight':'driver door'}[part])
 var clear=open_parts.is_empty()
 if policy.mode==policy.Mode.DRIVING and not clear and(is_held(KEY_W)or is_held(KEY_UP)):
  tell('Still open: '+', '.join(open_parts)+'. Step out and secure it before driving.')
 if policy.can_drive_input(connected and elapsed-received_at<.75)and not menu_open and not adventure_hud.is_map_open()and not dashboard_pointer and clear:
  super.send_controls(dt);return
 var keys=held_keys;held_keys={};var old_focus=focused;focused=false
 var seated_range=drive_range;drive_range='N'
 super.send_controls(dt)
 drive_range=seated_range;focused=old_focus;held_keys=keys

func tell(words:String,seconds:float=4,tone:String='info')->void:local_feedback=words;feedback_until=elapsed+seconds;feedback_tone=tone
func rice_target()->Dictionary:
 var field=world_extension.field
 var target:Dictionary=field.target_handful(walker.position+walker.global_basis.z*.40)
 if not target.is_empty():
  var offset:Vector3=target.position-walker.position
  if Vector2(offset.x,offset.z).length()>.80:return {}
 return target

func home_options()->Array:
 var options:Array=[]
 for home in scenery.homes.values():options.append_array(home.options(walker.position))
 options.sort_custom(func(a,b):return a.distance<b.distance)
 return options

func furniture_exit()->Dictionary:
 return {"id":"home-stand","label":"Get up from the bed" if walker.resting_on=="bed" else "Stand up from the chair","enabled":true,"reason":"","hint":"E · stand up"}

func field_action()->Dictionary:
 if not walker.resting_on.is_empty():return furniture_exit()
 if not policy.is_on_foot() or walker.locked:return {}
 if World.Chunks.bank:
  var dig:Dictionary=World.Chunks.bank.action(walker.position)
  if not dig.is_empty():return dig
 if world_extension.estate_courtyard:
  var depot:Dictionary=world_extension.estate_courtyard.action(walker.position)
  if not depot.is_empty():return depot
 var fixtures:=home_options()
 if not fixtures.is_empty():return fixtures[0]
 var station:Dictionary=world_extension.valley.nearby(walker.position)
 if not station.is_empty():return station
 if water_lift.nearby(walker.position):return {'id':'water-lift','label':'Vellam theval · tread the water wheel'}
 var bloom:Dictionary=vegetation.flower_action(walker.position)
 if not bloom.is_empty():return bloom
 var field=world_extension.field
 var plot:int=field.nearest(walker.position)
 if plot<0:return {}
 var count:int=field.handful_count()
 if count>=field.SHEAF_SIZE:return {'id':'tie-rice','label':'Tie and lay down the sheaf'}
 if not rice_target().is_empty():return {'id':'cut-rice','label':'Cut a handful of rice · %d/%d held'%[count,field.SHEAF_SIZE]}
 if count>0:return {'id':'tie-rice','label':'Tie the gathered rice'}
 var crop:=RiceCalendar.sample(scenery.life.days,plot,scenery.life.paddy_cut[plot])
 return {'id':'inspect-rice','label':'Inspect paddy · '+String(RiceCalendar.NAMES[crop.stage])}

func on_foot_action(vehicle:Dictionary,field_work:Dictionary)->Dictionary:
 if str(field_work.get("id","")).begins_with("home-"):return field_work
 if vehicle.is_empty() or field_work.get('id') in ['water-lift','pluck-flower','inspect-flowers','irrigation-release','station-switch','reservoir-gauge','repair-feeder']:return field_work
 return vehicle

func request_action(id:String)->void:
 if id=="estate-drain-dig" and policy.is_on_foot() and not walker.locked and World.Chunks.bank:
  var bank=World.Chunks.bank
  if bank.action(walker.position).is_empty():return
  if not bank.rebuild(bank.cuts+1):tell("Cut could not be saved.");return
  world_extension.estate_courtyard.herd.refresh_bank(bank)
  send_message({"type":"voxel-bank"})
  tell("Drain passage cut." if bank.cuts==3 else "Bank cut · "+str(bank.cuts)+"/3")
  return
 if id=="estate-depot-gate" and policy.is_on_foot() and world_extension.estate_courtyard:
  tell(world_extension.estate_courtyard.operate(walker.position));return
 if state.is_empty() or not reaper.action.is_empty() or walker.drawing_well!=null:return
 if not walker.resting_on.is_empty():
  if id=="home-stand":
   walker.leave_furniture()
   set_menu(false)
  elif id=="menu-close":set_menu(false)
  return
 if id.begins_with("home-"):
  if policy.is_on_foot() and not walker.locked:
   var home=scenery.homes.get(int(id.get_slice("-",1)))
   if home:
    var message:String=home.use_fixture(id,walker.position,walker)
    if not message.is_empty():
     if walker.locked:set_menu(false)
     tell(message,3.)
  return
 if id=='toggle-mundu':
  if policy.is_on_foot() and not walker.locked and not person.playing_meera:
   var previous_style:bool=person.mundu_long
   person.toggle_mundu();set_menu(false)
   tell('Mundu untucked' if person.mundu_long else 'Mundu tucked',3.) if previous_style!=person.mundu_long else tell('Other mundu style is still loading.',3.)
  return
 if id.begins_with("find-livestock-"):
  var slot:=int(id.get_slice("-",2))
  var farm=scenery.homes.get(slot)
  if farm:
   var yard=farm.get_node_or_null("HomesteadLivestock")
   if yard:
    set_menu(false);set_waypoint(yard.global_position)
    tell("Livestock shelter marked · enter the compound through its gate.",6)
  return
 if id=='find-valley':
  set_menu(false);set_waypoint(Vector3(-4,0,148));tell("Take Hydel Road to the Irrigation Section Office",5);return
 if id in ['irrigation-release','station-switch','reservoir-gauge','repair-feeder']:
  if policy.is_on_foot() and world_extension.valley.nearby(walker.position).get('id')==id:
   tell(world_extension.valley.operate(id,walker.position),7.)
  return
 if id=='inspect-flowers' and policy.is_on_foot():
  var flower_info:Dictionary=vegetation.flower_action(walker.position)
  if flower_info.has('hint'):tell(flower_info.hint,3.)
  return
 if id=='pluck-flower':
  set_menu(false);vegetation.start_pick();return
 if water_lift.active:
  if id=='stop-water-lift':
   water_lift.stop(self)
   scenery.life.treading_water=water_lift.active
  return
 if id=='water-lift':
  if policy.is_on_foot() and not walker.locked and water_lift.nearby(walker.position):
   set_menu(false)
   water_lift.begin(self)
   scenery.life.treading_water=water_lift.active
  return
 if id=='find-water-lift':
  set_waypoint(water_lift.approach_point())
  set_menu(false)
  tell('Follow the marker to the canal bank · E operates the water wheel',6)
  return
 if id=='inspect-rice':
  var plot:int=world_extension.field.nearest(walker.position)
  if plot>=0 and policy.is_on_foot() and not walker.locked:
   var crop:=RiceCalendar.sample(scenery.life.days,plot,scenery.life.paddy_cut[plot])
   var water:float=scenery.life.paddy_depth[plot]*100.
   var hint:=['Seedlings are growing in the nursery.','Newly planted hills are taking root.','New shoots are filling the rows.','Grain heads are emerging.','The grain is ripening.','Walk up to standing stems to cut a handful.','Cut stubble remains in the bed.','The ground is resting between crops.'][int(crop.stage)] as String
   set_menu(false)
   tell('%s · %s · %.1f cm standing water. %s'%[crop.crop,RiceCalendar.NAMES[crop.stage],water,hint],7)
  return
 if id=='edit-villagers':
  if menu_open and policy.is_on_foot() and not walker.locked:adventure_hud.edit_villagers(villagers)
  return
 if id=='switch-character':
  if adventure_ready and policy.is_on_foot() and not walker.locked:
   var next='Ravi' if person.playing_meera else 'Meera'
   save_and_play(next,villagers.people[next])
  return
 if id=='recover':feedback_presenter.reset();pending_transfer='';body_action('recover');return
 if id=='paddy-next':
  if policy.is_on_foot():
   var message:String=world_extension.field.advance_stage(world_extension.field.nearest(walker.position))
   if not message.is_empty():tell(message,4)
  return
 if id in ['cut-rice','tie-rice']:
  var field=world_extension.field
  if not policy.is_on_foot() or walker.locked or field.nearest(walker.position)<0:return
  if id=='cut-rice':
   var target:=rice_target()
   if target.is_empty() or field.handful_count()>=field.SHEAF_SIZE:return
   reaper.begin(self,id,target)
  elif field.handful_count()>0:
   var at:Vector3=walker.position+walker.global_basis.z*.37
   var ray:=PhysicsRayQueryParameters3D.create(at+Vector3.UP*.7,at-Vector3.UP,1)
   var hit:=get_world_3d().direct_space_state.intersect_ray(ray)
   if hit.has("position"):at=hit.position
   reaper.begin(self,id,{"position":at})
  return
 if id=='village-month':
  scenery.life.next_month();scenery.update_landscape();world_extension.field.refresh()
  if scenery.persistent_life:scenery.life.store()
  tell("Village calendar · "+scenery.life.month(),4)
  return
 if id=='road-maintenance':
  var nearest=World.config().roads[0]
  for road in World.config().roads:
   if World.road_distance(walker.position.x,walker.position.z,road)<World.road_distance(walker.position.x,walker.position.z,nearest):nearest=road
  var index=World.config().roads.find(nearest)
  scenery.life.maintain(index,nearest);scenery.update_landscape()
  if scenery.persistent_life:scenery.life.store()
  tell(String(nearest.name)+" · surface maintained",4)
  return
 if id=='weather':
  weather.mode=(weather.mode+1)%weather.MODES.size()
  tell('Weather · '+weather.MODES[weather.mode],3.)
  return
 if id=='time-of-day':
  weather.next_time(scenery.life)
  return
 if id=='audio':body_action('audio');return
 if id=='menu-close':set_menu(false);return
 if id=='map':
  if not menu_open:adventure_hud.toggle_map()
  return
 if policy.mode==policy.Mode.DRIVING:
  match id:
   'exit':director.request(id)
   'start-stop':
    if state.jeep.engine=='running' or auto_start:feedback_presenter.user_cancelled();key_on=false;auto_start=false;tell('Diesel winding down…'if state.jeep.engine=='running'else 'Starting cancelled · press I to try again')
    else:
     begin_start()
     if auto_start:feedback_until=0 # Live presenter owns heat → crank → catch messages.
   'parking':handbrake=not handbrake;hand_action='handbrake';hand_clock=0
   'drive-auto':drive_mode='automatic';tell('Automatic gearbox selected')
   'drive-manual':drive_mode='manual';tell('Manual gearbox · 1–4 select gears, Shift clutch')
   'range-drive':select_drive_range('D')
   'range-neutral':select_drive_range('N')
   'range-reverse':select_drive_range('R')
   'lights':lights=not lights
   'transfer':
    var choices=['2H','4H','4L'];select_transfer_range(choices[(choices.find(String(state.jeep.transfer))+1)%choices.size()])
   'transfer-2H','transfer-4H','transfer-4L':select_transfer_range(id.trim_prefix('transfer-'))
   _:send_message({'type':'action','action':id})
 else:director.request(id)
 if menu_open and id not in ['weather','audio']:set_menu(false)

func select_drive_range(value:String)->void:
 if policy.mode!=policy.Mode.DRIVING or value not in ['D','N','R']:return
 if not _direction_clear(value):
  tell('Stop before changing direction · hold S to brake, then choose D or R',5,'warning');return
 super.select_drive_range(value)
 hand_action='gear';hand_clock=0
 tell('D · drive selected. W accelerates forward; S brakes.'if value=='D'else 'R · reverse selected. W backs up; S brakes. Stop, then choose D for forward.'if value=='R'else 'N · neutral. Choose D for forward or R for reverse.',5)

func _direction_clear(value:String)->bool:
 var motion_speed=float(state.get('jeep',{}).get('speed',0))
 return value=='N'or not((absf(motion_speed)>.2 and(drive_range=='R')!=(value=='R'))or(value=='D'and motion_speed<-.2)or(value=='R'and motion_speed>.2))

func select_manual_gear(value:String)->void:
 if policy.mode!=policy.Mode.DRIVING or value not in ['R','N','1','2','3','4']:return
 var selected_range='R'if value=='R'else 'N'if value=='N'else 'D'
 if not _direction_clear(selected_range):tell('Stop before changing direction · S brakes, then select the gear',5,'warning');return
 drive_mode='manual';drive_range=selected_range;gear=value;hand_action='gear';hand_clock=0
 tell('Manual · gear '+value+' · Shift clutch · W accelerates · S brakes',4)

func shift_gear(direction:int)->void:
 if policy.mode!=policy.Mode.DRIVING:return
 var choices=['R','N','1','2','3','4'];select_manual_gear(choices[clampi(choices.find(gear)+direction,0,choices.size()-1)])

func select_transfer_range(value:String)->void:
 if policy.mode!=policy.Mode.DRIVING or value not in ['2H','4H','4L']:return
 if absf(float(state.jeep.speed))>.2:tell('Stop before changing transfer range · hold S to brake',5,'warning');return
 if value!='2H'and String(state.jeep.hubs)!='locked':tell('4×4 needs locked front hubs. Park, step out, then use Lock front hubs at a front wheel.',7,'warning');return
 if not pending_transfer.is_empty():tell('Transfer lever moving · wait for the selected range');return
 var positions=['2H','4H','N','4L'];var current=positions.find(String(state.jeep.transfer))
 if current<0:return
 var count=(positions.find(value)-current+positions.size())%positions.size()
 # The bridge operates a four-position lever. Traverse its detents in one
 # ordered TCP burst; intermediate neutral never becomes a driving command.
 for _step in range(count):send_message({'type':'action','action':'transfer'})
 pending_transfer=value if count>0 else '';transfer_request_until=elapsed+1.5
 hand_action='transfer';hand_clock=0
 tell(value+' selected · '+('roads and firm ground'if value=='2H'else 'loose or wet gravel and mud'if value=='4H'else 'slow steep ground and deep mud'),5)

func _sync_pointer()->void:
 Input.mouse_mode=Input.MOUSE_MODE_VISIBLE if dashboard_pointer or menu_open or adventure_hud.is_map_open()else Input.MOUSE_MODE_CAPTURED

func set_menu(value:bool)->void:
 menu_open=value
 if not value:adventure_hud.close_villagers()
 if value:adventure_hud.close_map()
 if value:
  held_keys.clear();throttle_ask=0;steer_ask=0
 _sync_pointer()
func _map_visibility_changed(value:bool)->void:
 if value and menu_open:adventure_hud.close_map();return
 held_keys.clear();throttle_ask=0;steer_ask=0
 _sync_pointer()
func set_waypoint(at:Vector3)->void:
 var limits:Array=World.travel_bounds();waypoint=Vector3(clampf(at.x,float(limits[0])+3,float(limits[1])-3),0,clampf(at.z,float(limits[2])+3,float(limits[3])-3));custom_waypoint=true;tell('Waypoint set · '+str(roundi(Vector2(waypoint.x-walker.position.x,waypoint.z-walker.position.z).length()))+' m')

func ui_snapshot()->Dictionary:
 var snapshot=_journey_snapshot()
 snapshot.merge({'drive_range':drive_range,'signed_speed_kmh':float(state.get('jeep',{}).get('speed',0))*3.6,'transfer':state.get('jeep',{}).get('transfer','2H'),'hubs':state.get('jeep',{}).get('hubs','free'),'pointer_hint':DriveFeedback.POINTER_HINT},true)
 snapshot.merge(driving_feedback,true)
 if director and director.delivery_closeup_active():
  snapshot.prompt="Unloading tea at the estate depot"
  snapshot.action_hint="Space · finish unloading" if director.committed else "Space · finish unloading   Move · cancel"
 if water_lift.active:
  snapshot.prompt=water_lift.status_text()
  snapshot.action_hint='E · return to the bank'
 if is_instance_valid(walker) and walker.drawing_well!=null:
  snapshot.prompt="Drawing water from the well"
  snapshot.action_hint="V · change view   E · finish   Esc · cancel" if World.Chunks.enabled else "Filling the water pot"
 if not reaper.action.is_empty():
  snapshot.prompt='Reaping rice' if reaper.action=='cut-rice' else 'Tying a sheaf'
  snapshot.action_hint='Finish the movement'
 if elapsed<feedback_until:
  snapshot.notice=local_feedback;snapshot.notification_tone=feedback_tone
 elif String(driving_feedback.get('notice','')).is_empty():snapshot.notice=last_sim_notice if elapsed<sim_notice_until else ''
 return snapshot

func _map_heading(seated:bool)->float:
 var forward:=Vector3.FORWARD
 if seated and is_instance_valid(jeep):
  forward=-jeep.global_basis.z
 elif is_instance_valid(walker):
  forward=walker.global_basis.z
  if not walker.locked:
   var motion:Vector3=walker.get_real_velocity()
   if Vector2(motion.x,motion.z).length_squared()>.0025:
    forward=motion
 # The map draws +X to the right and +Z down. Its arrow starts pointing up.
 return Vector2.UP.angle_to(Vector2(forward.x,forward.z))

func _journey_snapshot()->Dictionary:
 var j:Dictionary=state.get('jeep',{});var position=Vector3.ZERO
 if is_instance_valid(walker):position=jeep.position if policy.is_seated()else walker.position
 var current:Dictionary=director.current()if director!=null and adventure_ready else {}
 var actions:Array=director.actions()if director!=null and adventure_ready else []
 if adventure_ready and policy.is_on_foot() and not walker.locked:
  if not person.playing_meera:actions.append({'id':'toggle-mundu','label':('Tuck mundu' if person.mundu_long else 'Untuck mundu')+' · U','enabled':true,'reason':''})
  actions.push_front({'id':'switch-character','label':'Play as Ravi' if person.playing_meera else 'Play as Meera','enabled':true,'reason':''})
  actions.push_front({'id':'edit-villagers','label':'Villagers · edit and play','enabled':true,'reason':''})
 if adventure_ready and policy.is_on_foot() and not walker.locked:
  var plot:int=world_extension.field.nearest(position)
  if plot>=0:
   var crop:=preload("res://adventure/paddy_calendar.gd").sample(scenery.life.days,plot,scenery.life.paddy_cut[plot])
   var stage_name:String=preload("res://adventure/paddy_calendar.gd").NAMES[crop.stage]
   actions.append({'id':'paddy-next','label':'Advance calendar to next rice stage','enabled':true,'reason':''})
   var work:=field_action()
   current=on_foot_action(current,work)
   actions.push_front({'id':'inspect-rice','label':'Inspect paddy · '+stage_name,'enabled':true,'reason':''})
   var count:int=world_extension.field.handful_count()
   actions.append({'id':'cut-rice','label':String(crop.crop)+' · '+('Cut a handful' if crop.stage==5 else stage_name),'enabled':work.get('id')=='cut-rice','reason':'Stand beside ripe rice with a free hand'})
   if count>0:actions.append({'id':'tie-rice','label':'Tie gathered rice · %d handfuls'%count,'enabled':true,'reason':''})
 if adventure_ready and policy.is_on_foot() and not walker.locked:
  var bloom:Dictionary=vegetation.flower_action(position)
  if not bloom.is_empty():
   current=bloom
   actions.push_front(current)
 if adventure_ready and policy.is_on_foot() and not walker.locked and water_lift.nearby(position):
  current={'id':'water-lift','label':'Vellam theval · tread the water wheel','enabled':true,'reason':''}
  actions.push_front(current)
 if adventure_ready and not walker.locked:
  actions.append({'id':'find-water-lift','label':'Mark the paddy water wheel on the map','enabled':true,'reason':''})
 if adventure_ready:
  for slot in [0,1,2]:
   var farm=scenery.homes.get(slot)
   if farm and farm.has_node("HomesteadLivestock"):
    var animal_place:String=["hen coop","cow shed","ox shed"][slot]
    actions.append({"id":"find-livestock-%d"%slot,"label":"Mark the "+animal_place+" on the map","enabled":true,"reason":""})
  actions.append({'id':'find-valley','label':'Mark Hydel Road · Irrigation Section Office','enabled':true,'reason':''})
  if policy.is_on_foot():
   var station:Dictionary=world_extension.valley.nearby(position)
   if not station.is_empty():
    current=station;actions.push_front(station)
 actions.append({'id':'village-month','label':'Advance one month · '+scenery.life.month(),'enabled':true,'reason':''})
 actions.append({'id':'road-maintenance','label':'Maintain nearest road','enabled':policy.is_on_foot(),'reason':'On foot'})
 actions.append({'id':'time-of-day','label':'Advance to next time of day','enabled':true,'reason':''})
 actions.append({'id':'weather','label':'Weather · '+weather.MODES[weather.mode],'enabled':true,'reason':''})
 actions.append({'id':'audio','label':'Toggle vehicle audio','enabled':true,'reason':''});actions.append({'id':'recover','label':'Recover & repair at workshop','enabled':true,'reason':''})
 if adventure_ready and policy.is_on_foot() and not walker.locked:
  var fixtures:=home_options()
  if World.Chunks.bank:
   var dig:Dictionary=World.Chunks.bank.action(position)
   if not dig.is_empty():fixtures.push_front(dig)
  if world_extension.estate_courtyard:
   var depot:Dictionary=world_extension.estate_courtyard.action(position)
   if not depot.is_empty():fixtures.push_front(depot)
  if not fixtures.is_empty():current=fixtures[0];actions.append_array(fixtures)
 if adventure_ready and not walker.resting_on.is_empty():
  current=furniture_exit()
  actions=[current]
 var location='Estate motor works' 
 if position.x>25 and position.x<150:location='Laterite hill lane'if position.z>12 and position.z<70 else 'Naattuvazhi · village road'
 if position.x< -15:location='Kurinji tea depot'
 if position.z>118:location='Kurinji Hydel Road' if position.z<190 else 'Kurinji generating station' if position.z<232 else 'Upper reservoir'
 if Vector2(position.x-70,position.z).length()<12:location='Valley weighing shed'
 if World.Chunks.enabled and position.distance_to(Vector3(32,World.height_at(32,378),378))<15:location='Northern estate depot'
 if Vector2(position.x-85,position.z-31).length()<17:location='Monsoon track'
 if adventure_ready and policy.is_on_foot() and world_extension.field.nearest(position)>=0:location='Paddy fields'
 var objective='Collect tea at Kurinji depot · open the rear and load'
 if state.get('job','available')=='loaded':objective='Deliver the tea · park at the '+tea_delivery_label()
 elif state.get('job','available')=='delivered':objective='Delivery complete · explore the hill and monsoon track'
 var to_canal:bool=custom_waypoint and adventure_ready and waypoint.distance_to(water_lift.approach_point())<1.
 if custom_waypoint:objective='Reach the water wheel on the canal bank' if to_canal else 'Explore · follow your waypoint'
 var drive=policy.mode==policy.Mode.DRIVING;var seated=policy.is_seated()
 return {'mode':policy.label(),'prompt':current.get('label','Approach the jeep')if policy.is_on_foot()else 'Step out · '+SeatLayout.seat(policy.seat_id).label if seated else policy.label(),'action_name':current.get('label','')if policy.is_on_foot()else 'Step out','water_wheel':water_lift.approach_point() if adventure_ready else null,'action_hint':(str(current.hint) if current.has("hint") else "Pick one open bloom" if current.get("id")=="pluck-flower" else 'Tab · field actions' if current.get('id') in ['inspect-rice','water-lift','cut-rice','tie-rice'] else 'Q · next action    Tab · service'if policy.is_on_foot()else 'I · ignition   H · horn   Space · brake   V · camera'if drive else 'E · step out   V · camera'if seated else 'Please wait · complete the movement'),'speed_kmh':absf(float(j.get('speed',0)))*3.6,'gear':gear,'rpm':float(state.get('rpm',0)),'fuel':float(j.get('fuel',0))/45.0,'engine':String(j.get('engine','Connecting')),'ignition':state.get('controls',{}).get('key','off'),'glow':float(j.get('glow',0)),'location':location,'objective':objective,'route_hint':'FOLLOW THE CANAL MARKER' if to_canal else 'FOLLOW THE ESTATE ROAD','objective_distance':Vector2(position.x-waypoint.x,position.z-waypoint.z).length(),'player_position':position,'jeep_position':jeep.position if is_instance_valid(jeep)else Vector3.ZERO,'map_yaw':_map_heading(seated),'nearby_actions':actions,'drive_mode':drive_mode,'parking':handbrake,'wet':state.get('wet',false),'notice':local_feedback if elapsed<feedback_until else last_sim_notice if elapsed<sim_notice_until else '','connected':connected,'menu_open':menu_open,'waypoint':waypoint,'time':weather.period_label(scenery.life.days)+' '+weather.clock_text(scenery.life.days),'weather_label':weather.season(scenery.life.days)+' · '+weather.current}

func finish_cargo_animation()->void:
 cargo_animating=false
 if is_instance_valid(cargo_model):
  cargo_model.visible=state.get('job','available')=='loaded';cargo_model.position=Vector3(0,.875,1.44)
func animate_cargo(progress:float,unloading:bool=false)->void:
 cargo_animating=true;cargo_model.visible=true
 var toward=jeep.global_position-walker.global_position;toward.y=0
 var outside=jeep.nodes.body.to_local(walker.global_position+toward.normalized()*.36+Vector3(0,.94,0));cargo_model.position=outside.lerp(Vector3(0,.875,1.44),1.0-progress if unloading else progress)
 if progress>=.999:cargo_animating=false

func _input(event:InputEvent)->void:
 if event is InputEventKey:
  var code=event.physical_keycode if event.physical_keycode!=0 else event.keycode
  if event.pressed:held_keys[code]=true;focused=true
  else:held_keys.erase(code)
  if code==KEY_ALT:
   dashboard_pointer=event.pressed;held_keys.clear();throttle_ask=0;steer_ask=0;_sync_pointer();return
  if not event.pressed or event.echo:return
  if event.ctrl_pressed or event.meta_pressed or event.alt_pressed:return
  if is_instance_valid(walker) and walker.drawing_well!=null and World.Chunks.enabled and not menu_open:
   var well=walker.drawing_well
   if code==KEY_V:well.close_view=not well.close_view;return
   if code==KEY_ESCAPE:well.finish_well(false);return
   if code==KEY_E or code==KEY_F:well.finish_well(true);return
  if code==KEY_F4:
   frame_monitor.visible=not frame_monitor.visible;return
  if code==KEY_SPACE and not menu_open and director and director.delivery_closeup_active():
   director.skip_delivery_closeup();get_viewport().set_input_as_handled();return
  if code==KEY_ESCAPE:
   if adventure_hud.is_map_open():adventure_hud.close_map()
   else:set_menu(not menu_open)
   return
  if code==KEY_TAB:set_menu(not menu_open);return
  if code==KEY_M:
   if not menu_open:adventure_hud.toggle_map()
   return
  if menu_open or adventure_hud.is_map_open()or dashboard_pointer:return
  if not adventure_ready:return
  match code:
   KEY_E,KEY_F:
    if water_lift.active:request_action('stop-water-lift')
    elif policy.is_seated():request_action('exit')
    else:
     var item:Dictionary=on_foot_action(director.current(),field_action())
     if not item.is_empty():request_action(item.id)
   KEY_Q:
    if policy.is_on_foot():director.cycle()
    elif policy.mode==policy.Mode.DRIVING:shift_gear(-1)
   KEY_I:if policy.mode==policy.Mode.DRIVING:request_action('start-stop')
   KEY_SPACE:if policy.mode==policy.Mode.DRIVING:request_action('parking')
   KEY_U:if policy.is_on_foot():request_action('toggle-mundu')
   KEY_V:camera_rig.cycle(policy.is_seated())
   KEY_T:request_action('weather')
   KEY_F8:request_action('audio')
   KEY_F9,KEY_BACKSPACE:request_action('recover')
   _:
    if policy.mode!=policy.Mode.DRIVING:return
    match code:
     KEY_L:request_action('lights')
     KEY_B:request_action('wiper')
     KEY_J:request_action('transfer')
     KEY_COMMA:request_action('indicator-left')
     KEY_PERIOD:request_action('indicator-right')
     KEY_1,KEY_2,KEY_3,KEY_4:select_manual_gear(str(code-KEY_0))
     KEY_N:select_drive_range('N')
     KEY_R:select_drive_range('R')
     KEY_EQUAL,KEY_PAGEUP:shift_gear(1)
     KEY_MINUS,KEY_PAGEDOWN:shift_gear(-1)
     KEY_G,KEY_Y,KEY_O,KEY_P,KEY_F1,KEY_F3,KEY_F2,KEY_U:tell('Park and step out to reach the exterior controls. E leaves the jeep.')
 elif event is InputEventMouseMotion:
  if not dashboard_pointer and not menu_open and not adventure_hud.is_map_open()and(Input.mouse_mode==Input.MOUSE_MODE_CAPTURED or Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT)):camera_rig.mouse(event.relative,policy.is_seated())
 elif event is InputEventMouseButton and event.pressed:
  if event.button_index==MOUSE_BUTTON_LEFT and not dashboard_pointer and not menu_open and not adventure_hud.is_map_open()and get_viewport().gui_get_hovered_control()==null:Input.mouse_mode=Input.MOUSE_MODE_CAPTURED
  elif event.button_index==MOUSE_BUTTON_WHEEL_UP and not dashboard_pointer and not menu_open and not adventure_hud.is_map_open():camera_rig.zoom(-.35)
  elif event.button_index==MOUSE_BUTTON_WHEEL_DOWN and not dashboard_pointer and not menu_open and not adventure_hud.is_map_open():camera_rig.zoom(.35)

func _notification(what:int)->void:
 super._notification(what)
 if what in [NOTIFICATION_APPLICATION_FOCUS_OUT,NOTIFICATION_WM_WINDOW_FOCUS_OUT]:dashboard_pointer=false;Input.mouse_mode=Input.MOUSE_MODE_VISIBLE
 elif what in [NOTIFICATION_APPLICATION_FOCUS_IN,NOTIFICATION_WM_WINDOW_FOCUS_IN]and is_instance_valid(adventure_hud):_sync_pointer()
