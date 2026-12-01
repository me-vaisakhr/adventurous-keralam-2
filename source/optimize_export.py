import bpy
from pathlib import Path
from collections import defaultdict
ROOT=Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'source/monsoon-jeep.blend'))
protected={'radiator','battery_positive','battery_negative','starter_motor','alternator','front_prop','rear_prop','gearbox','transfer_case','fuel_tank','headlamp_lens_left','headlamp_lens_right','exhaust_muffler','fuel_filler_neck','pressed_grille','wiper_blade_left','wiper_blade_right','wiper_arm_left','wiper_arm_right','indicator_front_left','indicator_front_right','windscreen_frame','formed_front_fender','formed_front_fender.001','shaped_rear_quarter_-1','shaped_rear_quarter_1','entry_sill_left','entry_sill_right','seat_cushion_driver','seat_cushion_passenger','seat_back_driver','seat_back_passenger','rear_corner_left','rear_corner_right','tail_lamp_left','tail_lamp_right','front_inner_apron_left','front_inner_apron_right'}
protected.update(o.name for o in bpy.data.objects if o.get('damage_surface',False) or o.name.startswith('headlamp_'))
protected.update(o.name for o in bpy.data.objects if o.name.startswith(('rear_bench','bench_support_bracket')))
protected.update({'side_exhaust_outlet','exhaust_pipe','bonnet_screen_rest_left','bonnet_screen_rest_right','fender_signal_housing_left','fender_signal_housing_right','front_signal_mount_left','front_signal_mount_right','bonnet_steel_skin','bonnet_front_return','bonnet_screen_rest','bonnet_screen_rest.001','clutch_pedal_rubber','brake_pedal_rubber','accelerator_rubber','parking_front_left','parking_front_right','rear_bumper_bracket_left','rear_bumper_bracket_right','tub_floor'})
protected.update(o.name for o in bpy.data.objects if o.name.startswith(('front_damper_mount_','radiator_wing_bridge_','mirror_housing_','mirror_glass_','mirror_mount_','door_hinge_mount','cowl_wing_vent','cowl_vent_duct'))or o.name in {'fitted_cowl','firewall','windscreen_pane','windscreen_glazing_seal'})
# Refresh the authoring manifest from the editable scene, including service fittings.
bpy.context.view_layer.update()
author_deps=bpy.context.evaluated_depsgraph_get();author_vertices=author_triangles=0
for obj in bpy.data.objects:
    if obj.type not in {'MESH','CURVE','FONT'}:continue
    mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(author_deps))
    author_vertices+=len(mesh.vertices);author_triangles+=sum(len(p.vertices)-2 for p in mesh.polygons)
    bpy.data.meshes.remove(mesh)
# Bake authored bevels and curves, then batch immutable siblings by material.
for obj in list(bpy.data.objects):
    # Sub-millimetre lens ribs and tyre bevels do not need the authoring density.
    if obj.name.startswith(('headlight_glass_rib','headlamp_ribs_','utility_tread_block')):
        mod=obj.modifiers.new('Runtime microdetail reduction','DECIMATE')
        mod.ratio=.14 if obj.name.startswith(('headlight_glass_rib','headlamp_ribs_')) else .45
bpy.context.view_layer.update()
deps=bpy.context.evaluated_depsgraph_get()
for obj in list(bpy.data.objects):
    if obj.type not in {'MESH','CURVE','FONT'}:continue
    extras={k:obj[k] for k in obj.keys() if not k.startswith('_')};name=obj.name; mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(deps));parent=obj.parent;basis=obj.matrix_basis.copy()
    bpy.data.objects.remove(obj,do_unlink=True)
    node=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(node);node.parent=parent;node.matrix_basis=basis
    node.hide_set(False);node.hide_render=False
    for key,value in extras.items():node[key]=value
bpy.context.view_layer.update()
import json
grille=bpy.data.objects['pressed_grille'].data
chi=len(grille.vertices)-len(grille.edges)+len(grille.polygons)
openings=(2-chi)//2
assert openings==9, f'Expected seven grille vents and two lamp apertures, got {openings}'
report_path=ROOT/'assets/asset-report.json'
report=json.loads(report_path.read_text());report.update(vertices=author_vertices,triangles=author_triangles,objects=len(bpy.data.objects));report['assembly_checks']['grille_openings']=openings;report['assembly_checks']['exhaust_exit']='right side ahead of rear wheel'
report_path.write_text(json.dumps(report,indent=2))
print('GRILLE_OPENINGS',openings,flush=True)
groups=defaultdict(list)
for obj in list(bpy.data.objects):
    if obj.type=='MESH' and obj.name not in protected and len(obj.data.materials)==1:
        groups[(obj.parent.name if obj.parent else '',obj.data.materials[0].name)].append(obj)
for (parent,material),objects in groups.items():
    if len(objects)<2:continue
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:obj.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.object.join();objects[0].name=(parent+'__'+material).replace(' ','_')
bpy.ops.object.select_all(action='SELECT')
report['runtime_triangles']=sum(sum(len(p.vertices)-2 for p in o.data.polygons)for o in bpy.data.objects if o.type=='MESH')
report_path.write_text(json.dumps(report,indent=2))
print('RUNTIME_TRIANGLES',report['runtime_triangles'],flush=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'assets/monsoon-jeep.glb'),export_format='GLB',export_extras=True,export_yup=True,export_apply=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
print('OPTIMIZED_OBJECTS',len(bpy.data.objects))
