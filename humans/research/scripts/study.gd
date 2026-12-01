extends Node3D
const ASSETS="res://humans/research/assets/"
var actor_asset:="recorded-actor.glb"
var actor:Node3D
var player:AnimationPlayer
var camera:Camera3D
var cloth:MeshInstance3D
var cloth_material:ShaderMaterial
var clips:Array
var caches:Array
var selected:=0
var phase:=0.0
var playing:=true
var playback_speed:=1.0
var speed_label:Label
var orbit:=0.18
var elevation:=0.10
var distance:=3.4
var dragging:=false
var source_visible:=false
var source_mesh:MeshInstance3D
var timeline:HSlider
var status:Label
var updating:=false
var animation_name:StringName
var choices:OptionButton
var play_button:Button
var shirt_choices:OptionButton
var shirt_style:=1
var reviewing:=false
var fold_style:=0
var fold_choices:OptionButton
var garment_style:=0
var garment_choices:OptionButton
var router
var gestures
var face
var dressing_shirts:Array=[]
var dressing_pending:=-1
var face_toggle:CheckButton
var gesture_choices:OptionButton
var floor_motion_bridge:=false
var transition_textures:Dictionary={}
var active_cache:Dictionary
var research_note:Label
var props:Node3D
var props_reposition:=true
var view_target:=Vector3(0,.85,0)
const SHIRT_NODES=["StudyShirt","StudyShirtRolled","StudyShirtShort"]

func _ready()->void:
 reviewing="--review-detail" in OS.get_cmdline_user_args()or "--review" in OS.get_cmdline_user_args()or "--review-shirts" in OS.get_cmdline_user_args()or "--review-standing" in OS.get_cmdline_user_args()or "--review-actions" in OS.get_cmdline_user_args()or "--review-pilot" in OS.get_cmdline_user_args()or "--review-wardrobe" in OS.get_cmdline_user_args()
 DisplayServer.window_set_title("MONSOON · Captured seated pose · static WIP"if "--captured"in OS.get_cmdline_user_args()else "MONSOON · Motion study 11 · coverage preview")
 clips=JSON.parse_string(FileAccess.get_file_as_string(ASSETS+("dressing-clips.json"if "--dressing"in OS.get_cmdline_user_args()else "contact-motion-clips.json"if "--experimental-vault"in OS.get_cmdline_user_args()and FileAccess.file_exists(ASSETS+"contact-motion-clips.json")else "gesture-motion-clips.json"if "--gestures"in OS.get_cmdline_user_args()else "recorded-clips.json")))
 caches=JSON.parse_string(FileAccess.get_file_as_string(ASSETS+("dressing-clips.json"if "--dressing"in OS.get_cmdline_user_args()else "cloth-clips.json")))
 for cache in caches:
  for motion in clips:
   if motion.label==cache.label:
    cache.duration=float(motion.frames.size()-1)/float(motion.get("fps",60));cache.pose_frames=motion.frames.size()
    for field in ["prop","provenance","loop","review_phase"]:
     if motion.has(field):cache[field]=motion[field]
 actor=load(ASSETS+"recorded-actor.glb").instantiate();add_child(actor)
 _finish_materials(actor)
 player=_find_player(actor)
 if player==null:push_error("Recorded actor has no animation player");return
 _environment();_interface()
 if "--gestures"in OS.get_cmdline_user_args():gestures=load("res://humans/research/scripts/standing_gestures.gd").new(self)
 if "--face"in OS.get_cmdline_user_args():face=load("res://humans/research/scripts/facial_presence.gd").new()
 source_mesh=MeshInstance3D.new();add_child(source_mesh)
 var source_mat=StandardMaterial3D.new();source_mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED;source_mat.albedo_color=Color(.95,.52,.16);source_mat.no_depth_test=true;source_mesh.material_override=source_mat
 _select_clip(0 if "--dressing"in OS.get_cmdline_user_args()else 2 if caches.size()>2 else 0)
 if "--dressing"in OS.get_cmdline_user_args()and "--fold-demo"in OS.get_cmdline_user_args():_load_clip(1)
 _select_shirt(1)
 if gestures and "--arms-crossed"in OS.get_cmdline_user_args():gestures.choice=1;gesture_choices.select(1)
 if "--short-sleeves" in OS.get_cmdline_user_args():_select_shirt(2)
 if "--long-sleeves" in OS.get_cmdline_user_args():_select_shirt(0)
 if "--jog" in OS.get_cmdline_user_args():_select_clip(1)
 if "--walk" in OS.get_cmdline_user_args():_select_clip(0)
 if "--actions" in OS.get_cmdline_user_args():_select_clip(3)
 var arguments=OS.get_cmdline_user_args()
 if "--motion"in arguments:
  var at=arguments.find("--motion")
  if at+1<arguments.size():
   for index in range(caches.size()):
    if String(caches[index].label).to_lower()==arguments[at+1].to_lower():_select_clip(index);break
 if "--folded"in arguments:_select_garment(1)
 if "--standing" in OS.get_cmdline_user_args():_select_clip(2);orbit=0;_camera()
 if "--side" in OS.get_cmdline_user_args():orbit=-PI/2 if "--dressing"in OS.get_cmdline_user_args()else PI/2;_camera()
 if "--leg-demo"in OS.get_cmdline_user_args():orbit=-.8;_camera()
 if "--paused" in OS.get_cmdline_user_args():playing=false;play_button.text="Play"
 if "--closeup"in arguments:camera.size=1.4;view_target=Vector3(0,.40,.20);_camera()
 DisplayServer.window_move_to_foreground()
 if "--transitions"in arguments:
  var initial=selected;router=load("res://humans/research/scripts/motion_router.gd").new(self);_load_clip(2)
  if initial!=2:router.request(initial)
 if "--face-view"in arguments:view_target=Vector3(0,1.53,0);camera.size=.62;orbit=.12;_camera()
 print("STUDY_READY · locomotion and four activity studies")
 if "--dressing"in OS.get_cmdline_user_args():print("DRESSING_READY · 21 · nested front tuck · ",caches[selected].label)
 if "--write-movie" in OS.get_cmdline_args():
  DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_ALWAYS_ON_TOP,true);DisplayServer.window_move_to_foreground()
 if "--review-detail" in OS.get_cmdline_user_args():_review_detail()
 elif "--review-pilot" in OS.get_cmdline_user_args():_review_pilot()
 elif "--review-wardrobe" in OS.get_cmdline_user_args():_review_wardrobe()
 elif "--review-actions" in OS.get_cmdline_user_args():_review_actions()
 elif "--review-standing" in OS.get_cmdline_user_args():_review_standing()
 elif "--review-shirts" in OS.get_cmdline_user_args():_review_shirts()
 elif "--review" in OS.get_cmdline_user_args():_review()

func _finish_materials(node:Node)->void:
 if node is MeshInstance3D:
  for surface in range(node.mesh.get_surface_count()):
   var original=node.get_active_material(surface)
   if original is StandardMaterial3D:
    var material=original.duplicate() as StandardMaterial3D
    material.transparency=BaseMaterial3D.TRANSPARENCY_DISABLED;material.albedo_color.a=1
    if String(node.name).contains("StudyBody"):material.albedo_color=Color("b68866");material.roughness=.56 if "--face"in OS.get_cmdline_user_args()else .65;material.cull_mode=BaseMaterial3D.CULL_BACK
    if "--face"in OS.get_cmdline_user_args()and String(node.name)=="Eyes":material.roughness=.18;material.metallic_specular=.65
    if String(node.name).contains("Hair")or String(node.name).contains("Brows"):
     material.albedo_color=Color("211a14");material.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR;material.alpha_scissor_threshold=.35;material.cull_mode=BaseMaterial3D.CULL_DISABLED
    node.set_surface_override_material(surface,material)
 for child in node.get_children():_finish_materials(child)

func _find_player(node:Node)->AnimationPlayer:
 if node is AnimationPlayer:return node
 for child in node.get_children():
  var found:=_find_player(child)
  if found:return found
 return null

func _environment()->void:
 var env=WorldEnvironment.new();var settings=Environment.new();settings.background_mode=Environment.BG_COLOR;settings.background_color=Color(.30,.36,.33);settings.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR;settings.ambient_light_color=Color("dce6df");settings.ambient_light_energy=.35;settings.ssao_enabled=true;settings.ssao_radius=.12;settings.ssao_intensity=1.4;settings.tonemap_mode=Environment.TONE_MAPPER_FILMIC;env.environment=settings;add_child(env)
 var sun=DirectionalLight3D.new();sun.rotation_degrees=Vector3(-40,-35,0);sun.light_energy=1.2;sun.shadow_enabled=true;sun.directional_shadow_max_distance=10;sun.shadow_bias=.03;sun.shadow_normal_bias=.3;add_child(sun)
 var fill=DirectionalLight3D.new();fill.rotation_degrees=Vector3(-25,140,0);fill.light_energy=.5;add_child(fill)
 var floor=MeshInstance3D.new();floor.name="StudioGround";var plane=PlaneMesh.new();plane.size=Vector2(200,200);floor.mesh=plane;var mat=StandardMaterial3D.new();mat.albedo_color=Color("b9bfab");mat.roughness=1;floor.material_override=mat;floor.position.y=-.032;floor.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF;add_child(floor)
 var stage=MeshInstance3D.new();stage.name="StudioStage";var stage_mesh=CylinderMesh.new();stage_mesh.top_radius=1.8;stage_mesh.bottom_radius=1.81;stage_mesh.height=.034;stage_mesh.radial_segments=96;stage.mesh=stage_mesh;stage.position.y=-.017
 var stage_material=StandardMaterial3D.new();stage_material.albedo_color=Color("d3d4be");stage_material.roughness=.95;stage.material_override=stage_material;stage.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF;add_child(stage)
 if "--transitions"in OS.get_cmdline_user_args():floor.position.y=0;stage.hide()
 camera=Camera3D.new();camera.projection=Camera3D.PROJECTION_ORTHOGONAL;camera.size=2.15;camera.near=.03;add_child(camera);_camera()

func _interface()->void:
 var canvas=CanvasLayer.new();add_child(canvas)
 var panel=PanelContainer.new();panel.position=Vector2(28,28);panel.custom_minimum_size=Vector2(330,0);canvas.add_child(panel)
 var theme=Theme.new();theme.set_color("font_color","CheckButton",Color("35594a"));theme.set_color("font_hover_color","CheckButton",Color("203d31"));theme.set_color("font_pressed_color","CheckButton",Color("203d31"))
 for state in ["normal","hover","pressed"]:
  var button_style=StyleBoxFlat.new();button_style.bg_color=Color("35594a")if state=="normal"else Color("466d5b");button_style.set_corner_radius_all(5);button_style.content_margin_top=6;button_style.content_margin_bottom=6;button_style.content_margin_left=8;button_style.content_margin_right=8;theme.set_stylebox(state,"Button",button_style);theme.set_stylebox(state,"OptionButton",button_style)
 for state in ["normal","hover","pressed"]:theme.set_stylebox(state,"CheckButton",StyleBoxEmpty.new())
 panel.theme=theme
 var style=StyleBoxFlat.new();style.bg_color=Color("f5f2e8");style.corner_radius_top_left=12;style.corner_radius_top_right=12;style.corner_radius_bottom_left=12;style.corner_radius_bottom_right=12;style.content_margin_left=22;style.content_margin_right=22;style.content_margin_top=20;style.content_margin_bottom=20;panel.add_theme_stylebox_override("panel",style)
 var box=VBoxContainer.new();box.add_theme_constant_override("separation",14);panel.add_child(box)
 var heading=Label.new();heading.text="MONSOON / MUNDU DRESSING · 21 · WIP"if "--dressing"in OS.get_cmdline_user_args()else "MONSOON / FACIAL PRESENCE · 17 · WIP"if "--face"in OS.get_cmdline_user_args()else "MONSOON / REFERENCE POSES · 16 · WIP"if "--gestures"in OS.get_cmdline_user_args()else "MONSOON / MOTION TRANSITIONS · 13 · WIP"if "--transitions"in OS.get_cmdline_user_args()else "MONSOON / SEATED SUPPORT · 12 · WIP"if "--captured"in OS.get_cmdline_user_args()else "MONSOON / MOTION STUDY · 11 · WIP";heading.add_theme_color_override("font_color",Color("35594a"));box.add_child(heading)
 var title=Label.new();title.text="Shirt & mundu";title.add_theme_font_size_override("font_size",28);title.add_theme_color_override("font_color",Color("203d31"));box.add_child(title)
 var description=Label.new();description.text="Reference-led wearing & folding\nFixed adult choreography study"if "--dressing"in OS.get_cmdline_user_args()else "Recorded motion · cloth drape study\nFixed adult study / first character";description.add_theme_color_override("font_color",Color("52685a"));box.add_child(description)
 choices=OptionButton.new();choices.add_item("Walk");choices.add_item("Jog");choices.add_item("Standing");choices.add_item("Chair · sit and rise");choices.add_item("Floor · sit cross-legged");choices.add_item("Jump · takeoff and landing");choices.add_item("Table · safety vault");choices.item_selected.connect(_select_clip);box.add_child(choices)
 if "--dressing"in OS.get_cmdline_user_args():
  choices.clear();choices.add_item("Mundu udukkal · wear and secure");choices.add_item("Madakki kuthu · fold up");choices.add_item("Let down · unfold")
 garment_choices=OptionButton.new();garment_choices.add_item("Mundu · full length");garment_choices.add_item("Mundu · folded");garment_choices.item_selected.connect(_select_garment);box.add_child(garment_choices)
 if "--dressing"in OS.get_cmdline_user_args():garment_choices.hide()
 shirt_choices=OptionButton.new();shirt_choices.add_item("Shirt · full sleeves");shirt_choices.add_item("Shirt · rolled sleeves");shirt_choices.add_item("Shirt · half sleeves");shirt_choices.item_selected.connect(_select_shirt);box.add_child(shirt_choices)
 if "--gestures"in OS.get_cmdline_user_args():
  gesture_choices=OptionButton.new();gesture_choices.add_item("Standing · relaxed hands");gesture_choices.add_item("Standing · arms crossed");gesture_choices.add_item("Hands · open and close");gesture_choices.item_selected.connect(func(index):gestures.choice=index);box.add_child(gesture_choices)
 fold_choices=OptionButton.new();fold_choices.add_item("Fold · loose front pouch");fold_choices.add_item("Fold · gathered front tuck");fold_choices.item_selected.connect(func(index):fold_style=index;_select_garment(garment_style));box.add_child(fold_choices)
 play_button=Button.new();play_button.text="Pause";play_button.pressed.connect(_toggle_play);box.add_child(play_button)
 timeline=HSlider.new();timeline.min_value=0;timeline.max_value=1;timeline.step=.001;timeline.value_changed.connect(func(value):if not updating:playing=false;play_button.text="Play";phase=value;_pose());box.add_child(timeline)
 speed_label=Label.new();speed_label.text="Playback speed · %0.2f×"%_action_rate();speed_label.add_theme_color_override("font_color",Color("52685a"));box.add_child(speed_label)
 var speed=HSlider.new();speed.min_value=.25;speed.max_value=2.0;speed.step=.25;speed.value=1;speed.value_changed.connect(func(value):playback_speed=value;speed_label.text="Playback speed · %0.2f×"%(value*_action_rate()));box.add_child(speed)
 var views=HBoxContainer.new();box.add_child(views)
 for pair in [["Front",0.0],["Side",-PI/2 if "--dressing"in OS.get_cmdline_user_args()else PI/2],["Back",PI]]:
  var button=Button.new();button.text=pair[0];button.pressed.connect(func():orbit=pair[1];_camera());views.add_child(button)
 if "--gestures"in OS.get_cmdline_user_args()or "--dressing"in OS.get_cmdline_user_args():
  for focus in ["Face","Hands","Body"]:
   var focus_button=Button.new();focus_button.text=focus;focus_button.pressed.connect(func():view_target=Vector3(0,1.53,0)if focus=="Face"else Vector3(0,1.18,0)if focus=="Hands"else Vector3(0,.85,0);camera.size=.58 if focus=="Face"else 1.0 if focus=="Hands"else 2.15;_camera());views.add_child(focus_button)
 if "--face"in OS.get_cmdline_user_args():
  var alive=CheckButton.new();face_toggle=alive;alive.text="Alive face";alive.button_pressed=true;alive.toggled.connect(func(value):if face:face.enabled=value;face.apply());box.add_child(alive)
 if "--dressing"in OS.get_cmdline_user_args():
  var next=Button.new();next.text="Next action";next.tooltip_text="Finish this movement and continue";next.pressed.connect(func():_select_clip(2 if selected==1 else 1));box.add_child(next)
 var source=CheckButton.new();source.text="Show original recorded skeleton";source.toggled.connect(func(value):source_visible=value;_pose());box.add_child(source)
 if "--dressing"in OS.get_cmdline_user_args():source.hide()
 status=Label.new();status.add_theme_color_override("font_color",Color("52685a"));box.add_child(status)
 var help=Label.new();help.text="Drag to orbit · scroll to zoom\nSpace: play / pause";help.add_theme_color_override("font_color",Color("52685a"));box.add_child(help)
 var note=Label.new();note.text="Research build: one fixed body.\nCMU recorded motion / NSF EIA-0196217.\nNot a completed configurable wardrobe.";note.add_theme_font_size_override("font_size",13);note.add_theme_color_override("font_color",Color("52685a"));box.add_child(note);research_note=note

func _select_clip(index:int)->void:
 if "--dressing"in OS.get_cmdline_user_args()and not active_cache.is_empty()and phase<.999 and ((index==1 and selected in [0,2])or(index==2 and selected==1)):
  dressing_pending=index;choices.select(selected);playing=true;play_button.text="Pause";return
 if router!=null:router.request(index)
 else:_load_clip(index)

func _load_clip(index:int)->void:
 selected=index;phase=0;choices.select(index);_build_props(caches[index])
 if cloth:cloth.hide();cloth.queue_free()
 cloth=MeshInstance3D.new();add_child(cloth)
 var cache:Dictionary=caches[index]
 var garment="long"if garment_style==0 else "folded"
 var profile=ASSETS+(("dressing-guides/"if "--dressing-guides"in OS.get_cmdline_user_args()else "dressing/")+String(cache.label)+".json"if "--dressing"in OS.get_cmdline_user_args()else "wardrobe/"+String(cache.label)+"-"+garment+".json")
 if "--physics-pilot"in OS.get_cmdline_user_args():
  var pilot=ASSETS+"physics-pilots/"+String(cache.label)+"-"+garment+".json"
  if FileAccess.file_exists(pilot):profile=pilot
 if "--drape-pilot"in OS.get_cmdline_user_args():
  var pilot=ASSETS+"drape-pilots/"+String(cache.label)+"-"+garment+".json"
  if FileAccess.file_exists(pilot):profile=pilot
 if "--static-drape"in OS.get_cmdline_user_args():
  var pilot=ASSETS+("static-calibrated/"if "--calibrated"in OS.get_cmdline_user_args()else "static-pilots/")+String(cache.label)+"-"+garment+".json"
  if FileAccess.file_exists(pilot):profile=pilot
 if "--hem-pilot"in OS.get_cmdline_user_args():
  var pilot=ASSETS+"hem-pilots/"+String(cache.label)+"-"+garment+".json"
  if FileAccess.file_exists(pilot):profile=pilot
 if "--tailored"in OS.get_cmdline_user_args():
  var pilot=ASSETS+"tailored-pilots/"+String(cache.label)+"-"+garment+".json"
  if FileAccess.file_exists(pilot):profile=pilot
 if "--projected"in OS.get_cmdline_user_args():
  var pilot=ASSETS+"projected-pilots/"+String(cache.label)+"-"+garment+".json"
  if FileAccess.file_exists(pilot):profile=pilot
 if ("--captured"in OS.get_cmdline_user_args()or "--transitions"in OS.get_cmdline_user_args())and String(cache.label)=="Floor"and not floor_motion_bridge:
  profile=ASSETS+"seated-capture/Floor-"+garment+".json"
  assert(FileAccess.file_exists(profile),"The captured preview requires a matching garment profile for both states")
 if "--transitions"in OS.get_cmdline_user_args()and String(cache.label)=="Floor"and floor_motion_bridge:profile=ASSETS+"transition-cloth/Floor-"+garment+".json"
 if "--contact-cloth"in OS.get_cmdline_user_args():
  var contact_profile=ASSETS+"physical-contacts/"+String(cache.label)+"-"+garment+".json"
  if FileAccess.file_exists(contact_profile):
   var candidate=JSON.parse_string(FileAccess.get_file_as_string(contact_profile))
   if candidate.get("validated_contacts",false)or "--review-unvalidated"in OS.get_cmdline_user_args():profile=contact_profile
 if "--gestures"in OS.get_cmdline_user_args()and String(cache.label)=="Standing":
  var stance_profile=ASSETS+"gesture-standing/Standing-"+garment+".json"
  if FileAccess.file_exists(stance_profile):
   var stance=JSON.parse_string(FileAccess.get_file_as_string(stance_profile))
   if stance.get("validated_contacts",false)or "--review-unvalidated"in OS.get_cmdline_user_args():profile=stance_profile
 if "--bound-vault"in OS.get_cmdline_user_args()and String(cache.label)=="Vault":profile=ASSETS+"vault-bound/Vault-"+garment+".json"
 if "--guided-vault"in OS.get_cmdline_user_args()and String(cache.label)=="Vault":profile=ASSETS+"vault-guided/Vault-"+garment+".json"
 if "--vault-cache-folder"in OS.get_cmdline_user_args()and String(cache.label)=="Vault":
  var cli=OS.get_cmdline_user_args();profile=ASSETS+cli[cli.find("--vault-cache-folder")+1]+"/Vault-"+garment+".json"
 assert(FileAccess.file_exists(profile),"Garment cache missing for selected action")
 cache=JSON.parse_string(FileAccess.get_file_as_string(profile));assert(int(cache.frames)==int(caches[index].pose_frames),"Garment and action clocks disagree")
 var required_actor:String="transition-actor-dressing.glb"if "--dressing"in OS.get_cmdline_user_args()else "transition-actor-face.glb"if "--face"in OS.get_cmdline_user_args()else "transition-actor-contact.glb"if "--experimental-vault"in OS.get_cmdline_user_args()and FileAccess.file_exists(ASSETS+"transition-actor-contact.glb")else "transition-actor-gestures.glb"if "--gestures"in OS.get_cmdline_user_args()else "transition-actor.glb"if "--transitions"in OS.get_cmdline_user_args()else cache.get("actor_asset","recorded-actor.glb")
 if required_actor!=actor_asset:
  if actor:actor.hide();actor.queue_free()
  actor=load(ASSETS+required_actor).instantiate();add_child(actor);_finish_materials(actor);player=_find_player(actor);actor_asset=required_actor;dressing_shirts.clear()
 if player:
  var target=("SupportedFloor"+garment).to_lower()if "--transitions"in OS.get_cmdline_user_args()and cache.get("static_drape",false)else String(cache.get("animation_key",cache.label)).to_lower()
  for name in player.get_animation_list():
   if String(name).to_lower().contains(target):animation_name=name;break
  player.play(animation_name);player.pause()
 else:assert(bool(cache.get("static_actor",false)),"Animated actor is missing its animation player")
 active_cache=cache;garment_choices.select(garment_style)
 if speed_label:speed_label.text="Playback speed · %0.2f×"%(playback_speed*_action_rate())
 if research_note:
  research_note.text="Your video references · authored transitions.\nFixed-body animation study.\nScrub to inspect each step."if "--dressing"in OS.get_cmdline_user_args()else "Reference stance and hands: authored.\nWalk/jog: CMU recorded motion.\nCloth fit checked for this fixed body."if gestures else "Seated pose: IZTECH CLS · CC BY 4.0.\nCloth and hand contact: authored fit.\nStatic review · unfinished wardrobe."if cache.has("capture")else "Research build: one fixed body.\nCMU recorded motion / NSF EIA-0196217.\nNot a completed configurable wardrobe."
 DisplayServer.window_set_title("MONSOON · Mundu dressing 21"if "--dressing"in OS.get_cmdline_user_args()else "MONSOON · Facial presence 17"if "--face"in OS.get_cmdline_user_args()else "MONSOON · Reference poses 16 · hand contact"if "--gestures"in OS.get_cmdline_user_args()else "MONSOON · Motion transitions 13 · preview"if "--transitions"in OS.get_cmdline_user_args()else "MONSOON · Seated support 12 · static preview"if active_cache.has("capture")else "MONSOON · Seated mundu · static preview"if active_cache.get("static_drape",false)else "MONSOON · Motion study 11 · coverage preview")
 var cols:int=cache.cols;var rows:int=cache.rows
 fold_choices.visible=cache.has("fold_variants");fold_choices.select(fold_style)
 var file:String=cache.file
 if cache.has("fold_variants"):file=cache.fold_variants["pouch"if fold_style==0 else "gathered"]
 var texture:ImageTexture
 if "--transitions"in OS.get_cmdline_user_args()and transition_textures.has(file):texture=transition_textures[file]
 else:
  var data=FileAccess.get_file_as_bytes(ASSETS+file);assert(data.size()==cols*rows*int(cache.frames)*12,"Cloth cache dimensions disagree")
  texture=ImageTexture.create_from_image(Image.create_from_data(cols*rows,int(cache.frames),false,Image.FORMAT_RGBF,data))
  if "--transitions"in OS.get_cmdline_user_args():transition_textures[file]=texture
 cloth_material=ShaderMaterial.new();cloth_material.shader=load("res://humans/research/scripts/cached_cotton.gdshader");cloth_material.set_shader_parameter("position_cache",texture);cloth_material.set_shader_parameter("columns",cols);cloth_material.set_shader_parameter("rows",rows);cloth_material.set_shader_parameter("frame_count",int(cache.frames));cloth_material.set_shader_parameter("inner_columns",int(cache.get("inner_columns",0)));cloth_material.set_shader_parameter("folded",bool(cache.get("folded",false)));cloth_material.set_shader_parameter("dressing_sheet","--dressing"in OS.get_cmdline_user_args());cloth_material.set_shader_parameter("physical_hem_border",bool(cache.get("physical_hem_border",false)));cloth_material.set_shader_parameter("continuous_wrap",cache.get("construction","")=="single-rectangular-wrap");cloth_material.set_shader_parameter("kara_at_start",bool(cache.get("kara_at_start",false)));cloth_material.set_shader_parameter("fold_kara",Vector3(.055,.075,.105)if fold_style==0 else Vector3(.58,.43,.17));cloth.material_override=cloth_material
 var vertices=PackedVector3Array();var uv=PackedVector2Array();var indices=PackedInt32Array()
 for j in range(rows):
  for i in range(cols):vertices.append(Vector3.ZERO);uv.append(Vector2(float(i)/(cols-1),float(j)/(rows-1)))
 var inner:int=int(cache.get("inner_columns",0))
 for j in range(rows-1):
  for i in range(cols-1):
   if inner>0 and i==inner-1:continue
   var a=j*cols+i;indices.append_array(PackedInt32Array([a,a+1,a+1+cols,a,a+1+cols,a+cols]))
  if inner>0:
   var a=j*cols+inner-1;var b=j*cols;indices.append_array(PackedInt32Array([a,b,b+cols,a,b+cols,a+cols]))
 var arrays=[];arrays.resize(Mesh.ARRAY_MAX);arrays[Mesh.ARRAY_VERTEX]=vertices;arrays[Mesh.ARRAY_TEX_UV]=uv;arrays[Mesh.ARRAY_INDEX]=indices
 var mesh=ArrayMesh.new();mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays);cloth.mesh=mesh;cloth.custom_aabb=AABB(Vector3(-1,-.2,-1),Vector3(2,2.5,2));cloth.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_DOUBLE_SIDED
 if shirt_choices:_select_shirt(shirt_style)
 if router!=null:
  cloth.position=actor.position
  if props_reposition:props.position=actor.position
 var standing:=String(cache.label)=="Standing"
 play_button.disabled=standing;timeline.editable=not standing
 playing=not standing and not reviewing
 if active_cache.get("static_drape",false):
  phase=float(active_cache.static_pose_phase);playing=false;play_button.disabled=true;timeline.editable=false
 play_button.text="Pause"if playing else "Play"
 _pose()

func _pose()->void:
 var duration=float(caches[selected].duration)
 if player:player.seek(1.0/float(active_cache.get("fps",60))+(0.0 if active_cache.get("static_drape",false)and "--transitions"in OS.get_cmdline_user_args()else phase*duration),true)
 if gestures:gestures.apply()
 if face:face.bind(actor);face.apply()
 if "--dressing"in OS.get_cmdline_user_args():_dressing_pose()
 cloth_material.set_shader_parameter("phase",phase)
 updating=true;timeline.value=phase;updating=false
 var provenance="authored contact study"if String(caches[selected].get("provenance","")).begins_with("Authored")else "recorded timing"
 status.text="%0.2f / %0.2f s · %s"%[phase*float(caches[selected].duration),float(caches[selected].duration),provenance]
 if String(caches[selected].label)=="Standing":status.text="Reference stance · articulated hands"if gestures else "Standing fit · authored neutral pose"
 if active_cache.get("static_drape",false):status.text="Captured seated pose · "+("folded drape"if garment_style==1 else "full-length drape")if active_cache.has("capture")else "Static seated drape · preview only"
 if "--dressing"in OS.get_cmdline_user_args():
  for beat in active_cache.get("phases",[]):
   if phase*duration>=float(beat[0])and phase*duration<=float(beat[1]):status.text="%0.2f / %0.2f s · %s"%[phase*duration/_action_rate(),duration/_action_rate(),String(beat[2])];break
 var source_clip:Dictionary={}
 for candidate in clips:
  if candidate.label==caches[selected].label:source_clip=candidate;break
 source_mesh.visible=source_visible and not source_clip.get("source_frames",[]).is_empty() and String(caches[selected].label)!="Standing"
 if source_mesh.visible:
  var frames:Array=source_clip.source_frames;var f:Dictionary=frames[min(int(phase*(frames.size()-1)),frames.size()-1)];var parents:Dictionary=source_clip.source_parents
  var mesh=ImmediateMesh.new();mesh.surface_begin(Mesh.PRIMITIVE_LINES)
  for name in parents:
   if not f.has(name)or not f.has(parents[name]):continue
   for key in [name,parents[name]]:
    var p:Array=f[key];mesh.surface_add_vertex(Vector3(p[0],p[2],-p[1]))
  mesh.surface_end();source_mesh.mesh=mesh

func _dressing_meshes(node:Node)->void:
 if node is MeshInstance3D and String(node.name).begins_with("StudyShirt")and node.find_blend_shape_by_name("DressingLift")>=0:dressing_shirts.append(node)
 for child in node.get_children():_dressing_meshes(child)

func _dressing_pose()->void:
 if dressing_shirts.is_empty():_dressing_meshes(actor)
 var lift:Array=active_cache.get("shirt_lift",[])
 if lift.is_empty():return
 var position=phase*float(lift.size()-1);var a=int(position);var b=min(a+1,lift.size()-1);var value=lerp(float(lift[a]),float(lift[b]),position-a)
 for mesh in dressing_shirts:
  mesh.set_blend_shape_value(mesh.find_blend_shape_by_name("DressingLift"),value)
  var tuck_index=mesh.find_blend_shape_by_name("DressingTuck")
  if tuck_index>=0:
   var tuck:Array=active_cache.get("shirt_tuck",[])
   mesh.set_blend_shape_value(tuck_index,0.0 if tuck.is_empty()else lerp(float(tuck[a]),float(tuck[b]),position-a))

func _action_rate()->float:
 return [1.40,1.0,1.50][selected]if "--dressing"in OS.get_cmdline_user_args()else 1.0

func _process(delta:float)->void:
 if face:face.bind(actor);face.tick(delta)
 if router!=null and router.tick(delta):return
 if gestures and String(caches[selected].label)=="Standing":
  _pose();gestures.apply(delta)
  if gesture_choices:gesture_choices.disabled=false
 elif gesture_choices:gesture_choices.disabled=true
 if playing and not reviewing and cloth_material:
  var next_phase=phase+delta*playback_speed*_action_rate()/float(caches[selected].duration)
  if bool(caches[selected].get("loop",true)):phase=fposmod(next_phase,1)
  else:
   phase=min(next_phase,1)
   if phase>=1:
    playing=false;play_button.text="Replay"
    if router!=null and String(caches[selected].label)in ["Jump","Vault"]:router.request(2)
    if "--dressing"in OS.get_cmdline_user_args()and dressing_pending>=0:
     var next=dressing_pending;dressing_pending=-1;_load_clip(next)
  _pose()

func _camera()->void:
 camera.position=Vector3(sin(orbit)*distance,1.05+elevation,cos(orbit)*distance);camera.position+=view_target-Vector3(0,.85,0);camera.look_at(view_target)

func _unhandled_input(event:InputEvent)->void:
 if event is InputEventMouseButton:
  if event.button_index==MOUSE_BUTTON_LEFT:dragging=event.pressed
  if event.pressed and event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:camera.size=clamp(camera.size+(-.12 if event.button_index==MOUSE_BUTTON_WHEEL_UP else .12),.7,3.5)
 if event is InputEventMouseMotion and not Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):dragging=false
 if event is InputEventMouseMotion and dragging:orbit-=event.relative.x*.008;elevation=clamp(elevation+event.relative.y*.004,-.4,1);_camera()
 if event is InputEventKey and event.pressed and event.keycode==KEY_SPACE:_toggle_play()

func _toggle_play()->void:
 if router!=null and not router.active()and String(caches[selected].label)in ["Chair","Floor"]:router.request(2);return
 if router!=null and router.active():
  router.paused=not router.paused;play_button.text="Play"if router.paused else "Pause";return
 if reviewing or active_cache.get("static_drape",false)or String(caches[selected].label)=="Standing":return
 if phase>=1:phase=0;_pose()
 playing=not playing
 play_button.text="Pause"if playing else "Play"

func _review()->void:
 DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_ALWAYS_ON_TOP,true)
 DisplayServer.window_move_to_foreground()
 playing=false;play_button.text="Play"
 for index in range(2):
  _select_clip(index)
  for fraction in [0.0,.25,.5,.75]:
   phase=fraction;_pose()
   for view in [["front",0.0],["side",PI/2],["back",PI]]:
    orbit=view[1];_camera();await get_tree().process_frame;await RenderingServer.frame_post_draw
    get_viewport().get_texture().get_image().save_png("res://humans/research/review/native-%s-%s-%s.png"%[index,int(fraction*100),view[0]])
 print("NATIVE_REVIEW_READY");get_tree().quit()

func _select_shirt(index:int)->void:
 shirt_style=index;shirt_choices.select(index)
 var found:=actor.find_children("StudyShirt*","MeshInstance3D",true,false)
 assert(found.size()==6,"Expected three regular and three front-tucked shirts")
 var wanted:String=SHIRT_NODES[index]+("Folded"if bool(active_cache.get("folded",false))and not "--dressing"in OS.get_cmdline_user_args()else "")
 for node in found:node.visible=String(node.name)==wanted

func _review_shirts()->void:
 DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_ALWAYS_ON_TOP,true)
 DisplayServer.window_move_to_foreground()
 playing=false;play_button.text="Play"
 for style in [1,2]:
  _select_shirt(style)
  for clip in range(2):
   _select_clip(clip)
   for fraction in [0.0,.25,.5,.75]:
    phase=fraction;_pose()
    for view in [["front",0.0],["side",PI/2],["back",PI]]:
     orbit=view[1];_camera();await get_tree().process_frame;await RenderingServer.frame_post_draw
     get_viewport().get_texture().get_image().save_png("res://humans/research/review/shirt-%s-%s-%s-%s.png"%[style,clip,int(fraction*100),view[0]])
 print("SHIRT_REVIEW_READY · 48 poses")
 get_tree().quit()

func _review_standing()->void:
 playing=false;orbit=0
 _select_clip(2)
 for variant in [0,1]:
  fold_style=variant;_select_clip(2)
  for sleeve in [1,2]:
   _select_shirt(sleeve)
   for view in [["front",0.0],["side",PI/2],["back",PI]]:
    orbit=view[1];_camera();await get_tree().process_frame;await RenderingServer.frame_post_draw
    get_viewport().get_texture().get_image().save_png("res://humans/research/review/standing-%s-%s-%s.png"%[variant,sleeve,view[0]])
 print("STANDING_REVIEW_READY")
 get_tree().quit()

func _prop_box(parent:Node3D,size:Vector3,position_at:Vector3,color:Color)->void:
 var box=MeshInstance3D.new();var geometry=BoxMesh.new();geometry.size=size;box.mesh=geometry;box.position=position_at
 var mat=StandardMaterial3D.new();mat.albedo_color=color;mat.roughness=.8;box.material_override=mat;parent.add_child(box)

func _build_props(cache:Dictionary)->void:
 props_reposition=true
 if "--transitions"in OS.get_cmdline_user_args()and cache.get("prop",{}).is_empty()and props!=null:
  props_reposition=false;view_target=Vector3(0,.85,0);camera.size=2.75 if String(cache.label)=="Jump"else 2.15;_camera();return
 if props:props.hide();props.queue_free()
 props=Node3D.new();add_child(props);view_target=Vector3(0,.85,0)
 if camera:camera.size=2.15
 if String(cache.label)=="Jump":camera.size=2.75;view_target=Vector3(0,1.0,0)
 var prop:Dictionary=cache.get("prop",{})
 if not prop.is_empty():
  var p:Array=prop.get("position",[0,0,0]);var center=Vector3(p[0],p[1],p[2]);var kind:String=prop.kind
  if kind=="chair":
   var width:float=prop.width;var depth:float=prop.depth;var h:float=prop.seat_height;var wood=Color("715340")
   _prop_box(props,Vector3(width,.044,depth),center-Vector3(0,.022,0),wood)
   for x in [-1,1]:
    for z in [-1,1]:_prop_box(props,Vector3(.042,h,.042),Vector3(center.x+x*(width/2-.035),h/2-.025,center.z+z*(depth/2-.035)),wood)
    _prop_box(props,Vector3(.04,.55,.04),center+Vector3(x*(width/2-.035),.25,-depth/2+.025),wood)
   for y in [.17,.36]:_prop_box(props,Vector3(width,.075,.032),center+Vector3(0,y,-depth/2+.025),wood)
  elif kind=="table":
   var width:float=prop.width;var depth:float=prop.depth;var h:float=prop.height;var wood=Color("80624b")
   _prop_box(props,Vector3(width,.044,depth),center-Vector3(0,.022,0),wood)
   for x in [-1,1]:
    for z in [-1,1]:_prop_box(props,Vector3(.06,h,.06),Vector3(center.x+x*(width/2-.07),h/2-.025,center.z+z*(depth/2-.07)),wood)
   view_target=Vector3(.20,.85,.15);camera.size=2.65
  elif kind=="mat":
   _prop_box(props,Vector3(1.25,float(prop.get("thickness",.004)),1.15),center,Color("7e947e"));view_target=Vector3(0,.65,.15);camera.size=2.2
 _camera()

func _review_actions()->void:
 playing=false
 for index in range(3,caches.size()):
  _select_clip(index)
  for fraction in [0.0,.3,float(caches[index].get("review_phase",.5)),.75,1.0]:
   phase=fraction;_pose()
   for view in [["front",0.0],["side",PI/2]]:
    orbit=view[1];_camera();await get_tree().process_frame;await RenderingServer.frame_post_draw
    get_viewport().get_texture().get_image().save_png("res://humans/research/review/action-%s-%s-%s.png"%[caches[index].label,int(fraction*100),view[0]])
 print("ACTION_REVIEW_READY");get_tree().quit()

func _review_pilot()->void:
 garment_style=1 if "--folded"in OS.get_cmdline_user_args()else 0;_select_clip(3)
 for fraction in [0.0,.35,.7,1.0]:
  phase=fraction;_pose()
  for view in [["front",0.0],["side",PI/2]]:
   orbit=view[1];_camera();await get_tree().process_frame;await RenderingServer.frame_post_draw
   get_viewport().get_texture().get_image().save_png("res://humans/research/review/pilot-Chair-%s-%s-%s.png"%["folded"if garment_style else "long",int(fraction*100),view[0]])
 print("PILOT_REVIEW_READY");get_tree().quit()

func _review_wardrobe()->void:
 for index in range(caches.size()):
  for style in [0,1]:
   garment_style=style;_select_clip(index)
   for fraction in [0.0,float(caches[index].get("review_phase",.5)),1.0]:
    phase=fraction;_pose()
    for view in [["front",0.0],["side",PI/2]]:
     orbit=view[1];_camera();await get_tree().process_frame;await RenderingServer.frame_post_draw
     get_viewport().get_texture().get_image().save_png("res://humans/research/review/wardrobe-%s-%s-%s-%s.png"%[caches[index].label,style,int(fraction*100),view[0]])
 print("WARDROBE_REVIEW_READY");get_tree().quit()

func _select_garment(index:int)->void:
 var saved_phase=phase;var saved_playing=playing;var saved_size=camera.size;var saved_target=view_target
 garment_style=index;_load_clip(selected);phase=float(active_cache.static_pose_phase)if active_cache.get("static_drape",false)else saved_phase;playing=false if active_cache.get("static_drape",false)else saved_playing;camera.size=saved_size;view_target=saved_target;_camera();_pose()
 play_button.text="Replay"if phase>=1 and not bool(caches[selected].get("loop",true))else("Pause"if playing else "Play")

func _review_detail()->void:
 playing=false
 if "--closeup"in OS.get_cmdline_user_args():camera.size=1.4;view_target=Vector3(0,.40,.20)
 for fraction in ([float(active_cache.static_pose_phase)]if active_cache.get("static_drape",false)else [0.0,.16,.34,.5,.68,.85,1.0]):
  phase=fraction;_pose()
  for view in [["front",0.0],["threequarter",PI/4],["side",PI/2],["left",-PI/2],["back",PI],["above",0.0],["lowfront",0.0],["lowside",PI/2],["lowback",PI]]:
   orbit=view[1];_camera()
   if view[0]=="above":camera.position=view_target+Vector3(0,2,1);camera.look_at(view_target)
   if String(view[0]).begins_with("low"):camera.position=Vector3(sin(orbit)*3.0,.20,cos(orbit)*3.0);camera.look_at(Vector3(0,.20,.12))
   await get_tree().process_frame;await RenderingServer.frame_post_draw
   get_viewport().get_texture().get_image().save_png("res://humans/research/review/detail-%s%s-%s-%s-%s.png"%[("captured-"if "--captured"in OS.get_cmdline_user_args()else "projected-"if "--projected"in OS.get_cmdline_user_args()else "tailored-"if "--tailored"in OS.get_cmdline_user_args()else "calibrated-"if "--calibrated"in OS.get_cmdline_user_args()else "hem-"if "--hem-pilot"in OS.get_cmdline_user_args()else "static-"if "--static-drape"in OS.get_cmdline_user_args()else "drape-"if "--drape-pilot"in OS.get_cmdline_user_args()else "physics-"if "--physics-pilot"in OS.get_cmdline_user_args()else ""),caches[selected].label,garment_style,int(fraction*100),view[0]])
 print("DETAIL_REVIEW_READY");get_tree().quit()
