extends Node3D
var visual:Node3D
var panels:Array[Dictionary]=[]
var groups:Array[Dictionary]=[]
var lamps:Array[Dictionary]=[]
var glass_parts:Array[MeshInstance3D]=[]
var benches:Array[Dictionary]=[]
var signature:=''
var dent_signature:=''
var worker:Thread
var revision:=0
var worker_revision:=0
var requested:=false
var desired_dents:Array=[]
var uploads:Array=[]
var max_upload_ms:=0.0
var max_schedule_ms:=0.0
func is_busy() -> bool:return worker!=null or requested or not uploads.is_empty()
func _exit_tree() -> void:
 if worker!=null:worker.wait_to_finish();worker=null
func _process(_dt:float) -> void:
 if worker!=null and not worker.is_alive():
  var result:Dictionary=worker.wait_to_finish();worker=null
  if worker_revision==revision:
   uploads=result.jobs
   max_displacement=result.maximum;deformed_vertices=result.vertices;normal_changes=result.normals
   part_displacements=result.parts
 if worker==null and requested:
  requested=false;worker_revision=revision;worker=Thread.new()
  worker.start(calculate_damage.bind(desired_dents.duplicate(true)))
 var began:=Time.get_ticks_usec()
 var count:=0
 while not uploads.is_empty() and count<2 and Time.get_ticks_usec()-began<2000:
  var job:Dictionary=uploads.pop_front()
  var panel:Dictionary=panels[job.index]
  var mesh:=ArrayMesh.new()
  for i in range(job.surfaces.size()):
   mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,job.surfaces[i])
   mesh.surface_set_material(i,panel.materials[i])
  panel.node.mesh=mesh;count+=1
 if count>0:max_upload_ms=maxf(max_upload_ms,(Time.get_ticks_usec()-began)/1000.0)
func schedule_damage(dents:Array) -> void:
 revision+=1;uploads.clear();desired_dents=dents.duplicate(true)
 max_displacement=0;deformed_vertices=0;normal_changes=0;part_displacements.clear()
 for panel in panels:
  if dents.is_empty() or not touches(panel.bounds,dents):panel.node.mesh=panel.original
 requested=not dents.is_empty()
func calculate_damage(dents:Array) -> Dictionary:
 # Only immutable cached arrays/transforms here. Scene nodes and GPU uploads stay on the main thread.
 var jobs:Array=[];var parts:Dictionary={};var maximum:=0.0;var vertices:=0;var normals_changed:=0
 for index in range(panels.size()):
  var panel:Dictionary=panels[index]
  if not touches(panel.bounds,dents):continue
  var surfaces:Array=[];var part_max:=0.0
  var to_body:Transform3D=panel.to_body;var from_body:=to_body.affine_inverse()
  for surface in range(panel.arrays.size()):
   var arrays:Array=panel.arrays[surface].duplicate(true)
   var points:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX]
   var normals:PackedVector3Array=arrays[Mesh.ARRAY_NORMAL]
   var colors:=PackedColorArray();colors.resize(points.size());colors.fill(Color.WHITE)
   if panel.deformable[surface]:
    for i in range(points.size()):
     var start:Vector3=to_body*points[i];var offset:=displacement(start,dents);var moved:=offset.length()
     if moved<.0001:continue
     vertices+=1;maximum=maxf(maximum,moved);part_max=maxf(part_max,moved)
     points[i]=from_body*(start+offset)
     # Transform the authored smooth normal through the local deformation gradient.
     # Rebuilding triangle normals destroys smoothing on split GLTF vertices.
     if normals.size()==points.size():
      var old:Vector3=normals[i]
      var normal:Vector3=(from_body.basis.transposed()*old).normalized()
      var tangent:=normal.cross(Vector3.UP if absf(normal.y)<.9 else Vector3.RIGHT).normalized()
      var bitangent:=normal.cross(tangent)
      var t:=tangent+(displacement(start+tangent*.003,dents)-displacement(start-tangent*.003,dents))/.006
      var b:=bitangent+(displacement(start+bitangent*.003,dents)-displacement(start-bitangent*.003,dents))/.006
      normals[i]=(to_body.basis.transposed()*t.cross(b).normalized()).normalized()
      if normals[i].distance_to(old)>.02:normals_changed+=1
   arrays[Mesh.ARRAY_VERTEX]=points;arrays[Mesh.ARRAY_NORMAL]=normals;arrays[Mesh.ARRAY_COLOR]=colors
   surfaces.append(arrays)
  jobs.append({'index':index,'surfaces':surfaces});parts[panel.name]=part_max
 return {'jobs':jobs,'parts':parts,'maximum':maximum,'vertices':vertices,'normals':normals_changed}

var max_displacement:=0.0
var deformed_vertices:=0
var normal_changes:=0
var part_displacements:Dictionary={}
func body_transform(node:Node3D) -> Transform3D:
 return visual.nodes.body.global_transform.affine_inverse()*node.global_transform
func setup(v:Node3D) -> void:
 visual=v
 var rigid_names:Dictionary={}
 for side in ['left','right']:
  for kind in ['headlamp','indicator','tail']:
   var names:Array=[]
   var anchor_name:=''
   if kind=='headlamp':
    anchor_name='headlamp_lens_'+side
    for prefix in ['headlamp_lens_','headlamp_ribs_','headlamp_bezel_','headlamp_seat_','headlamp_reflector_']:names.append(prefix+side)
   elif kind=='indicator':
    anchor_name='fender_signal_housing_'+side
    for prefix in ['fender_signal_housing_','front_signal_mount_','indicator_front_','parking_front_']:names.append(prefix+side)
   else:anchor_name='tail_lamp_'+side;names.append(anchor_name)
   if not v.nodes.has(anchor_name):continue
   var anchor:MeshInstance3D=v.nodes[anchor_name]
   var centre:Vector3=body_transform(anchor)*anchor.get_aabb().get_center()
   var parts:Array=[]
   for name in names:
    if not v.nodes.has(name):continue
    var node:MeshInstance3D=v.nodes[name]
    rigid_names[name]=true
    parts.append({'node':node,'body_rest':body_transform(node),'parent_body':body_transform(node.get_parent())})
   groups.append({'kind':kind,'side':side,'centre':centre,'parts':parts})
 for node in v.nodes.values():
  if not node is MeshInstance3D:continue
  var part_name:=String(node.name)
  if "windscreen_pane" in part_name or part_name.begins_with("curtain_rear") or part_name.begins_with("mirror_glass_"):glass_parts.append(node)
  var structural:bool=bool(node.get_meta('damage_surface',false)) or String(node.name).begins_with('front_bumper') or String(node.name).begins_with('rear_bumper') or String(node.name).begins_with('hood_frame') or String(node.name).begins_with('hood_bow') or String(node.name).begins_with('hood_longitudinal_rail') or String(node.name)=='canvas_roof'
  var painted:=false
  for i in range(node.mesh.get_surface_count()):
   var source:Material=node.mesh.surface_get_material(i)
   if source and 'enamel' in source.resource_name.to_lower():painted=true
   if structural or painted:
    var mat:Material=node.get_active_material(i)
    if mat is StandardMaterial3D:mat.vertex_color_use_as_albedo=true
  if (painted or structural) and not rigid_names.has(String(node.name)):
   var rest:=body_transform(node)
   var bounds:=AABB()
   for i in range(8):
    var p:Vector3=rest*node.get_aabb().get_endpoint(i)
    bounds=AABB(p,Vector3.ZERO) if i==0 else bounds.expand(p)
   var cached:Array=[];var materials:Array=[];var deformable:Array=[]
   for surface in range(node.mesh.get_surface_count()):
    var material:Material=node.mesh.surface_get_material(surface)
    cached.append(node.mesh.surface_get_arrays(surface))
    materials.append(material);deformable.append(structural or (material and 'enamel' in material.resource_name.to_lower()))
   panels.append({'node':node,'name':String(node.name),'original':node.mesh,'to_body':rest,'bounds':bounds,'arrays':cached,'materials':materials,'deformable':deformable})
 for part in v.light_materials:
  var node:MeshInstance3D=v.nodes[part]
  var mat:=ShaderMaterial.new();mat.shader=preload('res://scripts/broken_lamp.gdshader')
  var bounds:AABB=node.get_aabb()
  mat.set_shader_parameter('lens_min',bounds.position);mat.set_shader_parameter('lens_size',bounds.size)
  mat.set_shader_parameter('tint',Color(.70,.25,.03,.85) if 'indicator' in String(part) else Color(.55,.05,.03,.85) if 'tail_lamp' in String(part) else Color(.68,.75,.71,.75))
  lamps.append({'broken_material':mat,'name':part,'node':node,'material':node.get_active_material(0)})
 for side in [-1,1]:
  var parts:Array=[];var bounds:=AABB();var first:=true
  for node in v.nodes.values():
   if not node is MeshInstance3D or not (String(node.name).begins_with('rear_bench') or String(node.name).begins_with('bench_support_bracket')):continue
   var rest:=body_transform(node)
   if signf((rest*node.get_aabb().get_center()).x)!=side:continue
   parts.append({'node':node,'body_rest':rest,'parent_body':body_transform(node.get_parent())})
   if String(node.name).begins_with('rear_bench'):
    for i in range(8):
     var point:Vector3=rest*node.get_aabb().get_endpoint(i)
     bounds=AABB(point,Vector3.ZERO) if first else bounds.expand(point);first=false
  if not parts.is_empty():benches.append({'side':side,'parts':parts,'bounds':bounds,'shift':0.0})
func fit_benches(dents:Array) -> void:
 for bench in benches:
  var bounds:AABB=bench.bounds;var side:float=bench.side;var intrusion:=0.0
  # Sample the sheet outside the cushion, and move the whole mounted assembly clear.
  for iy in range(5):
   for iz in range(17):
    var point:=Vector3(side*.72,lerpf(bounds.position.y,bounds.end.y,iy/4.0),lerpf(bounds.position.z,bounds.end.z,iz/16.0))
    intrusion=maxf(intrusion,-side*displacement(point,dents).x)
  var shift:float=intrusion+.015 if intrusion>.0001 else 0.0
  bench.shift=shift
  for part in bench.parts:
   var moved:Transform3D=part.body_rest;moved.origin.x-=side*shift
   part.node.transform=part.parent_body.affine_inverse()*moved
func displacement(point:Vector3,dents:Array) -> Vector3:
 var delta:=Vector3.ZERO
 for dent in dents:
  var centre:=Vector3(float(dent.across),float(dent.height),-float(dent.along))
  var offset:=point-centre;offset.y*=.65
  var radius:=maxf(.12,float(dent.radius))
  var d:=offset.length()
  if d>=radius:continue
  var weight:=pow(1-pow(d/radius,2),2)
  var inward:=Vector3(-centre.x,-.08,-centre.z).normalized()
  if dent.get('into') is Dictionary:
   var direction:Dictionary=dent.into
   inward=Vector3(float(direction.across),float(direction.up),-float(direction.along)).normalized()
  delta+=inward*float(dent.depth)*weight
 return delta
func touches(bounds:AABB,dents:Array) -> bool:
 for dent in dents:
  var centre:=Vector3(float(dent.across),float(dent.height),-float(dent.along))
  var near:=centre.clamp(bounds.position,bounds.end)
  var delta:=centre-near;delta.y*=.65
  if delta.length()<float(dent.radius)+.015:return true
 return false
func update(state:Dictionary) -> void:
 var j:Dictionary=state.jeep
 var damage:Dictionary=j.body
 var next_signature:=JSON.stringify(damage)+JSON.stringify(j.broken)
 if next_signature==signature:return
 signature=next_signature
 var dents:Array=damage.dents
 var next_dents:=JSON.stringify(dents)
 if next_dents!=dent_signature:
  var began:=Time.get_ticks_usec()
  dent_signature=next_dents;schedule_damage(dents)
  max_schedule_ms=maxf(max_schedule_ms,(Time.get_ticks_usec()-began)/1000.0)
 fit_benches(dents)
 # Lens, bezel and bracket move together with the crushed mounting panel.
 for group in groups:
  var centre:Vector3=group.centre
  var offset:=displacement(centre,dents)
  var part_id:String=('headlamp-' if group.kind=='headlamp' else 'indicator-front-' if group.kind=='indicator' else 'tail-lamp-')+group.side
  var broken:bool=j.broken.has(part_id)
  var twist:=Basis.IDENTITY
  if broken and group.kind=='indicator':twist=Basis(Vector3.FORWARD,.16 if group.side=='left' else -.16)*Basis(Vector3.RIGHT,.10)
  var deformation:=Transform3D(twist,centre+offset-twist*centre)
  for part in group.parts:
   var node:MeshInstance3D=part.node
   node.transform=part.parent_body.affine_inverse()*deformation*part.body_rest
   if String(node.name).begins_with('headlamp_ribs_'):node.visible=not broken
 for lamp in lamps:
  var name:String=lamp.name
  var side:='left' if 'left' in name else 'right'
  var key:=('headlamp-' if 'headlamp' in name else 'indicator-front-' if 'indicator_front' in name or 'parking_front_' in name else 'tail-lamp-' if 'tail_lamp' in name else '')+side
  if j.broken.has(key):
   lamp.node.set_surface_override_material(0,lamp.broken_material)
  else:lamp.node.set_surface_override_material(0,lamp.material)
 for node in glass_parts:
  var name_lower:=String(node.name).to_lower()
  var pane:='windscreen' if 'windscreen_pane' in name_lower else 'rear-window' if name_lower.begins_with('curtain_rear') else ''
  if pane!='':
   for surface in range(node.mesh.get_surface_count()):
    var mat:Material=node.get_active_material(surface)
    if mat is ShaderMaterial and mat.shader==preload('res://scripts/rain_glass.gdshader'):
     var value:String=damage.glass.get(pane,'whole')
     mat.set_shader_parameter('damage_state',0 if value=='whole' else 1 if value=='cracked' else 2)
     if pane=='windscreen':mat.set_shader_parameter('fracture_origin',Vector2(clampf(.5+float(damage.crack.across)/1.308,.08,.92),clampf(.5+float(damage.crack.up)/.425,.08,.92)))
  for side in ['left','right']:
   if name_lower=='mirror_glass_'+side:node.visible=damage.glass.get('mirror-'+side,'whole')!='broken'
