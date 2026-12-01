extends RefCounted
const Chunks=preload("res://scripts/terrain_chunks.gd")
const Water=preload("res://scripts/water_depth.gd")
static var data:Dictionary={}
static var pilot_config:Dictionary={}
static func travel_bounds()->Array:
 var bounds:Array=config().bounds.duplicate()
 if Chunks.enabled:bounds[3]=Chunks.north_limit(bounds[3])
 return bounds
static func config() -> Dictionary:
 if data.is_empty():data=JSON.parse_string(FileAccess.get_file_as_string('res://assets/test-world.json'))
 if not Chunks.enabled:return data
 if pilot_config.is_empty():
  pilot_config=data.duplicate(true)
  var route:Array=Chunks.all()[0].road
  pilot_config.roads.append({"name":"Estate approach","surface":"laterite","width":5.6,"points":route.slice(0,2)})
 return pilot_config
static var house_clearances:Array[Rect2]=[]
static func planting_space(x:float,z:float,radius:float)->bool:
 if house_clearances.is_empty():house_clearances=preload("res://scripts/house_layout.gd").planting_clearances(config().houses)
 var p:=Vector2(x,z)
 for rect in house_clearances:
  if rect.grow(radius).has_point(p):return false
 return true
static func road_distance(x:float,z:float,road:Dictionary) -> float:
 var p:=Vector2(x,z)
 var result:=INF
 for i in range(1,road.points.size()):
  var a:=Vector2(road.points[i-1][0],road.points[i-1][1])
  var b:=Vector2(road.points[i][0],road.points[i][1])
  var t:=clampf((p-a).dot(b-a)/maxf(.0001,(b-a).length_squared()),0,1)
  result=minf(result,p.distance_to(a+(b-a)*t))
 return result
static func road_clearance(x:float,z:float) -> float:
 var result:=INF
 for road in config().roads:result=minf(result,road_distance(x,z,road)-float(road.width)/2)
 return result
static func height_at(x:float,z:float) -> float:
 if Chunks.enabled and z>=float(config().bounds[3]):
  var y:=Chunks.height_at(x,z)
  if is_finite(y):return y
 var h:=0.0
 for bump in config().hills:
  var r:=Vector2(x,z).distance_to(Vector2(bump[0],bump[1]))/float(bump[2])
  if r<1:h+=float(bump[3])*pow(1-r*r,2)
 for bump in config().bumps:
  var r:=Vector2(x,z).distance_to(Vector2(bump[0],bump[1]))/float(bump[2])
  if r<1:h+=float(bump[3])*(1-r*r)
 var rough:Array=config().rough
 var r:=Vector2(x,z).distance_to(Vector2(rough[0],rough[1]))/float(rough[2])
 if r<1:h+=float(rough[3])*pow(1-r*r,2)*sin(x*1.2)*sin(z*.9)
 return h+valley_grade(z)-preload("res://scripts/water_depth.gd").at(x,z)
static func valley_grade(z:float)->float:
 return clampf((z-118.)*.055,0.,6.)+clampf((z-221.)*.25,0.,3.)
static func build(scene:Node3D) -> void:
 var d:=config()
 scene.box(Vector3(1600,.08,1600),Vector3(80,-2.1 if preload("res://scripts/water_depth.gd").active else -.15,30),scene.road_material)
 build_ground_surfaces(scene)
 # A visible perimeter precedes the non-damaging test-area limit.
 var xmin:=float(d.bounds[0])+2
 var xmax:=float(d.bounds[1])-2
 var zmin:=float(d.bounds[2])+2
 var zmax:=float(travel_bounds()[3])-2
 var post_material:Material=scene.material(Color('#716249'))
 var wire:Material=scene.material(Color('#4b5349'),.75,.35)
 var posts:Array[Transform3D]=[]
 if not Chunks.enabled:
  for x in range(int(xmin),int(xmax)+1,6):
   for z in [zmin,zmax]:posts.append(Transform3D(Basis.IDENTITY,Vector3(x,.55,z)))
  for z in range(int(zmin),int(zmax)+1,6):
   for x in [xmin,xmax]:posts.append(Transform3D(Basis.IDENTITY,Vector3(x,.55,z)))
  var post:=BoxMesh.new();post.size=Vector3(.10,1.1,.10)
  scene.instances(post,post_material,posts)
  for height in [.38,.82]:
   for z in [zmin,zmax]:scene.cylinder(Vector3(xmin,height,z),Vector3(xmax,height,z),.008,wire)
   for x in [xmin,xmax]:scene.cylinder(Vector3(x,height,zmin),Vector3(x,height,zmax),.008,wire)
 else:
  var wires:Array[Transform3D]=[]
  for endpoints in [[Vector2(xmin,zmin),Vector2(xmax,zmin)],[Vector2(xmin,zmax),Vector2(xmax,zmax)],[Vector2(xmin,zmin),Vector2(xmin,zmax)],[Vector2(xmax,zmin),Vector2(xmax,zmax)]]:
   var start:Vector2=endpoints[0]
   var end:Vector2=endpoints[1]
   var spans:=ceili(start.distance_to(end)/6.)
   var last:=Vector3.ZERO
   for i in range(spans+1):
    var p:=start.lerp(end,float(i)/spans)
    var ground:=Vector3(p.x,height_at(p.x,p.y),p.y)
    posts.append(Transform3D(Basis.IDENTITY,ground+Vector3.UP*.55))
    if i>0:
     var axis:=ground-last
     var along:=Basis(Quaternion(Vector3.UP,axis.normalized()))*Basis.from_scale(Vector3(1,axis.length(),1))
     for height in [.38,.82]:wires.append(Transform3D(along,(last+ground)*.5+Vector3.UP*height))
    last=ground
  var post:=BoxMesh.new();post.size=Vector3(.10,1.1,.10)
  scene.instances(post,post_material,posts)
  var strand:=CylinderMesh.new()
  strand.height=1.;strand.top_radius=.008;strand.bottom_radius=.008;strand.radial_segments=4
  scene.instances(strand,wire,wires)
 # Low farm gateway makes overhead clearance visible and testable.
 var gate_y:=height_at(85,43)
 var gate_wood:Material=scene.material(Color('#66503a'))
 for z in [40.5,45.5]:scene.box(Vector3(.16,1.94,.16),Vector3(85,gate_y+.97,z),gate_wood,"farm/low-gate")
 scene.box(Vector3(.22,.20,5.2),Vector3(85,gate_y+1.75,43),gate_wood,"farm/low-gate")
 place_sign(scene,Vector2(79,47),'ഉയരം കുറവ്\n1.65 മീ.')
 # Coconut-lined lanes and small tiled houses sit away from driving routes.
 for p in d.palms:scene.make_palm(Vector3(p[0],height_at(p[0],p[1]),p[1]),scene.rng.randf_range(7,11))
 var layout=preload("res://scripts/house_layout.gd")
 var sites:Array=layout.ordered_sites(d.houses)
 for i in sites.size():
  if i==layout.WORKSHOP_SLOT:continue
  var p:Array=sites[i]
  scene.make_home(i,Vector3(p[0],height_at(p[0],p[1]),p[1]))
 for entry in [[Vector2(25,4),'നാട്ടുവഴി →'],[Vector2(39,8),'ചെങ്കൽപ്പാത →'],[Vector2(74.5,35),'മൺവഴി\nതാഴ്ന്ന ഗിയർ'],[Vector2(153,91),'← വർക്ക്‌ഷോപ്പ്']]:place_sign(scene,entry[0],entry[1])
static func road_triangle(surface:SurfaceTool,a:Vector2,b:Vector2,c:Vector2,lateral:Vector3,lift:float)->void:
 var area:=(b-a).cross(c-a)
 if absf(area)<.00001:return
 var ribbon:=PackedVector2Array([a,b,c])
 var low:=a.min(b).min(c).floor()
 var high:=a.max(b).max(c).ceil()
 for x in range(int(low.x),int(high.x)):
  for z in range(int(low.y),int(high.y)):
   var origin:=Vector2(x,z)
   var right:=origin+Vector2.RIGHT
   var far:=origin+Vector2.DOWN
   for corners in [[origin,right,far],[right,right+Vector2.DOWN,far]]:
    var p:Vector2=corners[0]
    var q:Vector2=corners[1]
    var r:Vector2=corners[2]
    var clipped:=Geometry2D.intersect_polygons(ribbon,PackedVector2Array(corners))
    for polygon in clipped:
     var yp:=height_at(p.x,p.y)
     var yq:=height_at(q.x,q.y)
     var yr:=height_at(r.x,r.y)
     for k in range(1,polygon.size()-1):
      var points:PackedVector2Array=PackedVector2Array([polygon[0],polygon[k],polygon[k+1]])
      if (points[1]-points[0]).cross(points[2]-points[0])<0:points.reverse()
      for point in points:
       var wb:=(point-a).cross(c-a)/area
       var wc:=(b-a).cross(point-a)/area
       var y:=yp+(yq-yp)*(point-p).cross(r-p)+(yr-yp)*(q-p).cross(point-p)
       surface.set_uv(Vector2(lateral.dot(Vector3(1.-wb-wc,wb,wc)),0))
       surface.add_vertex(Vector3(point.x,y+lift,point.y))

static func place_sign(scene:Node3D,p:Vector2,text:String) -> void:
 var y:=height_at(p.x,p.y)
 var wood:Material=scene.material(Color('#65513c'))
 scene.box(Vector3(.09,1.7,.09),Vector3(p.x,y+.85,p.y),wood,"road/sign")
 scene.box(Vector3(2.1,.65,.06),Vector3(p.x,y+1.6,p.y),scene.material(Color('#e1dac0')),"road/sign")
 var label:=Label3D.new()
 label.font=preload("res://scripts/malayalam_sign.tres")
 label.text=text;label.font_size=34;label.pixel_size=.0023;label.modulate=Color('#243d32');label.position=Vector3(p.x,y+1.6,p.y+.038)
 scene.add_child(label)

static func build_ground_surfaces(scene:Node3D)->void:
 var d:=config()
 var st:=SurfaceTool.new()
 st.begin(Mesh.PRIMITIVE_TRIANGLES)
 # One-metre height grid uses the same function as all four wheel contacts.
 for x in range(int(d.bounds[0]),int(d.bounds[1])):
  for z in range(int(d.bounds[2]),int(d.bounds[3])):
   for p in [Vector2(x,z),Vector2(x+1,z),Vector2(x,z+1),Vector2(x+1,z),Vector2(x+1,z+1),Vector2(x,z+1)]:st.add_vertex(Vector3(p.x,height_at(p.x,p.y)-.015,p.y))
 st.generate_normals()
 scene.mesh_node(st.commit(),scene.road_material).name="VillageGround"
 if Chunks.enabled:
  for chunk in Chunks.all():
   var north:=SurfaceTool.new()
   north.begin(Mesh.PRIMITIVE_TRIANGLES)
   var nx:=int(chunk.cells[0])
   var nz:=int(chunk.cells[1])
   for iz in nz:
    for ix in nx:
     if Chunks.bank and Chunks.bank.owns(chunk.origin[0]+(ix+.5)*chunk.spacing,chunk.origin[1]+(iz+.5)*chunk.spacing):continue
     for offset in [Vector2i.ZERO,Vector2i.RIGHT,Vector2i.DOWN,Vector2i.RIGHT,Vector2i.ONE,Vector2i.DOWN]:
      var gx:int=ix+offset.x
      var gz:int=iz+offset.y
      north.add_vertex(Vector3(chunk.origin[0]+gx*chunk.spacing,chunk.heights[gz*(nx+1)+gx]-.015,chunk.origin[1]+gz*chunk.spacing))
   north.generate_normals()
   var node:MeshInstance3D=scene.mesh_node(north.commit(),scene.road_material)
   node.name="NorthernGround"
   node.set_meta("terrain_chunk_id",chunk.id)
 for road in d.roads:
  var surface:=SurfaceTool.new()
  surface.begin(Mesh.PRIMITIVE_TRIANGLES)
  var p:Array=road.points
  var pairs:Array=[]
  for i in range(p.size()):
   var at:=Vector2(p[i][0],p[i][1])
   var a:=Vector2(p[maxi(0,i-1)][0],p[maxi(0,i-1)][1])
   var b:=Vector2(p[mini(p.size()-1,i+1)][0],p[mini(p.size()-1,i+1)][1])
   var along:Vector2=(b-a).normalized()
   var across:=Vector2(-along.y,along.x)*float(road.width)*.5
   pairs.append([at-across,at+across])
   if i==0:continue
   var lift:=.034 if road.surface=="tar" else .022 if road.surface=="laterite" else .012
   var prev:Array=pairs[i-1]
   var next:Array=pairs[i]
   road_triangle(surface,prev[0],next[0],prev[1],Vector3(-1,-1,1),lift)
   road_triangle(surface,prev[1],next[0],next[1],Vector3(1,-1,1),lift)
  surface.generate_normals()
  var mat:=ShaderMaterial.new()
  mat.shader=preload("res://scripts/village_lane.gdshader")
  mat.set_shader_parameter("tar",road.surface=="tar")
  mat.set_shader_parameter('tint',Color('#343b39') if road.surface=='tar' else Color('#8d5034') if road.surface=='laterite' else Color('#59432c'))
  mat.set_shader_parameter('mud',road.surface=='mud')
  scene.route_materials.append(mat)
  scene.mesh_node(surface.commit(),mat).name=road.name
