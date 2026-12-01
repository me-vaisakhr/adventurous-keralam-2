extends SceneTree
class RecordingPerson extends 'res://adventure/person_visual.gd':
 var source_unchanged=true
 var rig_unchanged=true
 func _make_first_person_body()->void:
  var source=actor.find_child('StudyBody',true,false)as MeshInstance3D
  var arrays:Array=[];var poses:Array=[]
  for surface in range(source.mesh.get_surface_count()):arrays.append(source.mesh.surface_get_arrays(surface).duplicate(true))
  for bone in range(rig.get_bone_count()):poses.append(rig.get_bone_pose(bone))
  super._make_first_person_body()
  source_unchanged=source.mesh.get_surface_count()==arrays.size()
  for surface in range(arrays.size()):source_unchanged=source_unchanged and source.mesh.surface_get_arrays(surface)==arrays[surface]
  for bone in range(poses.size()):rig_unchanged=rig_unchanged and rig.get_bone_pose(bone)==poses[bone]
var failures:Array[String]=[]
var results:Array=[]
func _initialize()->void:call_deferred('run')
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func labels(person,source:MeshInstance3D,arrays:Array)->Array[String]:
 var names:Array[String]=[]
 for binding in range(source.skin.get_bind_count()):
  var bone=source.skin.get_bind_bone(binding)
  if bone<0:bone=person.rig.find_bone(source.skin.get_bind_name(binding))
  names.append(String(person.rig.get_bone_name(bone)))
 var vertices:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX];var bones=arrays[Mesh.ARRAY_BONES];var weights=arrays[Mesh.ARRAY_WEIGHTS];var influences=int(bones.size()/vertices.size());var result:Array[String]=[]
 for vertex in range(vertices.size()):
  var highest=-1.0;var label=''
  for influence in range(influences):
   var offset=vertex*influences+influence
   if float(weights[offset])>highest:highest=float(weights[offset]);label=names[int(bones[offset])]
  result.append(label)
 return result
func key(a:int,b:int,c:int)->String:return str(a)+':'+str(b)+':'+str(c)
func limb_groups(label:String)->Array[String]:
 var result:Array[String]=[]
 for side in ['l','r']:
  if not label.ends_with('_'+side):continue
  if label.begins_with('hand_')or label.begins_with('thumb_')or label.begins_with('index_')or label.begins_with('middle_')or label.begins_with('ring_')or label.begins_with('pinky_'):result.append('palm_'+side)
  for prefix in ['upperarm_','lowerarm_','thigh_','calf_','foot_']:
   if label.begins_with(prefix):result.append(prefix+side)
 return result
func inspect(at:Vector3,tilt:Vector3=Vector3.ZERO)->Dictionary:
 var person=RecordingPerson.new();person.position=at;person.rotation=tilt;root.add_child(person)
 var source=person.actor.find_child('StudyBody',true,false)as MeshInstance3D;var view:MeshInstance3D=person.first_person_body;var topology=HashingContext.new();topology.start(HashingContext.HASH_SHA256)
 var source_counts:Dictionary={};var retained_counts:Dictionary={};var head_source=0;var head_retained=0;var binding=true;var retained_by_surface:Dictionary={};var attributes=true
 for surface in range(view.mesh.get_surface_count()):
  var shown=view.mesh.surface_get_arrays(surface);var matched=-1
  for candidate in range(source.mesh.get_surface_count()):
   var original=source.mesh.surface_get_arrays(candidate)
   if shown[Mesh.ARRAY_VERTEX]==original[Mesh.ARRAY_VERTEX]and shown[Mesh.ARRAY_BONES]==original[Mesh.ARRAY_BONES]and shown[Mesh.ARRAY_WEIGHTS]==original[Mesh.ARRAY_WEIGHTS]:matched=candidate;break
  binding=binding and matched>=0
  if matched<0:continue
  var original=source.mesh.surface_get_arrays(matched)
  for channel in [Mesh.ARRAY_VERTEX,Mesh.ARRAY_BONES,Mesh.ARRAY_WEIGHTS]:attributes=attributes and shown[channel]==original[channel]
  var indices:PackedInt32Array=shown[Mesh.ARRAY_INDEX];var kept:Dictionary={}
  for triangle in range(0,indices.size(),3):kept[key(indices[triangle],indices[triangle+1],indices[triangle+2])]=true
  retained_by_surface[matched]=kept;topology.update(var_to_bytes(matched));topology.update(indices.to_byte_array())
 for surface in range(source.mesh.get_surface_count()):
  var original=source.mesh.surface_get_arrays(surface);var indices:PackedInt32Array=original[Mesh.ARRAY_INDEX];var dominant=labels(person,source,original);var kept:Dictionary=retained_by_surface.get(surface,{})
  for triangle in range(0,indices.size(),3):
   var ids=[indices[triangle],indices[triangle+1],indices[triangle+2]];var groups:Dictionary={};var head=true
   for vertex in ids:
    var label=dominant[vertex]
    head=head and(label=='head'or label.begins_with('neck_'))
    for group in limb_groups(label):groups[group]=true
   var present=kept.has(key(ids[0],ids[1],ids[2]))
   for group in groups:
    source_counts[group]=int(source_counts.get(group,0))+1
    if present:retained_counts[group]=int(retained_counts.get(group,0))+1
   if head:head_source+=1;head_retained+=1 if present else 0
 binding=binding and view.skin==source.skin and view.skeleton==source.skeleton and view.transform==source.transform and view.get_parent()==source.get_parent()
 var row={'altitude':at.y,'tilt':str(tilt),'surface_count':view.mesh.get_surface_count(),'topology_sha256':topology.finish().hex_encode(),'source_limbs':source_counts,'retained_limbs':retained_counts,'head_source_triangles':head_source,'head_retained_triangles':head_retained,'binding_exact':binding,'attributes_exact':attributes,'source_exact':person.source_unchanged,'rig_exact':person.rig_unchanged,'layer8_visible':view.layers==8 and source.layers==4}
 results.append(row);person.free();return row
func run()->void:
 var reference=''
 for item in [[Vector3.ZERO,Vector3.ZERO],[Vector3(0,2,0),Vector3.ZERO],[Vector3(0,-2,0),Vector3.ZERO],[Vector3(0,.65,0),Vector3(.2,.7,-.15)]]:
  var row=inspect(item[0],item[1]);var label='first-person mesh at altitude '+str(row.altitude)+' tilt '+str(row.tilt)
  if reference.is_empty():reference=row.topology_sha256
  check(row.topology_sha256==reference,label+' retains the same anatomical triangle topology')
  for group in ['palm_l','palm_r','upperarm_l','upperarm_r','lowerarm_l','lowerarm_r','thigh_l','thigh_r','calf_l','calf_r','foot_l','foot_r']:
   check(int(row.source_limbs.get(group,0))>0 and int(row.retained_limbs.get(group,0))==int(row.source_limbs.get(group,0)),label+' retains every '+group+' skin triangle ('+str(row.retained_limbs.get(group,0))+'/'+str(row.source_limbs.get(group,0))+')')
  check(row.head_source_triangles>0 and row.head_retained_triangles==0,label+' removes camera-obstructing head/neck skin')
  check(row.binding_exact and row.attributes_exact and row.layer8_visible,label+' preserves exact vertices, bone weights and Skin binding on camera layer8')
  check(row.source_exact and row.rig_exact,label+' leaves original StudyBody arrays and rig poses byte-identical')
 FileAccess.open('/tmp/monsoon-first-person-body-results.json',FileAccess.WRITE).store_string(JSON.stringify(results,' '));print('FIRST_PERSON_BODY_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
