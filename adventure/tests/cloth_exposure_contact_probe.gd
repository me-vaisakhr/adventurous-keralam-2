extends SceneTree
## Test-only exact contact probes at the barycentric points witnessed by the
## native coverage audit. Reads no baker cage, normal field or hidden-tuck mask.
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
var args:PackedStringArray
func _initialize()->void:call_deferred('run')
func option(name:String,fallback:String='')->String:
 var at=args.find(name)
 return String(args[at+1]) if at>=0 and at+1<args.size() else fallback
func matrix(values:PackedFloat32Array,offset:int)->Transform3D:
 return Transform3D(Basis(Vector3(values[offset],values[offset+1],values[offset+2]),Vector3(values[offset+3],values[offset+4],values[offset+5]),Vector3(values[offset+6],values[offset+7],values[offset+8])),Vector3(values[offset+9],values[offset+10],values[offset+11]))
func points(path:String,frame:int,count:int,transform:Transform3D=Transform3D.IDENTITY)->PackedVector3Array:
 var file=FileAccess.open(path,FileAccess.READ);file.seek(frame*count*12)
 var raw=file.get_buffer(count*12).to_float32_array();var result=PackedVector3Array()
 for i in range(count):result.append(transform*Vector3(raw[i*3],raw[i*3+1],raw[i*3+2]))
 return result
func faces(vertices:PackedVector3Array,indices:PackedInt32Array)->Array:
 var result:Array=[]
 for i in range(0,indices.size(),3):
  var ids=[indices[i],indices[i+1],indices[i+2]]
  var a:Vector3=vertices[ids[0]];var b:Vector3=vertices[ids[1]];var c:Vector3=vertices[ids[2]]
  if (b-a).cross(c-a).length_squared()<1e-24:continue
  result.append({'a':a,'b':b,'c':c,'ids':ids,'bounds':AABB(a,Vector3.ZERO).expand(b).expand(c)})
 return result
func barycentric(point:Vector3,a:Vector3,b:Vector3,c:Vector3)->Vector3:
 var u=b-a;var v=c-a;var w=point-a
 var uu=u.dot(u);var uv=u.dot(v);var vv=v.dot(v);var wu=w.dot(u);var wv=w.dot(v);var den=uu*vv-uv*uv
 var y=(vv*wu-uv*wv)/den;var z=(uu*wv-uv*wu)/den
 return Vector3(1-y-z,y,z)
func contact(point:Vector3,skin_faces:Array,tree:Dictionary,skin:Dictionary)->Dictionary:
 var nearest=Surface._nearest_skin(point,skin_faces,tree)
 var inside=tree.bounds.has_point(point) and Surface._inside_closed_skin(point,skin_faces,tree)
 var face:Dictionary=skin_faces[int(nearest.face)]
 return {'signed_body_gap_m':sqrt(float(nearest.distance_squared))*(-1 if inside else 1),'inside_actual_body':inside,'nearest_skin_point':nearest.point,'nearest_skin_ids':face.ids,'nearest_skin_label':skin.labels[face.ids[0]]}
func json_value(value):
 if value is Vector3:return [value.x,value.y,value.z]
 if value is Vector2 or value is Vector2i:return [value.x,value.y]
 if value is Array:
  var result=[]
  for item in value:result.append(json_value(item))
  return result
 if value is Dictionary:
  var result={}
  for key in value:result[key]=json_value(value[key])
  return result
 return value
func run()->void:
 args=OS.get_cmdline_user_args()
 var source=option('--input','/tmp/monsoon-natural-cloth-input')
 var metadata:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(source+'/manifest.json'))
 for path in metadata.geometry_sources:
  if FileAccess.get_sha256(path)!=String(metadata.geometry_sources[path]):push_error('Frozen geometry changed: '+path);quit(1);return
 var id=option('--profile','enter_driver');var frame=int(option('--frame','130'));var profile:Dictionary={}
 for item in metadata.profiles:
  if String(item.id)==id:profile=item
 if profile.is_empty():push_error('Unknown profile');quit(1);return
 var person=load('res://adventure/person_visual.gd').new();root.add_child(person);await process_frame
 var roots=FileAccess.get_file_as_bytes(source+'/'+String(profile.roots)).to_float32_array()
 var poses=FileAccess.get_file_as_bytes(source+'/'+String(profile.pose)).to_float32_array()
 person.global_transform=matrix(roots,frame*12)
 for bone in range(int(metadata.bone_count)):person.rig.set_bone_pose(bone,matrix(poses,(frame*int(metadata.bone_count)+bone)*12))
 person.rig.force_update_all_bone_transforms()
 var skin=Surface.skin_geometry(person,[]);var expected=points(source+'/'+String(profile.skin),frame,int(metadata.skin_vertex_count))
 var maximum=0.0
 for i in range(expected.size()):maximum=maxf(maximum,Vector3(skin.points[i]).distance_to(expected[i]))
 if maximum>.0001:push_error('Actual rig does not match frozen body');quit(1);return
 var count=int(metadata.vertex_count)
 var candidate_path=option('--candidate')+'/'+id+'.positions.f32'
 var original_path=option('--reference','/tmp/monsoon-natural-stable-base-cache')+'/'+id+'.positions.f32'
 var current=points(candidate_path,0,count,person.global_transform)
 var original=points(original_path,frame,count,person.global_transform)
 var arrays=person.cloth.mesh.surface_get_arrays(0);var indices:PackedInt32Array=arrays[Mesh.ARRAY_INDEX];var uv:PackedVector2Array=arrays[Mesh.ARRAY_TEX_UV]
 var depths=FileAccess.get_file_as_bytes(source+'/'+String(metadata.binding_depths)).to_float32_array()
 var cloth_faces=faces(current,indices);var skin_faces=faces(skin.points,skin.indices)
 var cloth_tree=Surface._skin_tree(cloth_faces,range(cloth_faces.size()));var skin_tree=Surface._skin_tree(skin_faces,range(skin_faces.size()))
 var audit:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(option('--audit')))
 var rows:Array=[];var seen={};var vertex_contacts={}
 for capture in audit.coverage:
  for location in capture.get('locations',[]):
   var raw:Array=location.world;var observed=Vector3(raw[0],raw[1],raw[2]);var key=str(observed)
   if seen.has(key):continue
   seen[key]=true
   var nearest=Surface._nearest_skin(observed,cloth_faces,cloth_tree);var face:Dictionary=cloth_faces[int(nearest.face)]
   var weights=barycentric(nearest.point,face.a,face.b,face.c)
   var before:Vector3=original[face.ids[0]]*weights.x+original[face.ids[1]]*weights.y+original[face.ids[2]]*weights.z
   var coordinate:Vector2=uv[face.ids[0]]*weights.x+uv[face.ids[1]]*weights.y+uv[face.ids[2]]*weights.z
   var depth=depths[face.ids[0]]*weights.x+depths[face.ids[1]]*weights.y+depths[face.ids[2]]*weights.z
   var corners:Array=[]
   for index in face.ids:
    if not vertex_contacts.has(index):vertex_contacts[index]={'vertex':index,'uv':uv[index],'source_depth_m':depths[index],'original':contact(original[index],skin_faces,skin_tree,skin),'candidate':contact(current[index],skin_faces,skin_tree,skin)}
    corners.append(vertex_contacts[index])
   var row={'view':capture.view,'pixel':location.pixel,'native_body_region':location.body_region,'native_body_world':observed,'cloth_triangle_ids':face.ids,'barycentric':weights,'cloth_uv':coordinate,'source_depth_m':depth,'original_cloth_world':before,'candidate_cloth_world':nearest.point,'repair_m':before.distance_to(nearest.point),'original':contact(before,skin_faces,skin_tree,skin),'candidate':contact(nearest.point,skin_faces,skin_tree,skin),'corners':corners}
   rows.append(row)
   print('EXPOSURE_CONTACT ',{'view':capture.view,'pixel':location.pixel,'ids':face.ids,'uv':coordinate,'depth':depth,'original_gap_m':row.original.signed_body_gap_m,'candidate_gap_m':row.candidate.signed_body_gap_m,'repair_m':row.repair_m})
 var result={'profile':id,'frame':frame,'candidate_sha256':FileAccess.get_sha256(candidate_path),'actual_body_replay_max_m':maximum,'probes':rows}
 var output=option('--output','/tmp/monsoon-exposure-contact-probes.json');var file=FileAccess.open(output,FileAccess.WRITE);file.store_string(JSON.stringify(json_value(result),'  '));file.close()
 print('EXPOSURE_CONTACT_RESULT ',output,' ',rows.size(),' actual body replay ',maximum);quit()
