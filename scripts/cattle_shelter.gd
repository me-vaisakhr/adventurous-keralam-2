extends RefCounted

var beams:Array[Transform3D]=[]
var colours:Array[Color]=[]

func piece(at:Vector3,size:Vector3,colour:Color,orientation:=Basis.IDENTITY)->void:
	beams.append(Transform3D(orientation.scaled_local(size),at))
	colours.append(colour.srgb_to_linear())

func build(yard,thatched:bool)->void:
	var rng:=RandomNumberGenerator.new()
	rng.seed=1982 if thatched else 1985
	var wood:=Color("#786044")
	var stone:=Color("#766654")
	var deck:=.20
	piece(Vector3(0,.08,0),Vector3(4.3,.24,2.65),stone)
	yard.fixed_box(Vector3(0,.08,0),Vector3(4.3,.24,2.65))
	piece(Vector3(0,.046,-1.50),Vector3(2.7,.10,.39),stone.lightened(.08))
	yard.fixed_box(Vector3(0,.046,-1.50),Vector3(2.7,.10,.39))
	for x in [-1.91,0.,1.91]:
		for z in [-1.03,1.03]:
			if x==0. and z<0.:continue
			var centre:=Vector3(x,1.22,z)
			piece(centre,Vector3(.14,2.08,.14),wood)
			yard.fixed_box(centre,Vector3(.14,2.08,.14))
	for z in [-1.03,1.03]:
		piece(Vector3(0,2.22,z),Vector3(4.08,.16,.15),wood.darkened(.13))
	for y in [.56,.94,1.32]:
		piece(Vector3(0,y,1.03),Vector3(3.86,.10,.09),wood)
		piece(Vector3(-1.91,y,0),Vector3(.09,.10,2.08),wood)
	yard.fixed_box(Vector3(-1.91,.79,0),Vector3(.12,1.1,2.1))
	yard.fixed_box(Vector3(0,.79,1.03),Vector3(3.88,1.1,.13))
	piece(Vector3(.85,.41,.68),Vector3(1.65,.42,.13),stone)
	piece(Vector3(.85,.24,.83),Vector3(1.65,.09,.34),stone)
	for x in [.06,1.64]:piece(Vector3(x,.41,.83),Vector3(.10,.40,.34),stone)
	var pitch:=.53
	var ridge:=3.04
	for side in [-1.,1.]:
		var slope:=Basis(Vector3.RIGHT,side*atan(pitch))
		for j in 10:
			var x:float=-2.27+j*.50
			piece(Vector3(x,ridge-.84*pitch-.10,side*.84),Vector3(.09,.12,1.99),wood,slope)
		for row in 7:
			var dist:=.13+row*.251
			var y:=ridge-dist*pitch
			piece(Vector3(0,y-.065,side*dist),Vector3(4.76,.07,.08),wood)
			for col in 23:
				var x:float=(col-11)*.209
				var roof_colour:=Color("#856243").lerp(Color("#4c4935"),rng.randf()) if thatched else Color("#996a4b").lerp(Color("#534b37"),rng.randf())
				piece(Vector3(x,y+.015,side*dist),Vector3(.217,.060,.34),roof_colour,slope)
				if thatched:
					for k in 3:
						var offset:=rng.randf_range(-.094,.094)
						piece(Vector3(x+offset,y+.043,side*(dist+.038)),Vector3(.025,.028,rng.randf_range(.32,.44)),roof_colour.lightened(.10),slope)
				else:
					piece(Vector3(x-.076,y+.055,side*dist),Vector3(.039,.043,.34),roof_colour,slope)
	piece(Vector3(0,ridge+.04,0),Vector3(4.84,.14,.21),wood)
	var cube:=BoxMesh.new()
	cube.size=Vector3.ONE
	var mat:StandardMaterial3D=yard.scenery.material(Color.WHITE)
	mat.vertex_color_use_as_albedo=true
	var shed:MultiMeshInstance3D=yard.scenery.instances(cube,mat,beams,colours)
	shed.reparent(yard,false)
