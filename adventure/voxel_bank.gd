extends RefCounted
## Native Voxel Tools owns the bank only when requested in a module-capable engine.
const REGION="north-valley/drain-east"
const VERSION=1
const CELL=.25
const ORIGIN=Vector3(34,10,362)
const CORE=Vector3i(16,28,16)
const CUT_Z=[363.08,364.,364.92]
var survey:Callable
var channel:int
var path:String
var cuts:=0
var faces:=PackedVector3Array()
var cells:Dictionary={}
var transfer:Dictionary={}
var visual:MeshInstance3D
var collider:CollisionShape3D
var body:StaticBody3D
func owns(x:float,z:float)->bool:return x>=34. and x<=38. and z>=362. and z<=366.
func grid(x:float,z:float)->float:return survey.call(x,z)
func configure(base:Callable,save_file:String)->bool:
	if not ClassDB.class_exists("VoxelBuffer") or not ClassDB.class_exists("VoxelMesherTransvoxel"):return false
	survey=base
	path=save_file
	channel=ClassDB.class_get_integer_constant("VoxelBuffer","CHANNEL_SDF")
	if FileAccess.file_exists(path):
		var data:Variant=JSON.parse_string(FileAccess.get_file_as_string(path))
		if not data is Dictionary or data.get("schema")!=1 or data.get("region")!=REGION or data.get("generator")!=VERSION:return false
		var count:Variant=data.get("cuts")
		if not (count is float or count is int) or count!=int(count) or count<0 or count>CUT_Z.size():return false
		cuts=int(count)
	return rebuild(cuts)

func scalar_buffer(pad:int,end_pad:int):
	var vox=ClassDB.instantiate("VoxelBuffer")
	var size:=CORE+Vector3i.ONE*(pad+end_pad)
	vox.set_channel_depth(channel,ClassDB.class_get_integer_constant("VoxelBuffer","DEPTH_16_BIT"))
	vox.create(size.x,size.y,size.z)
	for z in size.z:
		for x in size.x:
			var h:=grid(ORIGIN.x+(x-pad)*CELL,ORIGIN.z+(z-pad)*CELL)
			for y in size.y:
				vox.set_voxel_f((ORIGIN.y+(y-pad)*CELL-h)/CELL,x,y,z,channel)
	return vox

func projected_y(faces:PackedVector3Array,x:float,z:float)->float:
	var result:=-INF
	for i:int in cells.get(Vector2i(floori((x-34.)*4),floori((z-362.)*4)),[]):
		var a:=faces[i]
		var b:=faces[i+1]
		var c:=faces[i+2]
		var q:=Vector2(x-a.x,z-a.z)
		var u:=Vector2(b.x-a.x,b.z-a.z)
		var v:=Vector2(c.x-a.x,c.z-a.z)
		var area:=u.cross(v)
		if absf(area)<.0000001:continue
		var j:=q.cross(v)/area
		var k:=u.cross(q)/area
		if j>=-.00002 and k>=-.00002 and j+k<=1.00002:result=maxf(result,a.y+j*(b.y-a.y)+k*(c.y-a.y))
	return result

func build(vox,mesher)->PackedVector3Array:
	var mats:Array[Material]=[StandardMaterial3D.new()]
	var mesh:Mesh=mesher.build_mesh(vox,mats)
	if not mesh:return PackedVector3Array()
	var faces:=mesh.get_faces()
	for i in faces.size():
		var point:=ORIGIN+faces[i]*CELL
		if is_equal_approx(point.x,34.) or is_equal_approx(point.x,38.) or is_equal_approx(point.z,362.) or is_equal_approx(point.z,366.):
			point.y=grid(point.x,point.z)
		faces[i]=point
	return faces

func rebuild(count:int)->bool:
	var mesher=ClassDB.instantiate("VoxelMesherTransvoxel")
	var pad:int=mesher.get_minimum_padding()
	var vox=scalar_buffer(pad,mesher.get_maximum_padding())
	var tool=vox.get_voxel_tool()
	tool.channel=channel
	tool.mode=ClassDB.class_get_integer_constant("VoxelTool","MODE_REMOVE")
	for i in count:
		var z:float=CUT_Z[i]
		var world:=Vector3(36,grid(36,z)+.80,z)
		tool.do_sphere((world-ORIGIN)/CELL+Vector3.ONE*pad,1.16/CELL)
	var triangles:=build(vox,mesher)
	if triangles.is_empty():return false
	var packed:=PackedInt32Array()
	for point in triangles:
		if not point.is_finite():return false
		var q:Vector3=(point-ORIGIN)*10000.
		packed.append(roundi(q.x));packed.append(roundi(q.y));packed.append(roundi(q.z))
	var record:Dictionary={"schema":1,"region":REGION,"generator":VERSION,"cuts":count,"triangles":Array(packed)}
	var tmp:=path+".tmp."+str(OS.get_process_id())
	var f:=FileAccess.open(tmp,FileAccess.WRITE)
	if not f:return false
	f.store_string(JSON.stringify(record))
	f.flush()
	var write_ok:=f.get_error()==OK
	f.close()
	if not write_ok or DirAccess.rename_absolute(tmp,path)!=OK:return false
	cuts=count
	faces=triangles
	transfer=record
	cells.clear()
	for i in range(0,faces.size(),3):
		var a:=faces[i];var b:=faces[i+1];var c:=faces[i+2]
		var lo:=a.min(b).min(c);var hi:=a.max(b).max(c)
		for x in range(floori((lo.x-34.)*4),floori((hi.x-34.)*4)+1):
			for z in range(floori((lo.z-362.)*4),floori((hi.z-362.)*4)+1):
				var key:=Vector2i(x,z)
				if not cells.has(key):cells[key]=[]
				cells[key].append(i)
	if is_instance_valid(body):refresh_geometry()
	return true

func height_at(x:float,z:float)->float:
	var h:=projected_y(faces,x,z)
	return h if is_finite(h) else NAN

func attach(parent:Node3D)->void:
	body=StaticBody3D.new()
	body.name="VoxelDrainBank"
	body.collision_layer=1;body.collision_mask=0
	parent.add_child(body)
	collider=CollisionShape3D.new()
	body.add_child(collider)
	visual=MeshInstance3D.new()
	body.add_child(visual)
	var earth:=ShaderMaterial.new()
	earth.shader=preload("res://assets/terrain/drain-bank.gdshader")
	earth.set_shader_parameter("survey",preload("res://assets/terrain/drain-bank-survey.png"))
	visual.material_override=earth
	refresh_geometry()

func refresh_geometry()->void:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for p in faces:
		st.set_uv(Vector2(p.x-ORIGIN.x,p.z-ORIGIN.z)/4.)
		st.set_color(Color(smoothstep(.025,.23,grid(p.x,p.z)-p.y),0,0))
		st.add_vertex(p)
	st.generate_normals()
	visual.mesh=st.commit()
	var shape:=ConcavePolygonShape3D.new()
	shape.set_faces(faces)
	shape.backface_collision=true
	collider.shape=shape

func action(at:Vector3)->Dictionary:
	if cuts>=CUT_Z.size() or Vector2(at.x-36.,at.z-364.).length()>3.6 or absf(at.y-grid(at.x,at.z))>2.:return {}
	return {"id":"estate-drain-dig","label":"Cut drainage bank · "+str(cuts+1)+"/3","enabled":true,"reason":"","distance":Vector2(at.x-36.,at.z-364.).length(),"hint":"E · dig bank"}
