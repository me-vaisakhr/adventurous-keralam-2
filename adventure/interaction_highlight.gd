extends Node3D
## Cached, depth-tested highlights attached to the Jeep's actual articulated meshes.
## setup must run after CanvasAction.setup so its bindings contain imported meshes only.
## side is body-local X: -1 selects the left hub/curtain, +1 selects the right.
const HIGHLIGHT_LAYER := 1
const MAX_MESHES := 96
const HighlightShader = preload('res://adventure/interaction_highlight.gdshader')
const ROOT_NAMES := [
 'door_left','door_right','bonnet','tailgate','fuel_cap','battery',
 'hub_left','hub_right','curtain_left','curtain_right','curtain_rear',
 'curtain_roll_left','curtain_roll_right','curtain_roll_rear','canvas_roof',
 'hood_frame','windscreen','cowl_vent_left','cowl_vent_right','rear_bench','rear_bench_001',
 'seat_cushion_driver','seat_cushion_passenger','door_hinge_mount_left','door_hinge_mount_right',
 'body__Olive_enamel','tub_floor'
]
const CLOTH_STATIC_UNIFORMS := ['cloth_role','cloth_min','cloth_extent','cloth_window']
const ROLL_STATIC_UNIFORMS := ['part_to_body','body_to_part','role']

var selected_roots:Array[Node3D]=[]
var _vehicle:Node3D
var _roots:Dictionary={}
var _cache:Array[Dictionary]=[]
var _selected:Array[Dictionary]=[]
var _action:=''
var _seat:='driver'
var _enabled:=true
var _side:=1.0
var _visibility:=-1

func setup(vehicle:Node3D,extra_parts:Dictionary={})->void:
 clear();_free_cache();_vehicle=vehicle
 for title in ROOT_NAMES:_cache_root(title,vehicle.nodes.get(title))
 # Runtime cargo is supplied explicitly and never inserted into JeepVisual.nodes.
 _cache_root('tea_cargo',extra_parts.get('tea_cargo'))
 set_process(false)

func _cache_root(title:String,part:Node3D)->void:
 if not is_instance_valid(part):return
 var entries:Array[Dictionary]=[]
 _cache_part(part,entries)
 _roots[title]={'node':part,'entries':entries}

func select(action:String,seat_id:String='driver',enabled:bool=true,side:float=1.0)->void:
 var chosen_side:float=-1.0 if side<0 else 1.0
 var visibility:=_visibility_mask()
 if action==_action and seat_id==_seat and enabled==_enabled and chosen_side==_side and visibility==_visibility:return
 clear()
 _action=action;_seat=seat_id;_enabled=enabled;_side=chosen_side;_visibility=visibility
 if not is_instance_valid(_vehicle):return
 for title in _part_names(action,seat_id,chosen_side):
  if not _roots.has(title):continue
  var cached:Dictionary=_roots[title]
  selected_roots.append(cached.node)
  for entry in cached.entries:
   _selected.append(entry)
   entry.tint.visible=true;entry.outline.visible=true
   entry.tint.material_override.set_shader_parameter('strength',1.0 if enabled else .42)
   entry.outline.material_override.set_shader_parameter('strength',1.0 if enabled else .42)
   _sync_deformation(entry)
 set_process(not _selected.is_empty())

func clear()->void:
 for entry in _selected:
  if is_instance_valid(entry.tint):entry.tint.visible=false
  if is_instance_valid(entry.outline):entry.outline.visible=false
 _selected.clear();selected_roots.clear();_action='';_visibility=-1
 set_process(false)

func _part_names(action:String,seat_id:String,side:float)->Array:
 match action:
  'door-left':return ['door_left']
  'door-right':return ['door_right']
  'enter-passenger':return [_front_entry('passenger')]
  'enter':return [_front_entry('driver')]
  'enter-rear-left':return ['rear_bench']
  'enter-rear-right':return ['rear_bench_001']
  'exit':
   return ['rear_bench_001']if seat_id=='rear-right'else ['rear_bench']if seat_id=='rear-left'else [_front_entry(seat_id)]
  'doors-fit':
   return ['door_left'if _part_visible('door_left')else 'door_hinge_mount_left','door_right'if _part_visible('door_right')else 'door_hinge_mount_right']
  'paint':return ['body__Olive_enamel']
  'job':return ['tea_cargo']if _part_visible('tea_cargo')else ['tub_floor']
  'bonnet','engine-view':return ['bonnet']
  'tailgate':return ['tailgate']
  'fuel-cap','refill':return ['fuel_cap']
  'battery':return ['battery']
  'hubs':return ['hub_left']if side<0 else ['hub_right']
  'rear-curtain':return ['curtain_rear','curtain_roll_rear']
  'curtains':return ['curtain_left','curtain_roll_left']if side<0 else ['curtain_right','curtain_roll_right']
  'top':return ['canvas_roof','hood_frame']
  'windscreen':return ['windscreen']
  'vent-left':return ['cowl_vent_left']
  'vent-right':return ['cowl_vent_right']
  _:return []

func _front_entry(seat_id:String)->String:
 var door:='door_left'if seat_id=='passenger'else 'door_right'
 return door if _part_visible(door)else 'seat_cushion_passenger'if seat_id=='passenger'else 'seat_cushion_driver'

func _part_visible(title:String)->bool:
 if not _roots.has(title):return false
 var part:Node3D=_roots[title].node
 return is_instance_valid(part)and part.is_visible_in_tree()

func _visibility_mask()->int:
 # Checking three booleans lets unchanged selection reuse its cache without
 # allocating a new list each frame, while door fitting and cargo stay live.
 return (1 if _part_visible('door_left')else 0)|(2 if _part_visible('door_right')else 0)|(4 if _part_visible('tea_cargo')else 0)

func _cache_part(part:Node3D,entries:Array[Dictionary])->void:
 # The spare is carried by the gate but is not the panel the player operates.
 if String(part.name)=='spare_wheel' or part.has_meta('interaction_highlight'):return
 # Collect original children before adding overlays; never recurse into our cache.
 var children:=part.get_children()
 if part is MeshInstance3D and part.mesh!=null and _cache.size()<MAX_MESHES:
  var geometry:=_opaque_geometry(part)
  if geometry.mesh!=null:
   var tint:=_make_overlay(part,geometry.mesh,false)
   var outline:=_make_overlay(part,geometry.mesh,true)
   var entry:Dictionary={'source':part,'tint':tint,'outline':outline,'surface':geometry.surface,'active_material':null,'mode':0}
   entries.append(entry);_cache.append(entry)
 for child in children:
  if child is Node3D:_cache_part(child,entries)

func _opaque_geometry(source:MeshInstance3D)->Dictionary:
 var kept:Array[int]=[]
 for surface in range(source.mesh.get_surface_count()):
  # Authored material names remain available even when JeepVisual replaces glass shaders.
  var material:Material=source.mesh.surface_get_material(surface)
  var title:String=material.resource_name.to_lower()if material!=null else ''
  if 'glass'in title or 'window'in title:continue
  kept.append(surface)
 if kept.is_empty():return {'mesh':null,'surface':0}
 if kept.size()==source.mesh.get_surface_count():return {'mesh':source.mesh,'surface':kept[0]}
 # Mixed-material imports keep only opaque surfaces in a private, cached mesh.
 var opaque:=ArrayMesh.new()
 for surface in kept:
  opaque.add_surface_from_arrays(source.mesh.surface_get_primitive_type(surface),source.mesh.surface_get_arrays(surface))
 return {'mesh':opaque,'surface':kept[0]}

func _make_overlay(source:MeshInstance3D,geometry:Mesh,outline:bool)->MeshInstance3D:
 var overlay:=MeshInstance3D.new()
 overlay.name='InteractionOutline'if outline else 'InteractionTint'
 overlay.set_meta('interaction_highlight',true)
 overlay.mesh=geometry
 overlay.visible=false
 overlay.layers=HIGHLIGHT_LAYER
 overlay.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
 overlay.gi_mode=GeometryInstance3D.GI_MODE_DISABLED
 overlay.extra_cull_margin=.09
 var material:=ShaderMaterial.new()
 material.shader=HighlightShader
 material.render_priority=1 if outline else 0
 material.set_shader_parameter('outline_pass',outline)
 overlay.material_override=material
 source.add_child(overlay)
 return overlay

func _process(_dt:float)->void:
 for entry in _selected:_sync_deformation(entry)

func _sync_deformation(entry:Dictionary)->void:
 var source:MeshInstance3D=entry.source
 var material:Material=source.get_active_material(entry.surface)
 if material!=entry.active_material:
  entry.active_material=material
  var path:String=material.shader.resource_path if material is ShaderMaterial and material.shader!=null else ''
  entry.mode=2 if path=='res://adventure/canvas_roll.gdshader'else 1 if path=='res://scripts/canvas.gdshader'else 0
  _set_uniform(entry,'source_mode',entry.mode)
  if entry.mode>0:
   for key in ROLL_STATIC_UNIFORMS if entry.mode==2 else CLOTH_STATIC_UNIFORMS:
    _set_uniform(entry,key,material.get_shader_parameter(key))
 if entry.mode==2:_set_uniform(entry,'roll_amount',material.get_shader_parameter('roll_amount'))
 elif entry.mode==1:_set_uniform(entry,'cloth_offsets',material.get_shader_parameter('cloth_offsets'))

func _set_uniform(entry:Dictionary,key:String,value:Variant)->void:
 entry.tint.material_override.set_shader_parameter(key,value)
 entry.outline.material_override.set_shader_parameter(key,value)

func _free_cache()->void:
 for entry in _cache:
  if is_instance_valid(entry.tint):entry.tint.free()
  if is_instance_valid(entry.outline):entry.outline.free()
 _cache.clear();_roots.clear()

func _exit_tree()->void:
 clear();_free_cache()
