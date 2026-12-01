extends RefCounted
## Capture a closed section of the shaped torso in bind space. Carry each
## point with the skin influences of the triangle it actually touches.
const COUNT := 32
var anchors: Array = []
var points := PackedVector3Array()

func fit(body: MeshInstance3D, rig: Skeleton3D, level: float = .92) -> void:
	var mesh := body.mesh
	var data := mesh.surface_get_arrays(0)
	var vertices: PackedVector3Array = data[Mesh.ARRAY_VERTEX]
	var indices: PackedInt32Array = body.get_meta("torso_triangles",data[Mesh.ARRAY_INDEX])
	var bones: PackedInt32Array = data[Mesh.ARRAY_BONES]
	var weights: PackedFloat32Array = data[Mesh.ARRAY_WEIGHTS]
	var influences := int(bones.size()/vertices.size())
	var origin := Vector3(0,level,.03)
	var belt_faces := PackedInt32Array()
	for k in range(0,indices.size(),3):
		var a := vertices[indices[k]]
		var b := vertices[indices[k+1]]
		var c := vertices[indices[k+2]]
		if minf(a.y,minf(b.y,c.y)) <= origin.y and maxf(a.y,maxf(b.y,c.y)) >= origin.y:
			belt_faces.append(k)
	anchors.clear()
	points.resize(COUNT)
	for i in COUNT:
		var angle := TAU*i/COUNT
		var direction := Vector3(sin(angle),0,cos(angle))
		var nearest := INF
		var anchor := []
		for k in belt_faces:
			var ids := indices.slice(k,k+3)
			var a := vertices[ids[0]]
			var b := vertices[ids[1]]
			var c := vertices[ids[2]]
			var intersection = Geometry3D.ray_intersects_triangle(origin*100.,direction,a*100.,b*100.,c*100.)
			if intersection == null: continue
			var hit := Vector3(intersection)*.01
			var distance := origin.distance_to(hit)
			if distance >= nearest: continue
			nearest = distance
			var bary := Geometry3D.get_triangle_barycentric_coords(hit*100.,a*100.,b*100.,c*100.)
			anchor = []
			for corner in 3:
				for j in influences:
					var offset := ids[corner]*influences+j
					var w := weights[offset]*bary[corner]
					if w <= .00001: continue
					var bind := bones[offset]
					var joint := rig.find_bone(body.skin.get_bind_name(bind))
					if joint < 0: joint = body.skin.get_bind_bone(bind)
					anchor.append([joint,body.skin.get_bind_pose(bind)*(hit+direction*.008),w])
		if anchor.is_empty():
			# Small openings at material seams can miss a ray. Continue the
			# same angular section using the closest surrounding skin vertex.
			var best := INF
			var selected := 0
			for k in belt_faces:
				for j in 3:
					var id := indices[k+j]
					var d := vertices[id]-origin
					if d.dot(direction)<=0. or absf(d.x)>.24: continue
					var deviation := d.cross(direction).length_squared()
					if deviation<best: best=deviation;selected=id
			assert(best<INF,"Empty body section "+str(level))
			var p := origin+direction*(vertices[selected]-origin).dot(direction)
			for j in influences:
				var offset := selected*influences+j
				if weights[offset]<=.00001: continue
				var bind := bones[offset]
				var joint := rig.find_bone(body.skin.get_bind_name(bind))
				if joint<0: joint=body.skin.get_bind_bone(bind)
				anchor.append([joint,body.skin.get_bind_pose(bind)*(p+direction*.008),weights[offset]])
		var weighted := {}
		for influence in anchor:
			var joint: int = influence[0]
			var v := Vector3(influence[1])*float(influence[2])
			weighted[joint]=weighted.get(joint,Vector4.ZERO)+Vector4(v.x,v.y,v.z,influence[2])
		var merged := []
		for joint in weighted:
			var w: Vector4 = weighted[joint]
			merged.append([joint,Vector3(w.x,w.y,w.z)/w.w,w.w])
		anchors.append(merged)

func update(rig: Skeleton3D, conversion: Transform3D) -> void:
	for i in anchors.size():
		var p := Vector3.ZERO
		for anchor in anchors[i]:
			p += (rig.get_bone_global_pose(anchor[0])*Vector3(anchor[1]))*float(anchor[2])
		points[i] = conversion*p

func at(angle: float) -> Vector3:
	var u := fposmod(angle,TAU)*COUNT/TAU
	var i := floori(u)%COUNT
	return points[i].lerp(points[(i+1)%COUNT],u-floorf(u))
