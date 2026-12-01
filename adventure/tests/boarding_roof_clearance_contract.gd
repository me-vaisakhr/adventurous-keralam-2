extends SceneTree
const Person=preload('res://adventure/person_visual.gd')
const Boarding=preload('res://adventure/boarding_motion.gd')
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
const CELL=.045
class Fixtures extends Node3D:
 var nodes:Dictionary={}
var jeep
var person
var roofs:Array=[]
var buckets:Dictionary={}
var head_triangles:Array[Vector3i]=[]
var roof_low=INF
var roof_high=-INF
var failures:Array[String]=[]
func _initialize()->void:call_deferred('run')
func cells(a:Vector3,b:Vector3,c:Vector3)->Array[Vector2i]:
 var result:Array[Vector2i]=[]
 for x in range(floori(minf(a.x,minf(b.x,c.x))/CELL),floori(maxf(a.x,maxf(b.x,c.x))/CELL)+1):
  for z in range(floori(minf(a.z,minf(b.z,c.z))/CELL),floori(maxf(a.z,maxf(b.z,c.z))/CELL)+1):result.append(Vector2i(x,z))
 return result
func add_roof(mesh:MeshInstance3D)->void:
 var points:PackedVector3Array=mesh.mesh.get_faces()
 for index in range(0,points.size(),3):
  var a=mesh.to_global(points[index]);var b=mesh.to_global(points[index+1]);var c=mesh.to_global(points[index+2])
  var low=minf(a.y,minf(b.y,c.y));var high=maxf(a.y,maxf(b.y,c.y));var id=roofs.size()
  roofs.append({'a':a,'b':b,'c':c,'low':low,'high':high,'name':String(mesh.name)})
  roof_low=minf(roof_low,low);roof_high=maxf(roof_high,high)
  for cell in cells(a,b,c):
   if not buckets.has(cell):buckets[cell]=[]
   buckets[cell].append(id)
func intersection(a:Vector3,b:Vector3,c:Vector3,p:Vector3,q:Vector3,r:Vector3)->Variant:
 # Test edges of both triangles: vertex-only distances miss a roof piercing
 # the middle of a skin triangle, or a narrow binding crossing its edges.
 for edge in [[a,b],[b,c],[c,a]]:
  var point=Geometry3D.segment_intersects_triangle(edge[0],edge[1],p,q,r)
  if point!=null:return point
 for edge in [[p,q],[q,r],[r,p]]:
  var point=Geometry3D.segment_intersects_triangle(edge[0],edge[1],a,b,c)
  if point!=null:return point
 return null
func collision(points:PackedVector3Array)->Dictionary:
 for ids in head_triangles:
  var a=points[ids.x];var b=points[ids.y];var c=points[ids.z]
  var low=minf(a.y,minf(b.y,c.y));var high=maxf(a.y,maxf(b.y,c.y))
  if low>roof_high or high<roof_low:continue
  var candidates:Dictionary={}
  for cell in cells(a,b,c):
   for id in buckets.get(cell,[]):candidates[id]=true
  for id in candidates:
   var roof:Dictionary=roofs[id]
   if low>float(roof.high)or high<float(roof.low):continue
   var point=intersection(a,b,c,roof.a,roof.b,roof.c)
   if point!=null:return {'skin_triangle':ids,'roof':roof.name,'intersection':point}
 return {}
func head_or_neck(label:String)->bool:return label.begins_with('head')or label.begins_with('neck_')
func run()->void:
 jeep=Fixtures.new();root.add_child(jeep);jeep.add_child(load('res://assets/monsoon-jeep.glb').instantiate())
 for node in jeep.find_children('*','Node3D',true,false):
  jeep.nodes[String(node.name)]=node
  if node is MeshInstance3D and String(node.name)in ['canvas_roof','roof_front_header__Canvas_binding']:add_roof(node)
 person=Person.new();root.add_child(person)
 var initial=Surface.skin_geometry(person,[])
 for index in range(0,initial.indices.size(),3):
  var a=int(initial.indices[index]);var b=int(initial.indices[index+1]);var c=int(initial.indices[index+2])
  if head_or_neck(initial.labels[a])or head_or_neck(initial.labels[b])or head_or_neck(initial.labels[c]):head_triangles.append(Vector3i(a,b,c))
 if roofs.is_empty()or head_triangles.is_empty():
  print('FAIL actual roof/header and skinned head/neck triangles must be present');person.free();quit(1);return
 for id in ['driver','passenger']:
  var hit:Dictionary={};var checked=0
  for frame in range(181):
   var phase=frame/180.0;var pose=Boarding.sample(id,phase)
   person.global_transform=jeep.nodes.body.global_transform*Transform3D(Basis(Vector3.UP,float(pose.yaw)),Vector3(pose.hip)-Vector3(0,.975,0))
   person.request_motion('Chair'if float(pose.sit)>.15 else 'Standing',.65);person.tick(1.0/60);person.pose_boarding(jeep,pose)
   hit=collision(Surface.skin_geometry(person,[]).points);checked+=1
   if not hit.is_empty():hit.phase=phase;break
  var label=id+' actual head/neck skin clears the roof and header through all 181 boarding phases'
  print(('PASS 'if hit.is_empty()else 'FAIL ')+label)
  print('BOARDING_ROOF_CLEARANCE ',{'seat':id,'checked_phases':checked,'head_triangles':head_triangles.size(),'roof_triangles':roofs.size(),'collision':hit})
  if not hit.is_empty():failures.append(label+' '+str(hit))
 person.free()
 print('BOARDING_ROOF_CLEARANCE_FAILURES ',failures)
 quit(0 if failures.is_empty()else 1)
