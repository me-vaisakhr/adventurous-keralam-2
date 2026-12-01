extends SceneTree
## Run with Godot --headless --script res://adventure/source/bake_pallu.gd
## The adventure uses the neutral wardrobe shape. Fit its two material surfaces
## together in bind space, before either the village or Jeep rig poses the blouse.
const MODEL = preload("res://humans/assets/configurable-female.glb")
const OUTPUT = "res://adventure/assets/fitted-pallu.res"

func _initialize() -> void:
	var model := MODEL.instantiate()
	var blouse: MeshInstance3D = model.find_child("EverydayClothes",true,false)
	var drape: MeshInstance3D = model.find_child("Neriyathu",true,false)
	var cover := ArrayMesh.new()
	var shirt := blouse.mesh.surface_get_arrays(0)
	var triangles: PackedInt32Array = shirt[Mesh.ARRAY_INDEX]
	var points: PackedVector3Array = shirt[Mesh.ARRAY_VERTEX]
	# The blouse stops above the waist. Include the abdomen beneath its hem
	# so the same projection still has a contact surface down to the tuck.
	var body:MeshInstance3D=model.find_child("HumanBody",true,false)
	var skin:=body.mesh.surface_get_arrays(0)
	var body_start:=points.size()
	var shirt_end:=triangles.size()
	var skin_points:PackedVector3Array=skin[Mesh.ARRAY_VERTEX]
	for k in range(0,skin[Mesh.ARRAY_INDEX].size(),3):
		var ids:PackedInt32Array=skin[Mesh.ARRAY_INDEX].slice(k,k+3)
		var centre:Vector3=(skin_points[ids[0]]+skin_points[ids[1]]+skin_points[ids[2]])/3.
		if centre.y<.85 or centre.y>1.14 or absf(centre.x)>.19 or centre.z<.025:continue
		for vertex in ids:triangles.append(body_start+vertex)
	points.append_array(skin_points)
	for attr in [Mesh.ARRAY_NORMAL,Mesh.ARRAY_BONES,Mesh.ARRAY_WEIGHTS]:
		shirt[attr].append_array(skin[attr])
	for surface in drape.mesh.get_surface_count():
		var data := drape.mesh.surface_get_arrays(surface)
		var verts: PackedVector3Array = data[Mesh.ARRAY_VERTEX]
		var normals: PackedVector3Array = data[Mesh.ARRAY_NORMAL]
		var bones: PackedInt32Array = data[Mesh.ARRAY_BONES]
		var weights: PackedFloat32Array = data[Mesh.ARRAY_WEIGHTS]
		var count := int(bones.size()/verts.size())
		for i in verts.size():
			var uv: Vector2 = data[Mesh.ARRAY_TEX_UV][i]
			# Bring the free back panel down the back of the hip, inside the arm.
			var tail := 1.-smoothstep(.12,.40,uv.y)
			verts[i].x -= tail*(.073+.07*(uv.x-.5))
			verts[i].z -= .012*tail
			# The front end follows the curved waist and disappears beneath the wrap.
			var tuck := smoothstep(.72,.98,uv.y)
			var theta := lerpf(-1.12,1.12,uv.x)
			verts[i].x = lerpf(verts[i].x,.177*sin(theta),tuck)
			verts[i].z = lerpf(verts[i].z,.018+.115*cos(theta),tuck)
			var fit := smoothstep(.22,.36,uv.y)*(1.-smoothstep(.92,.99,uv.y))
			if fit <= 0.: continue
			var angle := PI*smoothstep(.37,.56,uv.y)
			var outward := Vector3(0,sin(angle),-cos(angle))
			var sample := verts[i]
			# Pleat the bridge inside the sleeve seam and away from the neck.
			var gather := smoothstep(.27,.42,uv.y)*(1.-smoothstep(.55,.76,uv.y))
			sample.x = lerpf(sample.x,.148+(uv.x-.5)*.062,gather)
			var pivot := Vector3(sample.x,1.185,.024)
			var start := sample.lerp(pivot,gather*sin(angle)) + outward*.4
			var nearest := INF
			var face := -1
			var hit := Vector3.ZERO
			for k in range(0,triangles.size(),3):
				if k>=shirt_end and uv.y<.65:break
				var a := points[triangles[k]]
				var b := points[triangles[k+1]]
				var c := points[triangles[k+2]]
				if sample.x < minf(a.x,minf(b.x,c.x)) or sample.x > maxf(a.x,maxf(b.x,c.x)): continue
				var intersection = Geometry3D.ray_intersects_triangle(start*100.,-outward,a*100.,b*100.,c*100.)
				if intersection == null: continue
				intersection = Vector3(intersection)*.01
				var distance := start.distance_squared_to(intersection)
				if distance < nearest:
					hit = intersection; nearest = distance; face = k
			if face < 0:
				assert(gather<.98,"Unfitted shoulder bridge "+str(uv)+" "+str(start)+" "+str(triangles.size()))
				continue
			var corners := triangles.slice(face,face+3)
			var bary := Geometry3D.get_triangle_barycentric_coords(hit*100.,points[corners[0]]*100.,points[corners[1]]*100.,points[corners[2]]*100.)
			var normal := Vector3.ZERO
			var mix_weights := {}
			for j in count:
				mix_weights[bones[i*count+j]] = float(mix_weights.get(bones[i*count+j],0.))+weights[i*count+j]*(1.-fit)
			var shirt_count := int(shirt[Mesh.ARRAY_BONES].size()/points.size())
			for c in 3:
				normal += shirt[Mesh.ARRAY_NORMAL][corners[c]]*bary[c]
				for j in shirt_count:
					var n := corners[c]*shirt_count+j
					var joint:int = shirt[Mesh.ARRAY_BONES][n]
					assert(blouse.skin.get_bind_name(joint)==drape.skin.get_bind_name(joint))
					mix_weights[joint]=float(mix_weights.get(joint,0.))+shirt[Mesh.ARRAY_WEIGHTS][n]*bary[c]*fit
			normal=normal.normalized()
			var clearance := .010+.002*(.5+.5*cos(uv.x*TAU*3.))
			verts[i]=verts[i].lerp(hit+normal*clearance,fit)
			normals[i]=normals[i].lerp(normal,fit).normalized()
			var ranked := mix_weights.keys()
			ranked.sort_custom(func(a,b):return mix_weights[a]>mix_weights[b])
			var total := 0.
			for j in mini(count,ranked.size()): total+=maxf(0.,mix_weights[ranked[j]])
			for j in count:
				bones[i*count+j]=ranked[j] if j<ranked.size() else 0
				weights[i*count+j]=maxf(0.,mix_weights[ranked[j]])/total if j<ranked.size() else 0.
		data[Mesh.ARRAY_VERTEX]=verts; data[Mesh.ARRAY_NORMAL]=normals
		data[Mesh.ARRAY_BONES]=bones; data[Mesh.ARRAY_WEIGHTS]=weights
		cover.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,data,[],{},drape.mesh.surface_get_format(surface)&Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS)
		cover.surface_set_material(surface,drape.mesh.surface_get_material(surface))
	model.free()
	quit(ResourceSaver.save(cover,OUTPUT,ResourceSaver.FLAG_COMPRESS))
