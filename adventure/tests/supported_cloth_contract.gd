extends SceneTree
const BASE='res://adventure/assets/supported-cloth/'
func boundary_motion(a:PackedFloat32Array,a_frame:int,b:PackedFloat32Array,b_frame:int,count:int)->float:
 var maximum=0.0
 for vertex in range(count):
  var first=(a_frame*count+vertex)*3;var next=(b_frame*count+vertex)*3
  maximum=maxf(maximum,Vector3(a[first],a[first+1],a[first+2]).distance_to(Vector3(b[next],b[next+1],b[next+2])))
 return maximum
func _initialize()->void:call_deferred('run')
func run()->void:
 if not FileAccess.file_exists(BASE+'manifest.json'):
  print('FAIL supported garment caches must be supplied for the actual boarding/driver poses');quit(1);return
 var data:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(BASE+'manifest.json'));var failures=[];var caches:Dictionary={}
 if not data.has('waist_weights'):failures.append('actual waist skin weights are missing')
 else:
  var weights=FileAccess.get_file_as_bytes(BASE+String(data.waist_weights)).to_float32_array()
  if weights.size()!=int(data.vertex_count):failures.append('waist weight data is incomplete')
  else:
   for value in weights:
    if not is_finite(value)or value<0 or value>1:failures.append('waist weights must be finite and bounded');break
   for row in range(49):
    if absf(weights[row*97+64]-weights[49*97+row*13])>.00001 or absf(weights[row*97]-weights[49*97+row*13+12])>.00001:
     failures.append('gesture skin weights split the wrapped seam');break
 for id in ['driver','passenger','enter_driver','exit_driver','enter_passenger','exit_passenger']:
  if not data.get('profiles',{}).has(id):failures.append('missing '+id);continue
  var profile:Dictionary=data.profiles[id];var points=FileAccess.get_file_as_bytes(BASE+String(profile.file)).to_float32_array()
  if not profile.has('waist_ref'):failures.append(id+' lacks its baked waist gesture reference')
  else:
   var reference=FileAccess.get_file_as_bytes(BASE+String(profile.waist_ref)).to_float32_array()
   if reference.size()!=int(profile.frames)*12:failures.append(id+' has incomplete waist reference transforms')
   else:
    for value in reference:
     if not is_finite(value):failures.append(id+' has non-finite waist references');break
  var expected=int(data.vertex_count)*int(profile.frames)*3
  if points.size()!=expected:failures.append(id+' has incomplete position data');continue
  caches[id]={'points':points,'frames':int(profile.frames)}
  var finite=true
  for value in points:
   if not is_finite(value):finite=false;break
  if not finite:failures.append(id+' has non-finite geometry')
  var maximum=0.0;var stride=int(data.vertex_count)*3
  var seam_gap=0.0
  for frame in range(int(profile.frames)):
   for row in range(49):
    for pair in [[row*97+64,49*97+row*13],[row*97,49*97+row*13+12]]:
     var a=frame*stride+int(pair[0])*3;var b=frame*stride+int(pair[1])*3
     seam_gap=maxf(seam_gap,Vector3(points[a],points[a+1],points[a+2]).distance_to(Vector3(points[b],points[b+1],points[b+2])))
  if seam_gap>.00001:failures.append(id+' has a split wrapped seam')
  for frame in range(1,int(profile.frames)):
   for index in range(int(data.vertex_count)):
    var a=(frame-1)*stride+index*3;var b=a+stride
    maximum=maxf(maximum,Vector3(points[a],points[a+1],points[a+2]).distance_to(Vector3(points[b],points[b+1],points[b+2])))
  if maximum>.12:failures.append(id+' jumps more than 12 cm between adjacent cache phases')
  print('SUPPORTED_CLOTH_DATA ',{'id':id,'frames':profile.frames,'vertices':data.vertex_count,'maximum_adjacent_step':maximum,'seam_gap':seam_gap,'finite':finite})
 for seat in ['driver','passenger']:
  var entry='enter_'+seat;var exit='exit_'+seat
  if not caches.has(entry)or not caches.has(seat)or not caches.has(exit):continue
  var n=int(data.vertex_count)
  var entry_settled=boundary_motion(caches[entry].points,caches[entry].frames-1,caches[seat].points,0,n)
  var settled_exit=boundary_motion(caches[seat].points,0,caches[exit].points,0,n)
  var outside=boundary_motion(caches[entry].points,0,caches[exit].points,caches[exit].frames-1,n)
  if entry_settled>.02:failures.append(seat+' garment jumps at the entry-to-seated handoff')
  if settled_exit>.02:failures.append(seat+' garment jumps at the seated-to-exit handoff')
  if outside>.02:failures.append(seat+' garment does not return to its standing fit')
  print('SUPPORTED_CLOTH_BOUNDARIES ',{'seat':seat,'entry_to_settled':entry_settled,'settled_to_exit':settled_exit,'outside_reverse':outside})
 print('SUPPORTED_CLOTH_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
