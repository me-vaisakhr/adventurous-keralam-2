extends SceneTree
## Development source data for a coherent seated garment fit.
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var output='/tmp/monsoon-chair-guide-input'
var person
func _initialize()->void:call_deferred('run')
func write_points(name:String,points:PackedVector3Array)->void:
 var file=FileAccess.open(output+'/'+name,FileAccess.WRITE);file.store_buffer(points.to_byte_array());file.close()
func bones()->Dictionary:
 var result={};var transform:Transform3D=person.global_transform.affine_inverse()*person.rig.global_transform
 for index in range(person.rig.get_bone_count()):
  var bone:Transform3D=transform*person.rig.get_bone_global_pose(index);var raw=[]
  for p in [bone.basis.x,bone.basis.y,bone.basis.z,bone.origin]:raw.append_array([p.x,p.y,p.z])
  result[person.rig.get_bone_name(index)]=raw
 return result
func run()->void:
 DirAccess.make_dir_recursive_absolute(output)
 var jeep=Fixtures.new();root.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 person=load('res://adventure/person_visual.gd').new();root.add_child(person)
 person._seek('Standing',0)
 var standing_bones=bones();var standing_skin=Surface.skin_geometry(person,[])
 write_points('standing-skin.f32',standing_skin.points)
 var standing_cloth=PackedVector3Array()
 for row in range(49):
  for col in range(97):standing_cloth.append(Surface._cached(person,'Standing',0,Vector2(col/96.0,row/48.0)))
 for row in range(49):
  for col in range(13):standing_cloth.append(standing_cloth[row*97+64].lerp(standing_cloth[row*97],col/12.0))
 write_points('standing-cloth.f32',standing_cloth)
 person._seek('Chair',.52)
 var source=Surface.skin_geometry(person,[]);write_points('chair-skin.f32',source.points)
 var file=FileAccess.open(output+'/skin-indices.i32',FileAccess.WRITE);file.store_buffer(source.indices.to_byte_array());file.close()
 var cloth=PackedVector3Array();var uv=PackedVector2Array()
 for row in range(49):
  for col in range(97):
   var coordinate=Vector2(col/96.0,row/48.0);uv.append(coordinate);cloth.append(Surface._cached(person,'Chair',.52,coordinate))
 for row in range(49):
  for col in range(13):uv.append(Vector2(64/96.0,row/48.0));cloth.append(cloth[row*97+64].lerp(cloth[row*97],col/12.0))
 write_points('chair-cloth.f32',cloth);file=FileAccess.open(output+'/cloth-uv.f32',FileAccess.WRITE);file.store_buffer(uv.to_byte_array());file.close()
 var arrays=person.cloth.mesh.surface_get_arrays(0);file=FileAccess.open(output+'/cloth-indices.i32',FileAccess.WRITE);file.store_buffer(arrays[Mesh.ARRAY_INDEX].to_byte_array());file.close()
 var metadata={'version':1,'cloth_vertex_count':cloth.size(),'skin_vertex_count':source.points.size(),'source_phase':.52,'source_bones':bones(),'standing_bones':standing_bones,'skin_labels':source.labels,'targets':{}}
 for seat in ['driver','passenger']:
  person.transform=Layout.root_transform(seat);person.request_motion('Chair',.01)
  for warmup in range(40):
   person.tick(1.0/60)
   if seat=='driver':person.pose_driver(jeep,{'jeep':{'steered':0.},'controls':{'key':'off','brake':0.}})
   else:person.pose_rider(jeep,seat)
  var target=Surface.skin_geometry(person,[]);var local_points=PackedVector3Array()
  for point in target.points:local_points.append(person.to_local(point))
  write_points(seat+'-skin.local.f32',local_points);write_points(seat+'-skin.world.f32',target.points)
  var root_transform=person.global_transform;var transform=[]
  for p in [root_transform.basis.x,root_transform.basis.y,root_transform.basis.z,root_transform.origin]:transform.append_array([p.x,p.y,p.z])
  metadata.targets[seat]={'bones':bones(),'root':transform,'pose_errors':person.pose_errors.duplicate(true)}
 file=FileAccess.open(output+'/metadata.json',FileAccess.WRITE);file.store_string(JSON.stringify(metadata,'  '));file.close()
 print('CHAIR_GUIDE_INPUT ',output,' vertices ',cloth.size(),' skin ',source.points.size());quit()
