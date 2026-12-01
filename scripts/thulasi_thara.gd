extends RefCounted

static func place(home)->void:
	var at:Vector3=home.front+Vector3(3.05,0,5.4 if home.slot==1 else 9.)
	at.y=home.scene.height_at(at.x,at.z)
	var lime:Material=home.scene.material(Color("#d5c7a7"))
	var red:Material=home.scene.material(Color("#975340"))
	var soil:Material=home.scene.material(Color("#513b2c"))
	for tier in [[1.12,.13,.065,red],[.91,.12,.19,lime],[.70,.42,.46,lime],[.83,.08,.71,red],[.86,.07,.78,lime]]:
		home.solid(Vector3(tier[0],tier[1],tier[0]),at+Vector3.UP*tier[2],tier[3])
	home.solid(Vector3(.64,.034,.64),at+Vector3.UP*.825,soil)
	var leaves:=SurfaceTool.new()
	leaves.begin(Mesh.PRIMITIVE_TRIANGLES)
	var leaf_mat:Material=home.scene.material(Color("#4c713e"))
	leaf_mat.cull_mode=BaseMaterial3D.CULL_DISABLED
	var stems:Material=home.scene.material(Color("#725c40"))
	for b in 7:
		var dir:=Vector3(cos(b*2.4),0,sin(b*2.4))
		var start:=at+Vector3.UP*.84
		var tip:=start+dir*.22+Vector3.UP*(.40+.13*sin(b*2.1))
		home.scene.cylinder(start,tip,.009,stems)
		for k in range(1,7):
			var root:=start.lerp(tip,k/7.)
			var lateral:=dir.rotated(Vector3.UP,k*PI*.5)
			for side in [-1.,1.]:
				var mid:Vector3=root+lateral*side*.055+Vector3.UP*.018
				var end:Vector3=root+lateral*side*.105+Vector3.UP*.03
				var w:=lateral.cross(Vector3.UP)*.032
				for v in [root,mid-w,end,root,end,mid+w]:
					leaves.set_normal(Vector3.UP);leaves.add_vertex(v)
	home.scene.mesh_node(leaves.commit(),leaf_mat)
