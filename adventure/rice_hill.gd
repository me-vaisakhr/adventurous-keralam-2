extends RefCounted
## Stage meshes share one draw per plot; colours carry leaf, straw and grain shading.
static func strip(st:SurfaceTool, path:Array, across:Vector3, widths:Array, colour:Color)->void:
	for i in range(path.size()-1):
		var a:Vector3=path[i];var b:Vector3=path[i+1]
		var left:=across*float(widths[i]);var right:=across*float(widths[i+1])
		for p in [a-left,a+left,b-right,b-right,a+left,b+right]:
			st.set_color(colour);st.add_vertex(p)

static func build(stage:int)->ArrayMesh:
	var rng:=RandomNumberGenerator.new();rng.seed=357
	var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var count:int=[2,2,8,11,11,11,9][stage]
	var height:float=[.13,.22,.57,.80,.88,.88,.14][stage]
	var shade:Color=[Color("#77a84c"),Color("#76a942"),Color("#497b32"),Color("#61823d"),Color("#9b9749"),Color("#b8a057"),Color("#a48b58")][stage]
	for i in count:
		var az:=i*2.39996+rng.randf_range(-.25,.25)
		var out:=Vector3(cos(az),0,sin(az))
		var across:=out.cross(Vector3.UP)
		var base:=out*rng.randf_range(.004,.028)
		var tip:=base+Vector3.UP*height*rng.randf_range(.85,1.08)+out*height*.13
		strip(st,[base,tip],across,[.005,.0035],shade.darkened(.1))
		if stage==6:continue
		for j in 3:
			var bottom:=base.lerp(tip,.14+j*.20)
			var dir:=out.rotated(Vector3.UP,j*2.)
			var size:=height*(.50-j*.065)
			strip(st,[bottom,bottom+dir*size*.16+Vector3.UP*size*.58,bottom+dir*size*.46+Vector3.UP*size*.82,bottom+dir*size*.85+Vector3.UP*size*.70],dir.cross(Vector3.UP),[.003,.009,.006,.0004],shade.lightened(rng.randf_range(0.,.10)))
		if stage<3:continue
		var bow:float=[.18,.64,1.][stage-3]
		var axis:=tip+out*.11+Vector3.UP*(.077-.14*bow)
		var crown:=tip+out*.045+Vector3.UP*.068
		var gold:=Color("#aac378") if stage==3 else Color("#bdad61") if stage==4 else Color("#c5a254")
		strip(st,[tip,crown,axis],across,[.003,.003,.001],gold)
		for j in 5:
			var start:=crown.lerp(axis,j/5.)
			var end:=start+across*(.030 if j%2==0 else -.03)+out*.024-Vector3.UP*(.018+.035*bow)
			strip(st,[start,start.lerp(end,.68),end],out,[.001,.006,.001],gold)
	st.generate_normals()
	return st.commit()

static func sheaf()->ArrayMesh:
	var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rng:=RandomNumberGenerator.new();rng.seed=71
	for i in 34:
		var angle:=rng.randf()*TAU
		var out:=Vector3(cos(angle),0,sin(angle))
		var radius:=sqrt(rng.randf())
		var bottom:=out*.084*radius-Vector3.UP*.29
		var tie:=out*.029*radius-Vector3.UP*.06
		var top:=out*.105*radius+Vector3.UP*rng.randf_range(.21,.34)
		strip(st,[bottom,tie,top,top+out*.046-Vector3.UP*.036],out.cross(Vector3.UP),[.004,.003,.007,.001],Color("#b6a369").darkened(rng.randf()*.18))
	for i in 12:
		var a:=Vector3(cos(i*TAU/12.),-1.8,sin(i*TAU/12.))*.034
		var b:=Vector3(cos((i+1)*TAU/12.),-1.8,sin((i+1)*TAU/12.))*.034
		strip(st,[a,b],Vector3.UP,[.007,.007],Color("#705d36"))
	st.generate_normals()
	var mesh:=st.commit()
	var fibre:=StandardMaterial3D.new();fibre.vertex_color_use_as_albedo=true;fibre.cull_mode=BaseMaterial3D.CULL_DISABLED
	mesh.surface_set_material(0,fibre)
	return mesh
