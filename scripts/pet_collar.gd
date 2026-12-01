extends RefCounted
## Fit the strap in the rest pose, then use the underlying coat's deformation.
## The bone indices belong to the coat's Skin resource, including its bind poses.
static var fitted:Dictionary={}

static func attach(model:Node3D,id:String,accessory:PackedScene)->void:
	var coat:=model.find_child("*_body_coat",true,false) as MeshInstance3D
	if coat==null:return
	if not fitted.has(id):
		var source:=accessory.instantiate()
		var strap:=source as MeshInstance3D
		if strap==null:strap=source.find_children("*","MeshInstance3D",true,false)[0] as MeshInstance3D
		fitted[id]=fit(strap.mesh,coat.mesh,id=="cat")
		source.free()
	var collar:=MeshInstance3D.new()
	collar.name="FittedCollar"
	coat.add_child(collar)
	collar.mesh=fitted[id]
	collar.skin=coat.skin
	collar.skeleton=collar.get_path_to(coat.get_node(coat.skeleton))
	collar.extra_cull_margin=.7

static func fit(source:Mesh,coat:Mesh,cat:bool)->ArrayMesh:
	var start:=Vector3(.165,.23003,0) if cat else Vector3(.23133,.56542,.00139)
	var end:=Vector3(.215,.3,0) if cat else Vector3(.31,.67,0)
	var axis:=(end-start).normalized()
	var up:=Vector3.BACK.cross(axis).normalized()
	var side:=axis.cross(up)
	var center:=start.lerp(end,.48)+up*(.00375 if cat else .0053)+side*(.0008 if cat else .0027)
	var original:=Vector3(-.037,-.024,0) if cat else Vector3(-.050,-.030,0)
	var ry:=.047 if cat else .068
	var rz:=.048 if cat else .062
	var height_scale:=(.0405 if cat else .0565)/ry
	var width_scale:=(.037 if cat else .052)/rz
	var coat_arrays:=coat.surface_get_arrays(0)
	var points:PackedVector3Array=coat_arrays[Mesh.ARRAY_VERTEX]
	var bones:PackedInt32Array=coat_arrays[Mesh.ARRAY_BONES]
	var weights:PackedFloat32Array=coat_arrays[Mesh.ARRAY_WEIGHTS]
	var influences:=bones.size()/points.size()
	var candidates:Array[int]=[]
	for i in points.size():
		if points[i].distance_squared_to(center)<.012:candidates.append(i)
	var output:=ArrayMesh.new()
	for surf in source.get_surface_count():
		var a:=source.surface_get_arrays(surf)
		var verts:PackedVector3Array=a[Mesh.ARRAY_VERTEX]
		var normals:PackedVector3Array=a[Mesh.ARRAY_NORMAL]
		var ids:=PackedInt32Array()
		var w:=PackedFloat32Array()
		for j in verts.size():
			var d:=verts[j]-original
			# Undo the decorative strap's original slant before seating it across the neck.
			var at:=center+axis*(d.x+.012*d.y/ry)+up*d.y*height_scale+side*d.z*width_scale
			verts[j]=at
			var n:=normals[j]
			normals[j]=(axis*n.x+up*((n.y-.012*n.x/ry)/height_scale)+side*n.z/width_scale).normalized()
			var best:=INF
			var closest:=0
			for k in candidates:
				var dist:=at.distance_squared_to(points[k])
				if dist<best:
					best=dist
					closest=k
			for k in influences:
				ids.append(bones[closest*influences+k])
				w.append(weights[closest*influences+k])
		a[Mesh.ARRAY_VERTEX]=verts
		a[Mesh.ARRAY_NORMAL]=normals
		a[Mesh.ARRAY_BONES]=ids
		a[Mesh.ARRAY_WEIGHTS]=w
		output.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,a,[],{},Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS if influences==8 else 0)
		output.surface_set_material(surf,source.surface_get_material(surf))
	return output
