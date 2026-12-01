extends Node3D
const SAVE_PATH='res://humans/profile.json'
const PRESETS={
 'Ravi · shirt & mundu':{'sex':0,'moustache':true,'border':'#5c6a70','Height':1.74,'Build':-.15,'Muscle':.15,'Frame':.65,'Shoulders':.15,'Waist':-.10,'Hips':-.10,'Maturity':0.0,'tone':.55,'hair':0,'grey':0.0,'outfit':'#e9e5d9'},
 'Asha · set mundu':{'sex':1,'moustache':false,'border':'#b29155','Height':1.62,'Build':-.45,'Muscle':-.20,'Frame':-.85,'Shoulders':-.35,'Waist':-.3,'Hips':.15,'Maturity':0.0,'tone':.42,'hair':1,'grey':0.0,'outfit':'#7a2432'},
 'Manu · shirt & mundu':{'sex':0,'moustache':true,'border':'#5c6a70','Height':1.82,'Build':.35,'Muscle':.6,'Frame':.8,'Shoulders':.45,'Waist':.15,'Hips':.1,'Maturity':0.0,'tone':.65,'hair':0,'grey':0.0,'outfit':'#dcc6a4'},
 'Leela · set mundu':{'sex':1,'moustache':false,'border':'#b29155','Height':1.65,'Build':.45,'Muscle':-.15,'Frame':-.6,'Shoulders':-.15,'Waist':.3,'Hips':.25,'Maturity':.8,'tone':.52,'hair':1,'grey':.6,'outfit':'#355243'}
}
var character:Node3D
var camera:Camera3D
var config:Dictionary={}
var sliders:Dictionary={}
var values:Dictionary={}
var preset_select:OptionButton
var sex_select:OptionButton
var moustache_toggle:CheckBox
var motion_select:OptionButton
var motion_time:Label
var fold_toggle:CheckBox
var play_button:Button
var motion_timeline:HSlider
var timeline_dragging:=false
var hair_select:OptionButton
var outfit:ColorPickerButton
var border_picker:ColorPickerButton
var status:Label
var title:Label
var yaw:=.18
var pitch:=.02
var distance:=3.6
var focus:=.94
var updating:=false
var face_view:=false
var dirty:=false
func _ready() -> void:
 build_world();build_ui();apply_preset('Asha · set mundu');update_camera()
 DisplayServer.window_set_title('MONSOON · Human studio')
func build_world() -> void:
 var environment:=Environment.new();environment.background_mode=Environment.BG_COLOR;environment.background_color=Color('#d6ded7')
 environment.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR;environment.ambient_light_color=Color('#e9efe8');environment.ambient_light_energy=.38
 environment.tonemap_mode=Environment.TONE_MAPPER_FILMIC;environment.ssao_enabled=true
 var world:=WorldEnvironment.new();world.environment=environment;add_child(world)
 for data in [[Vector3(-35,-35,0),1.0,Color('#fff0d7')],[Vector3(-20,140,0),.45,Color('#d9e8ff')]]:
  var light:=DirectionalLight3D.new();light.rotation_degrees=data[0];light.light_energy=data[1];light.light_color=data[2];light.shadow_enabled=float(data[1])>.8;light.light_angular_distance=0.0;light.directional_shadow_max_distance=12.0;add_child(light)
 var plane:=MeshInstance3D.new();var mesh:=PlaneMesh.new();mesh.size=Vector2(200,200);plane.mesh=mesh
 var material:=StandardMaterial3D.new();material.albedo_color=Color('#b5bcb0');material.roughness=.95;plane.material_override=material;plane.position.y=-.025;add_child(plane)
 var stage:=MeshInstance3D.new();var cylinder:=CylinderMesh.new();cylinder.top_radius=1.05;cylinder.bottom_radius=1.05;cylinder.height=.025;cylinder.radial_segments=96;stage.mesh=cylinder;stage.position.y=-.014
 var stone:=StandardMaterial3D.new();stone.albedo_color=Color('#c9cbbd');stone.roughness=.85;stage.material_override=stone;add_child(stage)
 character=preload('res://humans/scripts/human_character.gd').new();add_child(character)
 camera=Camera3D.new();camera.fov=36;camera.near=.03;add_child(camera);camera.make_current()
func label(text:String,size:int=16,color:Color=Color('#263e35')) -> Label:
 var item:=Label.new();item.text=text;item.add_theme_font_size_override('font_size',size);item.add_theme_color_override('font_color',color);return item
func button(text:String,callback:Callable) -> Button:
 var item:=Button.new();item.text=text;item.custom_minimum_size.y=38;item.pressed.connect(callback)
 var style:=StyleBoxFlat.new();style.bg_color=Color('#34554a');style.corner_radius_top_left=7;style.corner_radius_top_right=7;style.corner_radius_bottom_left=7;style.corner_radius_bottom_right=7;style.content_margin_left=13;style.content_margin_right=13
 item.add_theme_stylebox_override('normal',style)
 var hover:StyleBoxFlat=style.duplicate();hover.bg_color=Color('#496b5e');item.add_theme_stylebox_override('hover',hover)
 item.add_theme_color_override('font_color',Color('#f5f2e7'));return item
func section(parent:VBoxContainer,text:String) -> void:
 var heading:=label(text.to_upper(),12,Color('#67796e'));heading.custom_minimum_size.y=29;parent.add_child(heading)
func add_slider(parent:VBoxContainer,key:String,text:String,min_value:float=-1,max_value:float=1,initial:float=0) -> void:
 var row:=HBoxContainer.new();parent.add_child(row)
 var name:=label(text,14);name.size_flags_horizontal=Control.SIZE_EXPAND_FILL;row.add_child(name)
 var number:=label('',13,Color('#65766b'));row.add_child(number);values[key]=number
 var slider:=HSlider.new();slider.scrollable=false;slider.min_value=min_value;slider.max_value=max_value;slider.step=.01;slider.value=initial;slider.custom_minimum_size.y=23
 slider.value_changed.connect(func(value:float):
  values[key].text=('%.0f cm'%(value*100)) if key=='Height' else '%+.0f%%'%(value*100) if min_value<0 else '%.0f%%'%(value*100)
  if not updating:config[key]=value;dirty=true)
 parent.add_child(slider);sliders[key]=slider
func build_ui() -> void:
 var layer:=CanvasLayer.new();add_child(layer)
 var theme:=Theme.new();theme.default_font_size=14
 var panel:=PanelContainer.new();panel.position=Vector2(24,24);panel.size=Vector2(350,852);panel.theme=theme
 var style:=StyleBoxFlat.new();style.bg_color=Color('#f3f2e8');style.corner_radius_top_left=16;style.corner_radius_top_right=16;style.corner_radius_bottom_left=16;style.corner_radius_bottom_right=16;style.content_margin_left=22;style.content_margin_right=22;style.content_margin_top=22;style.content_margin_bottom=18;panel.add_theme_stylebox_override('panel',style);layer.add_child(panel)
 var column:=VBoxContainer.new();column.add_theme_constant_override('separation',8);panel.add_child(column)
 column.add_child(label('M O N S O O N',12,Color('#748272')))
 column.add_child(label('Human studio',29));column.add_child(label('A person. Many possibilities.',14,Color('#6b796c')))
 var presets:=OptionButton.new();presets.custom_minimum_size.y=37;preset_select=presets
 for name in PRESETS:presets.add_item(name)
 presets.item_selected.connect(func(index:int):apply_preset(presets.get_item_text(index)));column.add_child(presets)
 sex_select=OptionButton.new();sex_select.add_item('Man');sex_select.add_item('Woman');sex_select.custom_minimum_size.y=35
 sex_select.item_selected.connect(func(index:int):
  config.sex=index;config.hair=1 if index==1 else 0;config.moustache=index==0;hair_select.select(int(config.hair));moustache_toggle.button_pressed=config.moustache;title.text='Woman' if index==1 else 'Man';dirty=true)
 column.add_child(sex_select)
 var scroll:=ScrollContainer.new();scroll.custom_minimum_size.y=490;scroll.size_flags_vertical=Control.SIZE_EXPAND_FILL;scroll.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED;column.add_child(scroll)
 var controls:=VBoxContainer.new();controls.size_flags_horizontal=Control.SIZE_EXPAND_FILL;controls.add_theme_constant_override('separation',4);scroll.add_child(controls)
 section(controls,'Body proportions')
 add_slider(controls,'Height','Height',1.50,1.95,1.74)
 for pair in [['Frame','Body frame'],['Build','Body fullness'],['Muscle','Muscle definition'],['Shoulders','Shoulder width'],['Waist','Waist'],['Hips','Hip width'],['Arms','Arm length'],['Legs','Leg length'],['Maturity','Adult facial maturity']]:add_slider(controls,pair[0],pair[1])
 section(controls,'Appearance')
 add_slider(controls,'tone','Skin depth',0,1,.55);add_slider(controls,'grey','Hair greying',0,1,0)
 hair_select=OptionButton.new();hair_select.add_item('Short hair');hair_select.add_item('Braid');hair_select.add_item('Shaved');hair_select.item_selected.connect(func(index:int):config.hair=index;dirty=true);controls.add_child(hair_select)
 moustache_toggle=CheckBox.new();moustache_toggle.text='Moustache';moustache_toggle.add_theme_color_override('font_color',Color('#263e35'));moustache_toggle.toggled.connect(func(enabled:bool):config.moustache=enabled;dirty=true);controls.add_child(moustache_toggle)
 var tint_row:=HBoxContainer.new();tint_row.add_child(label('Clothing tint',14));outfit=ColorPickerButton.new();outfit.custom_minimum_size=Vector2(100,30);outfit.size_flags_horizontal=Control.SIZE_EXPAND_FILL;outfit.color_changed.connect(func(color:Color):config.outfit=color.to_html(false);dirty=true);tint_row.add_child(outfit);controls.add_child(tint_row)
 var border_row:=HBoxContainer.new();border_row.add_child(label('Mundu border',14));border_picker=ColorPickerButton.new();border_picker.custom_minimum_size=Vector2(100,30);border_picker.size_flags_horizontal=Control.SIZE_EXPAND_FILL;border_picker.color_changed.connect(func(color:Color):config.border=color.to_html(false);dirty=true);border_row.add_child(border_picker);controls.add_child(border_row)
 var save_row:=HBoxContainer.new();column.add_child(save_row)
 for data in [['Save person',save_profile],['Load person',load_profile]]:
  var item:=button(data[0],data[1]);item.size_flags_horizontal=Control.SIZE_EXPAND_FILL;save_row.add_child(item)
 status=label('Drag to orbit · scroll to zoom',12,Color('#68796c'));status.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART;column.add_child(status)
 var heading:=VBoxContainer.new();heading.position=Vector2(410,30);layer.add_child(heading);heading.add_child(label('CHARACTER STUDY / 01',12,Color('#5e7467')))
 title=label('Ravi',27);heading.add_child(title)
 var footer:=HBoxContainer.new();footer.position=Vector2(1040,820);footer.add_theme_constant_override('separation',8);layer.add_child(footer)
 footer.add_child(button('Full body',func():face_view=false;focus=.94;distance=3.6;update_camera()))
 footer.add_child(button('Face',func():face_view=true;focus=float(config.Height)*.92;distance=1.05;update_camera()))
 footer.add_child(button('Front',func():yaw=0;update_camera()))
 footer.add_child(button('Side',func():yaw=PI/2;update_camera()))
 var motion_panel:=PanelContainer.new();motion_panel.position=Vector2(1150,270);motion_panel.custom_minimum_size=Vector2(250,260)
 var motion_style:StyleBoxFlat=style.duplicate();motion_style.content_margin_left=18;motion_style.content_margin_right=18;motion_panel.add_theme_stylebox_override('panel',motion_style);layer.add_child(motion_panel)
 var motion_bar:=VBoxContainer.new();motion_bar.add_theme_constant_override('separation',12);motion_panel.add_child(motion_bar)
 motion_bar.add_child(label('Animation player',18))
 motion_select=OptionButton.new()
 for name in ['Idle','Walk','Jog','Talk','Interact']:motion_select.add_item(name)
 motion_select.custom_minimum_size=Vector2(125,36);motion_select.item_selected.connect(func(index:int):character.set_motion(motion_select.get_item_text(index)));motion_bar.add_child(motion_select)
 play_button=button('Pause',func():
  if not character.player.is_playing():character.set_motion(character.motion_name);character.paused=false
  else:character.paused=not character.paused)
 motion_bar.add_child(play_button)
 var rate:=HSlider.new();rate.min_value=.25;rate.max_value=1.5;rate.step=.05;rate.value=1;rate.custom_minimum_size=Vector2(100,30);rate.value_changed.connect(func(value:float):character.playback_rate=value);motion_bar.add_child(label('Speed',13));motion_bar.add_child(rate)
 motion_timeline=HSlider.new();motion_timeline.min_value=0;motion_timeline.max_value=1;motion_timeline.step=.001;motion_timeline.custom_minimum_size=Vector2(190,30);motion_timeline.value_changed.connect(func(value:float):
  if timeline_dragging:character.paused=true;character.seek_motion(value*character.player.current_animation_length))
 motion_timeline.drag_started.connect(func():timeline_dragging=true;character.paused=true)
 motion_timeline.drag_ended.connect(func(_changed:bool):timeline_dragging=false)
 motion_bar.add_child(motion_timeline)
 motion_time=label('0.00 / 0.00 s',12);motion_bar.add_child(motion_time)
func apply_preset(name:String) -> void:
 config=PRESETS[name].duplicate(true)
 for key in sliders:
  if not config.has(key):config[key]=0.0
 preset_select.select(PRESETS.keys().find(name))
 title.text=name.split(' · ')[0];sync_controls();character.configure(config);dirty=false
func sync_controls() -> void:
 updating=true
 if fold_toggle!=null:fold_toggle.set_pressed_no_signal(bool(config.get('fold_for_jog',true)))
 for key in sliders:
  sliders[key].value=float(config.get(key,0))
  values[key].text='%.0f cm'%(float(config.get(key,0))*100) if key=='Height' else '%+.0f%%'%(float(config.get(key,0))*100) if sliders[key].min_value<0 else '%.0f%%'%(float(config.get(key,0))*100)
 sex_select.select(int(config.get('sex',0)));moustache_toggle.set_pressed_no_signal(bool(config.get('moustache',int(config.get('sex',0))==0)))
 hair_select.select(int(config.get('hair',0)));outfit.color=Color(config.get('outfit','#ffffff'));border_picker.color=Color(config.get('border','#5c6a70'));updating=false
func save_profile(path:String=SAVE_PATH) -> void:
 var file:=FileAccess.open(path,FileAccess.WRITE)
 if file==null:status.text='Could not save this person.';return
 file.store_string(JSON.stringify({'version':1,'name':title.text,'body':config},'  '));status.text='Saved this person.'
func load_profile(path:String=SAVE_PATH) -> void:
 if not FileAccess.file_exists(path):status.text='Save a person first.';return
 var data=JSON.parse_string(FileAccess.get_file_as_string(path))
 if not data is Dictionary or not data.get('body') is Dictionary:status.text='This profile could not be read.';return
 var next:Dictionary=PRESETS.values()[0].duplicate(true)
 for key in sliders:
  var value=data.body.get(key,next.get(key,0))
  if value is float or value is int:next[key]=clampf(float(value),sliders[key].min_value,sliders[key].max_value)
 next.fold_for_jog=bool(data.body.get('fold_for_jog',true))
 next.sex=clampi(int(data.body.get('sex',0)),0,1);next.moustache=bool(data.body.get('moustache',next.sex==0))
 next.border=str(data.body.get('border','#b29155' if next.sex==1 else '#5c6a70'))
 next.hair=clampi(int(data.body.get('hair',0)),0,2);next.grey=clampf(float(data.body.get('grey',0)),0,1);next.outfit=str(data.body.get('outfit','#ffffff'))
 config=next;sync_controls();character.configure(config);title.text=str(data.get('name','Saved person'));status.text='Loaded your saved person.'
func update_camera() -> void:
 var target:=Vector3(0,focus,0)
 camera.position=target+Vector3(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))*distance
 camera.look_at(target);camera.h_offset=-.36 if not face_view else -.12
func _unhandled_input(event:InputEvent) -> void:
 if event is InputEventMouseMotion and Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):yaw-=event.relative.x*.008;pitch=clampf(pitch+event.relative.y*.005,-.3,.6);update_camera()
 if event is InputEventMouseButton and event.pressed:
  if event.button_index==MOUSE_BUTTON_WHEEL_UP:distance=maxf(.6,distance-.15);update_camera()
  if event.button_index==MOUSE_BUTTON_WHEEL_DOWN:distance=minf(6,distance+.15);update_camera()
func _process(_dt:float) -> void:
 if play_button!=null and character.player!=null:
  play_button.text='Play' if character.paused or not character.player.is_playing() else 'Pause'
  motion_time.text='%.2f / %.2f s · %.2f×'%[character.player.current_animation_position,character.player.current_animation_length,character.playback_rate]
  for i in range(motion_select.item_count):
   if motion_select.get_item_text(i)==character.motion_name:motion_select.select(i)
 if face_view and character.skeleton!=null:
  var head:int=character.skeleton.find_bone('head')
  if head>=0:focus=character.skeleton.to_global(character.skeleton.get_bone_global_pose(head).origin).y+.07*character.scale.y;update_camera()
 if motion_timeline!=null and not timeline_dragging and character.player!=null and character.player.current_animation_length>0:motion_timeline.set_value_no_signal(character.player.current_animation_position/character.player.current_animation_length)
 if dirty:
  character.configure(config);dirty=false
  if face_view:focus=float(config.Height)*.92;update_camera()
