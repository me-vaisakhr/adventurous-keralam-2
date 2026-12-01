extends SceneTree

class VehicleFixture extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}

var failures:Array[String]=[]
var checks:=0

func _initialize()->void:call_deferred('run')
func check(condition:bool,message:String)->void:
 checks+=1
 if not condition:failures.append(message);push_error(message)
func node_count(at:Node)->int:
 var total:=1
 for child in at.get_children():total+=node_count(child)
 return total
func root_names(highlight)->Array[String]:
 var names:Array[String]=[]
 for part in highlight.selected_roots:names.append(String(part.name))
 names.sort()
 return names
func expect_roots(highlight,action:String,expected:Array,seat:String='driver',side:float=1.0)->void:
 highlight.select(action,seat,true,side)
 var names=root_names(highlight);var wanted:Array[String]=[]
 for part in expected:wanted.append(String(part))
 wanted.sort()
 check(names==wanted,action+' highlights exactly '+str(wanted)+', got '+str(names))
func visible_overlays(vehicle:Node3D)->Array[MeshInstance3D]:
 var visible:Array[MeshInstance3D]=[]
 for node in vehicle.find_children('*','MeshInstance3D',true,false):
  if node.has_meta('interaction_highlight')and node.visible:visible.append(node)
 return visible

func run()->void:
 if not FileAccess.file_exists('res://adventure/interaction_highlight.gd'):
  check(false,'Actual-part interaction highlight module is missing.')
  finish();return
 var vehicle:=VehicleFixture.new();root.add_child(vehicle)
 var model:Node3D=load('res://assets/monsoon-jeep.glb').instantiate();vehicle.add_child(model)
 var source_meshes:Array[MeshInstance3D]=[]
 var material_snapshots:Dictionary={}
 for node in model.find_children('*','Node3D',true,false):
  vehicle.nodes[String(node.name)]=node;vehicle.rests[String(node.name)]=node.transform
  if node is MeshInstance3D:
   source_meshes.append(node)
   var surfaces:Array=[]
   for i in range(node.mesh.get_surface_count()):surfaces.append([node.mesh.surface_get_material(i),node.get_surface_override_material(i),node.get_active_material(i)])
   material_snapshots[node.get_instance_id()]={'mesh':node.mesh,'override':node.material_override,'overlay':node.material_overlay,'surfaces':surfaces}
 # Runtime cargo deliberately lives outside JeepVisual.nodes.
 var cargo:=Node3D.new();cargo.name='TeaCargo';vehicle.nodes.body.add_child(cargo);cargo.position=Vector3(0,.875,1.44);cargo.visible=false
 var sack:=MeshInstance3D.new();sack.name='Sack';sack.mesh=BoxMesh.new();cargo.add_child(sack)
 var sack_material:=StandardMaterial3D.new();sack_material.albedo_color=Color('#ac9466');sack.material_override=sack_material
 source_meshes.append(sack)
 material_snapshots[sack.get_instance_id()]={'mesh':sack.mesh,'override':sack.material_override,'overlay':sack.material_overlay,'surfaces':[[sack.mesh.surface_get_material(0),sack.get_surface_override_material(0),sack.get_active_material(0)]]}
 var original_keys:=vehicle.nodes.keys()
 var original_rests:=vehicle.rests.duplicate()
 var canvas_action=load('res://adventure/canvas_action.gd').new();canvas_action.setup(vehicle)
 var baseline_nodes:=node_count(vehicle)
 var highlight=load('res://adventure/interaction_highlight.gd').new();vehicle.add_child(highlight)
 var accepts_extra_parts:=false
 for method in highlight.get_method_list():
  if method.name=='setup':accepts_extra_parts=method.args.size()>1;break
 check(accepts_extra_parts,'Setup accepts external runtime cargo without adding it to the imported node dictionary.')
 if accepts_extra_parts:highlight.setup(vehicle,{'tea_cargo':cargo})
 else:highlight.setup(vehicle)
 var setup_nodes:=node_count(vehicle)
 check(setup_nodes-baseline_nodes<=193,'Reusable highlight geometry stays within 96 mesh pairs plus its controller.')
 check(visible_overlays(vehicle).is_empty(),'Setup starts without a highlighted part.')
 check(vehicle.nodes.keys()==original_keys,'Imported node dictionary remains untouched.')
 check(vehicle.rests==original_rests,'Imported rest transforms remain untouched.')
 check((5&highlight.HIGHLIGHT_LAYER)!=0 and (9&highlight.HIGHLIGHT_LAYER)!=0,'Part overlays are visible with the existing exterior and cabin camera masks.')
 expect_roots(highlight,'door-left',['door_left'])
 expect_roots(highlight,'door-right',['door_right'])
 expect_roots(highlight,'bonnet',['bonnet'])
 expect_roots(highlight,'engine-view',['bonnet'])
 expect_roots(highlight,'tailgate',['tailgate'])
 expect_roots(highlight,'fuel-cap',['fuel_cap'])
 expect_roots(highlight,'refill',['fuel_cap'])
 expect_roots(highlight,'battery',['battery'])
 check(vehicle.nodes.battery.position.x>0,'Battery highlight uses the authored right-side battery assembly.')
 expect_roots(highlight,'hubs',['hub_right'])
 expect_roots(highlight,'hubs',['hub_left'],'driver',-1)
 expect_roots(highlight,'rear-curtain',['curtain_rear','curtain_roll_rear'])
 expect_roots(highlight,'curtains',['curtain_right','curtain_roll_right'])
 expect_roots(highlight,'curtains',['curtain_left','curtain_roll_left'],'driver',-1)
 expect_roots(highlight,'top',['canvas_roof','hood_frame'])
 expect_roots(highlight,'windscreen',['windscreen'])
 expect_roots(highlight,'vent-left',['cowl_vent_left'])
 expect_roots(highlight,'vent-right',['cowl_vent_right'])
 expect_roots(highlight,'enter',['door_right'])
 expect_roots(highlight,'enter-passenger',['door_left'])
 expect_roots(highlight,'enter-rear-left',['rear_bench'])
 expect_roots(highlight,'enter-rear-right',['rear_bench_001'])
 expect_roots(highlight,'exit',['door_left'],'passenger')
 expect_roots(highlight,'exit',['rear_bench_001'],'rear-right')
 # Identical action context must re-evaluate when fitted parts change visibility.
 expect_roots(highlight,'enter',['door_right'])
 var fitted_door_overlays:=visible_overlays(vehicle)
 vehicle.nodes.door_right.visible=false
 expect_roots(highlight,'enter',['seat_cushion_driver'])
 for overlay in fitted_door_overlays:check(not overlay.visible,'Doorless entry clears the removed driver-door cue.')
 check(not visible_overlays(vehicle).is_empty(),'Doorless driver entry still has a visible exact seat cue.')
 vehicle.nodes.door_right.visible=true
 expect_roots(highlight,'enter',['door_right'])
 expect_roots(highlight,'enter-passenger',['door_left'])
 vehicle.nodes.door_left.visible=false
 expect_roots(highlight,'enter-passenger',['seat_cushion_passenger'])
 expect_roots(highlight,'exit',['seat_cushion_passenger'],'passenger')
 expect_roots(highlight,'doors-fit',['door_hinge_mount_left','door_right'])
 vehicle.nodes.door_right.visible=false
 expect_roots(highlight,'doors-fit',['door_hinge_mount_left','door_hinge_mount_right'])
 vehicle.nodes.door_left.visible=true;vehicle.nodes.door_right.visible=true
 expect_roots(highlight,'doors-fit',['door_left','door_right'])
 expect_roots(highlight,'paint',['body__Olive_enamel'])
 for overlay in visible_overlays(vehicle):check(overlay.get_parent()==vehicle.nodes.body__Olive_enamel,'Paint cue is restricted to the opaque paint panel mesh.')
 expect_roots(highlight,'job',['tub_floor'])
 cargo.visible=true
 expect_roots(highlight,'job',['TeaCargo'])
 for overlay in visible_overlays(vehicle):check(cargo.is_ancestor_of(overlay),'Loaded cargo cue selects the actual external tea sack.')
 var cargo_overlays:=visible_overlays(vehicle)
 check(not cargo_overlays.is_empty(),'Visible runtime cargo receives reusable mesh overlays.')
 if not cargo_overlays.is_empty():
  cargo.position+=Vector3(.3,.2,.1)
  check(cargo_overlays[0].global_transform.is_equal_approx(sack.global_transform),'Cargo highlight follows the moving tea sack during loading.')
 cargo.visible=false
 expect_roots(highlight,'job',['tub_floor'])
 for overlay in cargo_overlays:check(not overlay.visible,'Unloading switches the old cargo cue to the tub floor.')
 # Active rolling uses its deformed mesh, including material changes after setup.
 highlight.select('rear-curtain');canvas_action.apply('rear-curtain',.55,false)
 highlight._process(0)
 for overlay in visible_overlays(vehicle):
  if overlay.get_parent()==vehicle.nodes.tailored_rear_canvas:
   check(overlay.material_override.get_shader_parameter('source_mode')==2,'Highlight follows the active canvas rolling shader.')
   check(is_equal_approx(float(overlay.material_override.get_shader_parameter('roll_amount')),.55),'Highlight copies the current progressive roll amount.')
 canvas_action.clear()
 # Switching must immediately hide all old overlays, including the opposite door.
 highlight.select('door-right')
 var door_overlays:=visible_overlays(vehicle)
 check(not door_overlays.is_empty(),'A selected door has actual mesh overlays.')
 for overlay in door_overlays:
  check(vehicle.nodes.door_right.is_ancestor_of(overlay),'Door overlays stay under the selected hinge.')
  check('window'not in String(overlay.get_parent().name).to_lower(),'Clear soft-door windows receive no opaque overlay.')
  check(overlay.layers==highlight.HIGHLIGHT_LAYER,'Overlay occupies only its dedicated render layer.')
  check(overlay.cast_shadow==GeometryInstance3D.SHADOW_CASTING_SETTING_OFF,'Highlight adds no amber shadows.')
  check('depth_test_disabled'not in overlay.material_override.shader.code,'Part highlights remain depth tested.')
 var tracked:MeshInstance3D=door_overlays[0]
 var source:MeshInstance3D=tracked.get_parent()
 var before:Vector3=tracked.global_position
 vehicle.nodes.door_right.rotate_y(.8)
 check(tracked.global_transform.is_equal_approx(source.global_transform),'Overlay follows the door mesh transform exactly.')
 check(before.distance_to(tracked.global_position)>.001,'Hinge movement moves its cached overlay.')
 highlight.select('bonnet')
 for overlay in door_overlays:check(not overlay.visible,'Switching part clears the old door highlight.')
 for overlay in visible_overlays(vehicle):check(vehicle.nodes.bonnet.is_ancestor_of(overlay),'Bonnet selection cannot highlight the body or unrelated meshes.')
 highlight.select('windscreen')
 for overlay in visible_overlays(vehicle):check(String(overlay.get_parent().name)!='windscreen_pane','Windscreen glass remains transparent; its frame carries the highlight.')
 highlight.select('tailgate')
 for overlay in visible_overlays(vehicle):check(not vehicle.nodes.spare_wheel.is_ancestor_of(overlay),'Tailgate selection leaves the spare tyre unpainted.')
 highlight.select('door-right','driver',false)
 check(not visible_overlays(vehicle).is_empty(),'Unavailable action still identifies its part with a subdued highlight.')
 for i in range(300):
  cargo.visible=i%2==0;vehicle.nodes.door_left.visible=i%3==0;vehicle.nodes.door_right.visible=i%3==0
  highlight.select(['door-left','bonnet','battery','tailgate','hubs','rear-curtain','top','job','doors-fit','paint','enter'][i%11],'driver',i%2==0,-1 if i%2==0 else 1)
  if i%9==0:highlight.clear()
 check(node_count(vehicle)==setup_nodes,'Repeated selection and clearing reuse the fixed overlay cache.')
 highlight.select('unknown-action')
 check(root_names(highlight).is_empty()and visible_overlays(vehicle).is_empty(),'Unknown actions clear the selected part.')
 highlight.select('door-left');highlight.clear()
 check(root_names(highlight).is_empty()and visible_overlays(vehicle).is_empty(),'Clear removes every selected mesh overlay.')
 for mesh in source_meshes:
  var snapshot:Dictionary=material_snapshots[mesh.get_instance_id()]
  check(mesh.mesh==snapshot.mesh and mesh.material_override==snapshot.override and mesh.material_overlay==snapshot.overlay,'Imported mesh and instance materials remain unchanged: '+String(mesh.name))
  for i in range(mesh.mesh.get_surface_count()):
   check(mesh.mesh.surface_get_material(i)==snapshot.surfaces[i][0]and mesh.get_surface_override_material(i)==snapshot.surfaces[i][1]and mesh.get_active_material(i)==snapshot.surfaces[i][2],'Imported surface material remains unchanged: '+String(mesh.name))
 if accepts_extra_parts:highlight.setup(vehicle,{'tea_cargo':cargo})
 else:highlight.setup(vehicle)
 check(node_count(vehicle)==setup_nodes,'Repeated setup replaces its cache without accumulating nodes.')
 highlight.free()
 check(node_count(vehicle)==baseline_nodes,'Freeing the controller removes its overlays from the imported hierarchy.')
 vehicle.free();finish()
func finish()->void:
 if failures.is_empty():print('HIGHLIGHT_CONTRACT_PASS ',checks,' checks: exact parts, cached mesh geometry, glass, hinge/cloth motion, materials, camera masks, cleanup')
 else:print('HIGHLIGHT_CONTRACT_FAILURES ',failures)
 quit(0 if failures.is_empty()else 1)
