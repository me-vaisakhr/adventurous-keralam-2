extends SceneTree
## Native, test-only candidate review. No assets are installed or body hidden.
## Usage: -- <candidate-dir> --profile enter_driver --frame 112
## Omit --profile to review both front seats entering and exiting. --dense
## selects every exported pose; --phase .25,.5,.75 or --frame 45,90 overrides.
const Boarding=preload('res://adventure/boarding_motion.gd')
const Layout=preload('res://adventure/occupant_layout.gd')
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
const SOURCE='/tmp/monsoon-natural-cloth-input'
const VIEWS=['side','front','rear','cabin','low-side']
const COLORS={'thigh_l':Color(1,0,1),'thigh_r':Color(1,0,.25),'pelvis':Color(1,1,0),'lower_leg':Color(0,1,1)}
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var args:PackedStringArray
var source_dir=SOURCE
var directory=''
var output='/tmp/monsoon-cloth-candidate-audit'
var metadata:Dictionary
var candidate_manifest:Dictionary={}
var person
var jeep
var world:Node3D
var camera:Camera3D
var markers:Dictionary={}
var marker_faces:Array=[]
var rows:Array=[]
var failures:Array[String]=[]
var geometry_rows:Array=[]
var max_replay_error=0.0
var binding_depths=PackedFloat32Array()
func _initialize()->void:call_deferred('run')
func option(name:String,fallback:String='')->String:
 var i=args.find(name)
 return String(args[i+1]) if i>=0 and i+1<args.size() else fallback
func fail(message:String)->void:
 failures.append(message);push_error(message)
func json_value(value):
 if value is Vector3:return [value.x,value.y,value.z]
 if value is Vector2 or value is Vector2i:return [value.x,value.y]
 if value is Dictionary:
  var result={}
  for key in value:result[key]=json_value(value[key])
  return result
 if value is Array:
  var result=[]
  for item in value:result.append(json_value(item))
  return result
 return value
func matrix(values:PackedFloat32Array,offset:int)->Transform3D:
 return Transform3D(Basis(Vector3(values[offset],values[offset+1],values[offset+2]),Vector3(values[offset+3],values[offset+4],values[offset+5]),Vector3(values[offset+6],values[offset+7],values[offset+8])),Vector3(values[offset+9],values[offset+10],values[offset+11]))
func read_frame(path:String,frame:int,count:int)->PackedVector3Array:
 var file=FileAccess.open(path,FileAccess.READ)
 file.seek(frame*count*12)
 var raw=file.get_buffer(count*12).to_float32_array();var points=PackedVector3Array()
 for i in range(count):points.append(Vector3(raw[i*3],raw[i*3+1],raw[i*3+2]))
 return points
func clip_polygon(polygon:Array,origin:Vector3,axis:Vector3,limit:float,above:bool)->Array:
 var clipped:Array=[]
 if polygon.is_empty():return clipped
 var previous:Vector3=polygon[-1];var pd=(previous-origin).dot(axis)-limit
 for current in polygon:
  var cd=(Vector3(current)-origin).dot(axis)-limit
  var pin=pd>=0 if above else pd<=0;var cin=cd>=0 if above else cd<=0
  if pin!=cin:clipped.append(previous.lerp(current,pd/(pd-cd)))
  if cin:clipped.append(current)
  previous=current;pd=cd
 return clipped
func marker_meshes(skin:Dictionary,bias:float=.0005)->void:
 marker_faces.clear()
 var vertices:Dictionary={}
 for label in COLORS:vertices[label]=PackedVector3Array()
 var pelvis:Vector3=person.world_point('pelvis')
 var local_pelvis:Vector3=person.rig.to_local(pelvis)
 for i in range(0,skin.indices.size(),3):
  var ids=[skin.indices[i],skin.indices[i+1],skin.indices[i+2]]
  var polygon:Array=[skin.points[ids[0]],skin.points[ids[1]],skin.points[ids[2]]]
  var labels:Array=[skin.labels[ids[0]],skin.labels[ids[1]],skin.labels[ids[2]]]
  var label='';var centre=pelvis
  for name in labels:
   if String(name).begins_with('thigh_'):label=String(name);break
  if label.is_empty():
   for name in labels:
    if String(name).begins_with('calf_'):label=String(name);break
  if label.is_empty() and 'pelvis' in labels:label='pelvis'
  if label.is_empty():continue
  if label.begins_with('thigh_') or label.begins_with('calf_'):
   var side=label.right(1);var lower=label.begins_with('calf_')
   var hip:Vector3=person.world_point(('calf_' if lower else 'thigh_')+side)
   var knee:Vector3=person.world_point(('foot_' if lower else 'calf_')+side)
   var line=knee-hip;var axis=line/line.length_squared()
   polygon=clip_polygon(polygon,hip,axis,.15 if lower else -.03,true)
   polygon=clip_polygon(polygon,hip,axis,.85 if lower else .67,false)
   if lower:label='lower_leg'
   for p in range(polygon.size()):
    var t=clampf((Vector3(polygon[p])-hip).dot(axis),0,1)
    centre=hip+line*t
    polygon[p]=Vector3(polygon[p])+(Vector3(polygon[p])-centre).normalized()*bias
  else:
   # Clip actual triangles at the torso boundary instead of dropping faces
   # whose third corner falls outside the selected anatomical region.
   var up:Vector3=person.rig.global_basis.y.normalized()
   polygon=clip_polygon(polygon,person.rig.to_global(local_pelvis),up,.03,false)
   for p in range(polygon.size()):polygon[p]=Vector3(polygon[p])+(Vector3(polygon[p])-pelvis).normalized()*bias
  for p in range(1,polygon.size()-1):
   var a:Vector3=polygon[0];var b:Vector3=polygon[p];var c:Vector3=polygon[p+1]
   vertices[label].append_array(PackedVector3Array([a,b,c]))
   if label!='lower_leg':marker_faces.append({'a':a,'b':b,'c':c,'label':label})
 for label in vertices:
  var arrays=[];arrays.resize(Mesh.ARRAY_MAX);arrays[Mesh.ARRAY_VERTEX]=vertices[label]
  var mesh=ArrayMesh.new()
  if not vertices[label].is_empty():mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
  markers[label].mesh=mesh
func classify(image:Image)->Dictionary:
 image.convert(Image.FORMAT_RGBA8);var bytes=image.get_data()
 var counts={'thigh_l':0,'thigh_r':0,'pelvis':0,'lower_leg':0};var all_pixels:Array=[];var samples:Array=[]
 for i in range(0,bytes.size(),4):
  var red=bytes[i]>240;var green=bytes[i+1]>240;var blue=bytes[i+2]>240;var label=''
  if red and bytes[i+1]<40 and blue:label='thigh_l'
  elif red and bytes[i+1]<40 and bytes[i+2]>40 and bytes[i+2]<100:label='thigh_r'
  elif red and green and bytes[i+2]<40:label='pelvis'
  elif bytes[i]<40 and green and blue:label='lower_leg'
  if label.is_empty():continue
  counts[label]+=1
  if label!='lower_leg':
   var pixel=i/4;all_pixels.append(Vector2i(pixel%image.get_width(),pixel/image.get_width()))
 for i in range(mini(12,all_pixels.size())):
  samples.append(all_pixels[roundi(i*(all_pixels.size()-1)/float(maxi(1,mini(12,all_pixels.size())-1)))])
 counts['upper']=int(counts.thigh_l)+int(counts.thigh_r)+int(counts.pelvis)
 counts['sample_pixels']=samples
 return counts
func triangles(geometry:Dictionary)->Array:
 var result:Array=[]
 for i in range(0,geometry.indices.size(),3):
  var ids=[geometry.indices[i],geometry.indices[i+1],geometry.indices[i+2]]
  var a:Vector3=geometry.points[ids[0]];var b:Vector3=geometry.points[ids[1]];var c:Vector3=geometry.points[ids[2]]
  if (b-a).cross(c-a).length_squared()<1e-20:continue
  result.append({'a':a,'b':b,'c':c,'ids':ids,'bounds':AABB(a,Vector3.ZERO).expand(b).expand(c)})
 return result
func exposure_locations(pixels:Array,garment:Dictionary)->Array:
 var result:Array=[];var cloth_faces=triangles(garment)
 if cloth_faces.is_empty():return result
 var tree=Surface._skin_tree(cloth_faces,range(cloth_faces.size()))
 for pixel in pixels:
  var centre=Vector2(pixel)+Vector2(.5,.5)
  var origin=camera.project_ray_origin(centre);var direction=camera.project_ray_normal(centre);var best=INF;var location=Vector3.ZERO;var label=''
  for face in marker_faces:
   var edge1:Vector3=face.b-face.a;var edge2:Vector3=face.c-face.a
   var h=direction.cross(edge2);var det=edge1.dot(h)
   if absf(det)<1e-12:continue
   var s:Vector3=origin-face.a;var u=s.dot(h)/det
   if u<0 or u>1:continue
   var q=s.cross(edge1);var v=direction.dot(q)/det
   if v<0 or u+v>1:continue
   var distance=edge2.dot(q)/det
   if distance>0 and distance<best:best=distance;location=origin+direction*distance;label=face.label
  if best==INF:continue
  var nearest=Surface._nearest_skin(location,cloth_faces,tree);var face:Dictionary=cloth_faces[int(nearest.face)]
  var uv=Vector2.ZERO
  if garment.uv.size()==garment.points.size():
   var v0:Vector3=face.b-face.a;var v1:Vector3=face.c-face.a;var v2:Vector3=nearest.point-face.a
   var d00=v0.dot(v0);var d01=v0.dot(v1);var d11=v1.dot(v1);var d20=v2.dot(v0);var d21=v2.dot(v1)
   var denominator=d00*d11-d01*d01
   var bv=(d11*d20-d01*d21)/denominator;var bw=(d00*d21-d01*d20)/denominator
   var bc=Vector3(1-bv-bw,bv,bw)
   uv=garment.uv[face.ids[0]]*bc.x+garment.uv[face.ids[1]]*bc.y+garment.uv[face.ids[2]]*bc.z
  result.append({'pixel':pixel,'body_region':label,'world':location,'nearest_cloth_gap_m':sqrt(float(nearest.distance_squared)),'nearest_cloth_uv':uv})
 return result
func contour(profile:String,frame:int,skin:Dictionary,garment:Dictionary)->Dictionary:
 # Reject a cloth balloon even if it covers the sentinel. The reference is
 # the actual posed pelvis/thigh/calf triangle surface, never a solver cage.
 var restricted_indices=PackedInt32Array()
 for i in range(0,skin.indices.size(),3):
  var keep=false
  for k in range(3):
   var label:String=skin.labels[skin.indices[i+k]]
   if label=='pelvis' or label.begins_with('thigh_') or label.begins_with('calf_'):keep=true
  if keep:restricted_indices.append_array(skin.indices.slice(i,i+3))
 var faces=triangles({'points':skin.points,'indices':restricted_indices})
 var tree=Surface._skin_tree(faces,range(faces.size()))
 var gaps:Array[float]=[];var maximum=0.0;var witness:Dictionary={}
 # Material source depth chooses the two layers by their physical height,
 # avoiding the folded UV's return to the waist. Include face interiors.
 for i in range(garment.points.size()):
  if i%4!=0 or binding_depths[i]<.055 or binding_depths[i]>.30:continue
  var nearest=Surface._nearest_skin(garment.points[i],faces,tree)
  var gap=sqrt(float(nearest.distance_squared));gaps.append(gap)
  if gap>maximum:
   maximum=gap;witness={'vertex':i,'uv':garment.uv[i],'garment':garment.points[i],'actual_body':nearest.point,'skin_ids':faces[int(nearest.face)].ids}
 for i in range(0,garment.indices.size(),3*23):
  var ids=[garment.indices[i],garment.indices[i+1],garment.indices[i+2]]
  var depth=(binding_depths[ids[0]]+binding_depths[ids[1]]+binding_depths[ids[2]])/3
  if depth<.055 or depth>.30:continue
  var p:Vector3=(garment.points[ids[0]]+garment.points[ids[1]]+garment.points[ids[2]])/3
  var nearest=Surface._nearest_skin(p,faces,tree)
  var gap=sqrt(float(nearest.distance_squared));gaps.append(gap)
  if gap>maximum:
   maximum=gap;witness={'triangle_offset':i,'garment':p,'actual_body':nearest.point,'skin_ids':faces[int(nearest.face)].ids}
 gaps.sort()
 var p95=0.0 if gaps.is_empty() else gaps[roundi(.95*(gaps.size()-1))]
 var seam_gap=0.0;var seam_witness=[]
 for row in range(49):
  for pair in [[row*97+64,49*97+row*13],[row*97,49*97+row*13+12]]:
   var gap=Vector3(garment.points[pair[0]]).distance_to(garment.points[pair[1]])
   if gap>seam_gap:seam_gap=gap;seam_witness=pair
 var degenerate=0;var maximum_edge=0.0
 for i in range(0,garment.indices.size(),3):
  var a:Vector3=garment.points[garment.indices[i]];var b:Vector3=garment.points[garment.indices[i+1]];var c:Vector3=garment.points[garment.indices[i+2]]
  if (b-a).cross(c-a).length_squared()<1e-18:degenerate+=1
  maximum_edge=maxf(maximum_edge,maxf(a.distance_to(b),maxf(b.distance_to(c),c.distance_to(a))))
 var maximum_limit=float(option('--max-outward','.18'));var p95_limit=float(option('--max-outward-p95','.11'))
 var result={'profile':profile,'frame':frame,'upper_cloth_samples':gaps.size(),'actual_body_gap_max_m':maximum,'actual_body_gap_p95_m':p95,'max_limit_m':maximum_limit,'p95_limit_m':p95_limit,'maximum_gap_witness':witness,'wrapped_seam_gap_m':seam_gap,'seam_pair':seam_witness,'degenerate_triangles':degenerate,'maximum_triangle_edge_m':maximum_edge,'triangle_count':garment.indices.size()/3}
 if maximum>maximum_limit or p95>p95_limit:fail(profile+' frame '+str(frame)+' exceeds the actual-body contour allowance')
 if seam_gap>.00001:fail(profile+' frame '+str(frame)+' has a disconnected wrapped seam')
 geometry_rows.append(result);print('CANDIDATE_CONTOUR ',result)
 return result
func selected_frames(profile:Dictionary)->Array:
 var chosen:Array=[];var count=int(profile.frames)
 if not option('--frame').is_empty():
  for value in option('--frame').split(','):
   if int(value)<0 or int(value)>=count:fail('Requested source frame outside '+String(profile.id));return []
   if int(value) not in chosen:chosen.append(int(value))
 elif not option('--phase').is_empty():
  for value in option('--phase').split(','):
   if float(value)<0 or float(value)>1:fail('Requested source phase outside [0,1]');return []
   var frame=roundi(float(value)*(count-1))
   if frame not in chosen:chosen.append(frame)
 elif '--dense' in args:chosen=range(count)
 else:
  for phase in [0.0,.25,.5,.625,.875,1.0]:
   var frame=roundi(phase*(count-1))
   if frame not in chosen:chosen.append(frame)
 chosen.sort();return chosen
func candidate(profile:String)->Dictionary:
 var filename=profile+'.positions.f32'
 if candidate_manifest.get('profiles') is Dictionary:
  var entry:Dictionary=candidate_manifest.profiles.get(profile,{})
  filename=String(entry.get('file',filename))
 var path=directory+'/'+filename
 if not FileAccess.file_exists(path):path=directory+'/'+profile+'.partial.positions.f32'
 if not FileAccess.file_exists(path):fail('Missing candidate '+path);return {}
 var bytes=FileAccess.get_file_as_bytes(path);var stride=int(metadata.vertex_count)*12
 if bytes.size()%stride!=0 or bytes.is_empty():fail('Incomplete candidate frame bytes '+path);return {}
 var frames=bytes.size()/stride
 return {'frames':frames,'path':path,'texture':ImageTexture.create_from_image(Image.create_from_data(int(metadata.vertex_count),frames,false,Image.FORMAT_RGBF,bytes))}
func set_candidate(cache:Dictionary,frame:int)->bool:
 if cache.is_empty():return false
 var count=int(cache.frames)
 if count!=1 and frame>=count:fail('Candidate has no frame '+str(frame));return false
 person.cotton.set_shader_parameter('supported_cache',cache.texture)
 person.cotton.set_shader_parameter('supported_frames',count)
 person.cotton.set_shader_parameter('supported_phase',0.0 if count==1 else frame/float(count-1))
 person.cotton.set_shader_parameter('supported_active',true)
 person.cotton.set_shader_parameter('supported_waist_delta',Transform3D.IDENTITY)
 return true
func replay(profile:Dictionary,frame:int,poses:PackedFloat32Array,roots:PackedFloat32Array)->Dictionary:
 person.global_transform=matrix(roots,frame*12)
 for bone in range(int(metadata.bone_count)):person.rig.set_bone_pose(bone,matrix(poses,(frame*int(metadata.bone_count)+bone)*12))
 person.rig.force_update_all_bone_transforms()
 var actual=Surface.skin_geometry(person,[])
 var expected=read_frame(source_dir+'/'+String(profile.skin),frame,int(metadata.skin_vertex_count))
 var maximum=0.0
 for i in range(actual.points.size()):maximum=maxf(maximum,Vector3(actual.points[i]).distance_to(expected[i]))
 max_replay_error=maxf(max_replay_error,maximum)
 if maximum>.0001:fail('Current actual rig differs from frozen skin by '+str(maximum)+' m')
 if not FileAccess.file_exists(output+'/body-labels.json'):
  var file=FileAccess.open(output+'/body-labels.json',FileAccess.WRITE);file.store_string(JSON.stringify(actual.labels));file.close()
 return actual
func view_at(name:String,side:float)->void:
 var target:Vector3=person.world_point('pelvis')
 target=target.lerp((person.world_point('calf_l')+person.world_point('calf_r'))*.5,.35)
 camera.fov=65 if name.begins_with('cabin') else 48
 if name=='front-fixed':camera.position=Vector3(side*2.6,1.30,-1.45);target=Vector3(side*.60,.96,.15)
 elif name=='cabin-fixed':camera.position=Vector3(side*.06,1.66,-.05);target=Vector3(side*.45,1.01,.14)
 elif name=='cabin':camera.position=Vector3(side*.06,1.66,-.05)
 elif name=='side':camera.position=target+Vector3(side*2.8,.25,.20)
 elif name=='front':camera.position=target+Vector3(side*1.95,.35,-2.5)
 elif name=='rear':camera.position=target+Vector3(side*1.95,.25,2.5)
 elif name=='low-side':camera.position=target+Vector3(side*2.4,-.42,.55)
 camera.look_at(target)
func capture(profile:String,frame:int,view:String,garment:Dictionary)->Dictionary:
 var label=profile+'-%03d-'%frame+view
 for marker in markers.values():marker.show()
 await process_frame
 # Explicitly draw the isolated test viewport. A background native review
 # window may otherwise skip a draw and never emit frame_post_draw.
 RenderingServer.force_draw()
 var pixels=root.get_texture().get_image();var counts=classify(pixels)
 var samples:Array=counts.sample_pixels;counts.erase('sample_pixels')
 var row={'profile':profile,'frame':frame,'view':view,'pixels':counts}
 if int(counts.upper)>0:
  row['locations']=exposure_locations(samples,garment)
  fail(label+' exposes '+str(counts.upper)+' upper-skin pixels')
 if '--save-all' in args or int(counts.upper)>0:pixels.save_png(output+'/'+label+'-sentinel.png')
 for marker in markers.values():marker.hide()
 if '--save-all' in args or int(counts.upper)>0:
  await process_frame;RenderingServer.force_draw()
  root.get_texture().get_image().save_png(output+'/'+label+'.png')
 if view in ['side','low-side']:
  # A control draw removes only cloth, retaining the complete body, shirt,
  # vehicle and depth tests. Require normal calf visibility in an exterior
  # view, so a longer blanket cannot conceal upper-thigh failures.
  person.cloth.hide();markers.lower_leg.show()
  await process_frame;RenderingServer.force_draw()
  var control=classify(root.get_texture().get_image())
  person.cloth.show();markers.lower_leg.hide()
  row['unobstructed_lower_leg_pixels']=int(control.lower_leg)
  row['lower_leg_visible_fraction']=float(counts.lower_leg)/maxi(1,int(control.lower_leg))
 rows.append(row);print('CANDIDATE_COVERAGE ',row)
 return row
func run()->void:
 args=OS.get_cmdline_user_args();source_dir=option('--input',SOURCE);output=option('--output',output)
 if not args.is_empty() and not String(args[0]).begins_with('--'):directory=args[0]
 var baseline='--baseline-only' in args
 var live_midpoints='--live-midpoints' in args
 var subframe=float(option('--offset','0.5'))
 if live_midpoints and (subframe<0 or subframe>=1):fail('Use a subframe offset in [0,1).');quit(1);return
 if not baseline and directory.is_empty():fail('Candidate directory or --baseline-only required.');quit(1);return
 if DisplayServer.get_name()=='headless':fail('Native renderer required for depth-tested coverage.');quit(1);return
 metadata=JSON.parse_string(FileAccess.get_file_as_string(source_dir+'/manifest.json'))
 binding_depths=FileAccess.get_file_as_bytes(source_dir+'/'+String(metadata.binding_depths)).to_float32_array()
 for path in metadata.geometry_sources:
  if FileAccess.get_sha256(path)!=String(metadata.geometry_sources[path]):fail('Frozen geometry source changed: '+path)
 if not failures.is_empty():quit(1);return
 if FileAccess.file_exists(directory+'/manifest.json'):candidate_manifest=JSON.parse_string(FileAccess.get_file_as_string(directory+'/manifest.json'))
 for path in candidate_manifest.get('geometry_sources',{}):
  if String(candidate_manifest.geometry_sources[path])!=String(metadata.geometry_sources.get(path,'')):fail('Candidate was baked for different frozen geometry: '+path)
 if not failures.is_empty():quit(1);return
 DirAccess.make_dir_recursive_absolute(output)
 root.size=Vector2i(960,800);root.content_scale_size=root.size
 world=Node3D.new();root.add_child(world)
 var environment=WorldEnvironment.new();var settings=Environment.new();settings.background_mode=Environment.BG_COLOR;settings.background_color=Color('#dce1d6');settings.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR;settings.ambient_light_color=Color.WHITE;settings.ambient_light_energy=.7;environment.environment=settings;world.add_child(environment)
 var sun=DirectionalLight3D.new();sun.rotation_degrees=Vector3(-45,-35,0);world.add_child(sun)
 jeep=Fixtures.new();world.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):jeep.nodes[String(node.name)]=node;jeep.rests[String(node.name)]=node.transform
 jeep.nodes.door_right.rotation.y+=1.25;jeep.nodes.door_left.rotation.y-=1.25
 person=load('res://adventure/person_visual.gd').new();world.add_child(person);await process_frame
 if person.cloth.mesh.surface_get_arrays(0)[Mesh.ARRAY_INDEX]!=FileAccess.get_file_as_bytes(source_dir+'/'+String(metadata.cloth_indices)).to_int32_array():
  fail('Actual garment triangle topology differs from the frozen export.');quit(1);return
 var zeros=PackedFloat32Array();zeros.resize(int(metadata.vertex_count))
 if not live_midpoints:person.cotton.set_shader_parameter('supported_waist_weights',ImageTexture.create_from_image(Image.create_from_data(int(metadata.vertex_count),1,false,Image.FORMAT_RF,zeros.to_byte_array())))
 for label in COLORS:
  var marker=MeshInstance3D.new();world.add_child(marker);marker.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
  var shader=Shader.new();shader.code='shader_type spatial;render_mode unshaded,cull_disabled,fog_disabled;uniform vec4 color:source_color;void fragment(){ALBEDO=color.rgb;}'
  var material=ShaderMaterial.new();material.shader=shader;material.set_shader_parameter('color',COLORS[label]);marker.material_override=material;marker.hide();markers[label]=marker
 camera=Camera3D.new();world.add_child(camera);camera.current=true;camera.cull_mask=5
 var selected=option('--profile','enter_driver,exit_driver,enter_passenger,exit_passenger').split(',')
 for profile in metadata.profiles:
  var id=String(profile.id)
  if id not in selected:continue
  var cache={} if baseline else candidate(id)
  if not baseline and cache.is_empty():continue
  var seat='passenger' if 'passenger' in id else 'driver';var exiting=id.begins_with('exit_');var side=-1.0 if seat=='passenger' else 1.0
  var poses=FileAccess.get_file_as_bytes(source_dir+'/'+String(profile.pose)).to_float32_array()
  var roots=FileAccess.get_file_as_bytes(source_dir+'/'+String(profile.roots)).to_float32_array()
  var frames=selected_frames(profile);var maximum_lower=0
  person.reparent(jeep.nodes.body,false);person.transform=Layout.root_transform(seat) if exiting or id==seat else Transform3D.IDENTITY
  person.request_motion('Chair' if exiting or id==seat else 'Standing',.01)
  for warmup in range(60):person.tick(1.0/60)
  if exiting:
   if seat=='driver':person.pose_driver(jeep,{'jeep':{'steered':0.,'accel':0.},'controls':{'key':'off','brake':0.}})
   else:person.pose_rider(jeep,seat)
  for frame in range(int(profile.frames)):
   var offset=subframe if live_midpoints and frame<int(profile.frames)-1 else 0.
   var phase=(frame+offset)/float(maxi(1,int(profile.frames)-1))
   if id in ['driver','passenger']:
    for settle in range(30):
     person.tick(1.0/60)
     if seat=='driver':person.pose_driver(jeep,{'jeep':{'steered':0.,'accel':0.},'controls':{'key':'off','brake':phase}})
     else:person.pose_rider(jeep,seat)
   else:
    var pose=Boarding.sample(seat,1-phase if exiting else phase);pose.exiting=exiting
    person.transform=Transform3D(Basis(Vector3.UP,float(pose.yaw)),Vector3(pose.hip)-Vector3(0,.975,0))
    person.request_motion('Chair' if float(pose.sit)>.15 else 'Standing',.65);person.tick(2.65/maxi(1,int(profile.frames)-1));person.pose_boarding(jeep,pose)
   if frame not in frames:continue
   var skin:Dictionary
   if live_midpoints:
    skin=Surface.skin_geometry(person,[])
    if person.supported_cloth.active_profile!=id:
     fail('Live controller did not select '+id);continue
   else:skin=replay(profile,frame,poses,roots)
   if baseline:person.cotton.set_shader_parameter('supported_active',false)
   elif not live_midpoints and not set_candidate(cache,frame):continue
   var garment=Surface.cloth_geometry(person)
   if not garment.valid:fail(String(garment.error));continue
   contour(id,frame,skin,garment)
   marker_meshes(skin)
   var lower_fraction=0.0;var lower_control=0
   for view in option('--views',','.join(VIEWS)).split(','):
    view_at(view,side)
    var row=await capture(id,frame,view,garment)
    maximum_lower=maxi(maximum_lower,int(row.pixels.lower_leg))
    if int(row.get('unobstructed_lower_leg_pixels',0))>=24:
     lower_control=maxi(lower_control,int(row.unobstructed_lower_leg_pixels))
     lower_fraction=maxf(lower_fraction,float(row.lower_leg_visible_fraction))
   if lower_control>=24 and lower_fraction<.65:fail(id+' frame '+str(frame)+' hides normal lower legs')
  if maximum_lower<12:fail(id+' normal lower legs are not visible in the reviewed views')
 if rows.is_empty():fail('No selected profile/frame was audited.')
 var result={'baseline':baseline,'live_midpoints':live_midpoints,'subframe_offset':subframe if live_midpoints else 0.,'candidate_directory':directory,'source_directory':source_dir,'max_actual_body_replay_error_m':max_replay_error,'coverage':rows,'geometry':geometry_rows,'failures':failures}
 var file=FileAccess.open(output+'/results.json',FileAccess.WRITE);file.store_string(JSON.stringify(json_value(result),'  '));file.close()
 print('CANDIDATE_AUDIT_RESULT ',{'samples':rows.size(),'maximum_body_replay_error_m':max_replay_error,'failures':failures,'output':output+'/results.json'})
 quit(0 if failures.is_empty() else 1)
