extends SceneTree
const Person=preload('res://adventure/person_visual.gd')
const Boarding=preload('res://adventure/boarding_motion.gd')
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
const CELL=.04
class Fixtures extends Node3D:
 var nodes:Dictionary={}
 var rests:Dictionary={}
var jeep
var person
var parts:Array=[]
var buckets:Dictionary={}
var failures:Array[String]=[]
func _initialize()->void:call_deferred('run')
func cells(a:Vector3,b:Vector3,c:Vector3)->Array[Vector3i]:
 var result:Array[Vector3i]=[]
 for x in range(floori(minf(a.x,minf(b.x,c.x))/CELL),floori(maxf(a.x,maxf(b.x,c.x))/CELL)+1):
  for y in range(floori(minf(a.y,minf(b.y,c.y))/CELL),floori(maxf(a.y,maxf(b.y,c.y))/CELL)+1):
   for z in range(floori(minf(a.z,minf(b.z,c.z))/CELL),floori(maxf(a.z,maxf(b.z,c.z))/CELL)+1):result.append(Vector3i(x,y,z))
 return result
func add_part(mesh:MeshInstance3D)->void:
 var points:PackedVector3Array=mesh.mesh.get_faces()
 for index in range(0,points.size(),3):
  var a=mesh.to_global(points[index]);var b=mesh.to_global(points[index+1]);var c=mesh.to_global(points[index+2]);var id=parts.size()
  parts.append({'a':a,'b':b,'c':c,'name':String(mesh.name)})
  for cell in cells(a,b,c):
   if not buckets.has(cell):buckets[cell]=[]
   buckets[cell].append(id)
func intersection(a:Vector3,b:Vector3,c:Vector3,p:Vector3,q:Vector3,r:Vector3)->Variant:
 for edge in [[a,b],[b,c],[c,a]]:
  var point=Geometry3D.segment_intersects_triangle(edge[0],edge[1],p,q,r)
  if point!=null:return point
 for edge in [[p,q],[q,r],[r,p]]:
  var point=Geometry3D.segment_intersects_triangle(edge[0],edge[1],a,b,c)
  if point!=null:return point
 return null
func collision(geometry:Dictionary)->Dictionary:
 var points:PackedVector3Array=geometry.points;var indices:PackedInt32Array=geometry.indices
 for index in range(0,indices.size(),3):
  var a=points[indices[index]];var b=points[indices[index+1]];var c=points[indices[index+2]];var candidates:Dictionary={}
  for cell in cells(a,b,c):
   for id in buckets.get(cell,[]):candidates[id]=true
  for id in candidates:
   var part:Dictionary=parts[id];var point=intersection(a,b,c,part.a,part.b,part.c)
   if point!=null:return {'skin_triangle':[indices[index],indices[index+1],indices[index+2]],'labels':[geometry.labels[indices[index]],geometry.labels[indices[index+1]],geometry.labels[indices[index+2]]],'part':part.name,'intersection':point}
 return {}
func steering(geometry:Dictionary,wheel:Transform3D)->Dictionary:
 var minimum=INF;var at=Vector3.ZERO;var kind='';var labels:Array=[];var points:PackedVector3Array=geometry.points;var indices:PackedInt32Array=geometry.indices
 var inverse=wheel.affine_inverse()
 for index in range(0,indices.size(),3):
  var a=points[indices[index]];var b=points[indices[index+1]];var c=points[indices[index+2]]
  if minf(a.x,minf(b.x,c.x))>.62 or maxf(a.x,maxf(b.x,c.x))<.10 or minf(a.z,minf(b.z,c.z))>.20 or maxf(a.z,maxf(b.z,c.z))<-.44 or maxf(a.y,maxf(b.y,c.y))<.88:continue
  for i in range(5):
   for j in range(5-i):
    var point=a*(i/4.0)+b*(j/4.0)+c*(1-(i+j)/4.0);var local=inverse*point
    var disk=Vector2(maxf(0,Vector2(local.x,local.z).length()-.204),local.y).length()-.012
    var column=Surface._column_distance(point)
    if disk<minimum:minimum=disk;at=point;kind='rim/spoke disk';labels=[geometry.labels[indices[index]],geometry.labels[indices[index+1]],geometry.labels[indices[index+2]]]
    if column<minimum:minimum=column;at=point;kind='column';labels=[geometry.labels[indices[index]],geometry.labels[indices[index+1]],geometry.labels[indices[index+2]]]
 return {'minimum':minimum,'point':at,'part':kind,'labels':labels}
func run()->void:
 jeep=Fixtures.new();root.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):
  var title=String(node.name);jeep.nodes[title]=node;jeep.rests[title]=node.transform
  if node is MeshInstance3D and(title.begins_with('shaped_rear_quarter_')or title.begins_with('entry_sill_')or title=='fitted_cowl'):add_part(node)
 person=Person.new();root.add_child(person)
 if parts.is_empty():print('FAIL actual body opening panels must be present');person.free();quit(1);return
 var wheel:Transform3D=jeep.nodes.body.global_transform*jeep.rests.steering_wheel
 for id in ['driver','passenger']:
  var hit:Dictionary={};var checked=0;var wheel_min=INF;var wheel_at:Dictionary={}
  for frame in range(181):
   var phase=frame/180.0;var pose=Boarding.sample(id,phase)
   person.global_transform=jeep.nodes.body.global_transform*Transform3D(Basis(Vector3.UP,float(pose.yaw)),Vector3(pose.hip)-Vector3(0,.975,0))
   person.request_motion('Chair'if float(pose.sit)>.15 else 'Standing',.65);person.tick(1.0/60);person.pose_boarding(jeep,pose)
   var geometry=Surface.skin_geometry(person,['pelvis','thigh_','calf_','foot_','ball_'])
   hit=collision(geometry);checked+=1
   if not hit.is_empty():hit.phase=phase;break
   if id=='driver':
    var margin=steering(geometry,wheel)
    if float(margin.minimum)<wheel_min:wheel_min=margin.minimum;wheel_at=margin;wheel_at.phase=phase
  var label=id+' actual lower-body and foot skin clears quarter panels, sills and cowl through all 181 phases'
  print(('PASS 'if hit.is_empty()else 'FAIL ')+label)
  print('BOARDING_BODY_CLEARANCE ',{'seat':id,'checked_phases':checked,'body_triangles':parts.size(),'collision':hit,'steering_margin':wheel_at})
  if not hit.is_empty():failures.append(label+' '+str(hit))
  if id=='driver'and hit.is_empty():
   print(('PASS 'if wheel_min>=.005 else 'FAIL ')+'driver actual leg surfaces clear rim, spoke disk and column by 5 mm')
   if wheel_min<.005:failures.append('driver steering clearance '+str(wheel_at))
 person.free()
 print('BOARDING_BODY_CLEARANCE_FAILURES ',failures)
 quit(0 if failures.is_empty()else 1)
