extends RefCounted

# Scatter small sprays onto the coloured canopy triangles once per shared tree mesh.
static func attach(mesh:ArrayMesh, material:Material, height:float) -> void:
	var surface:=mesh.surface_get_arrays(0)
	var vertices:PackedVector3Array=surface[Mesh.ARRAY_VERTEX]
	var colors:PackedColorArray=surface[Mesh.ARRAY_COLOR]
	var indices:PackedInt32Array=surface[Mesh.ARRAY_INDEX]
	var rng:=RandomNumberGenerator.new()
	rng.seed=1729
	var leaves:=SurfaceTool.new()
	leaves.begin(Mesh.PRIMITIVE_TRIANGLES)
	var count:=0
	for i in range(0,indices.size(),3):
		var k:=indices[i]
		var tint:=colors[k]
		if tint.g<tint.r*1.12 or vertices[k].y<height*.36:continue
		var a:=vertices[k]
		var b:=vertices[indices[i+1]]
		var c:=vertices[indices[i+2]]
		var density:=ceili((b-a).cross(c-a).length()*1.6)
		for j in density:
			var u:=rng.randf()
			var v:=rng.randf()*(1.-u)
			var base:=a+(b-a)*u+(c-a)*v
			var outward:=Vector3(base.x,.1,base.z).normalized()
			var lateral:=outward.cross(Vector3.UP).normalized()
			for side in [-1.,1.]:
				var direction:Vector3=(outward+lateral*side*.6+Vector3.UP*rng.randf_range(-.7,.3)).normalized()
				var tip:=base+direction*rng.randf_range(.18,.35)
				var mid:=base.lerp(tip,.50)
				var wing:=lateral*.055
				leaves.set_color(tint.lightened(rng.randf_range(.01,.065)))
				for point in [base,mid+wing,tip,base,tip,mid-wing]:
					leaves.add_vertex(point)
				count+=1
	if count:
		leaves.generate_normals()
		leaves.commit(mesh)
		mesh.surface_set_material(mesh.get_surface_count()-1,material)
