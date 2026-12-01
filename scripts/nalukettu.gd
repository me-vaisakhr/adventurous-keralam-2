extends RefCounted
# Dimensions are local to the existing playable house and its stair flight.
var home
var rafters:Array[Transform3D]=[]
var trim:Array[Transform3D]=[]
var tiles:=SurfaceTool.new()
var roof_faces:Array=[]

func block(at:Vector3,size:Vector3,mat:Material)->void:
	home.physical_box(size,at,mat)

func beam(a:Vector3,b:Vector3,w:float,h:float,batch:Array)->void:
	var v:=b-a
	var up:=Vector3.UP if absf(v.normalized().y)<.98 else Vector3.BACK
	var basis:=Basis.looking_at(v.normalized(),up)
	batch.append(Transform3D(basis.scaled_local(Vector3(w,h,v.length())),(a+b)*.5))

func quad(a:Vector3,b:Vector3,c:Vector3,d:Vector3,color:Color)->void:
	for point in [a,b,c,a,c,d]:
		tiles.set_color(color)
		tiles.add_vertex(point)

func slope(a:Vector3,b:Vector3,c:Vector3,d:Vector3)->void:
	# a,b are the eave and d,c the ridge. Tile courses narrow toward each hip.
	var rows:=maxi(1,ceili(((a+b)-(c+d)).length()*.5/.29))
	var rng:=RandomNumberGenerator.new()
	rng.seed=int(a.x*734+b.z*812)
	for j in rows:
		var u:=float(j)/rows
		var v:=float(j+1)/rows
		var l:=a.lerp(d,u);var r:=b.lerp(c,u)
		var l2:=a.lerp(d,v);var r2:=b.lerp(c,v)
		var count:=maxi(1,ceili(l.distance_to(r)/.22))
		for k in count:
			var start:=float(k)/count;var end:=float(k+1)/count
			var p:=l.lerp(r,start);var q:=l.lerp(r,end)
			var t:=l2.lerp(r2,start);var s:=l2.lerp(r2,end)
			var color:=Color("#895037").lerp(Color("#b57450"),rng.randf_range(.10,.82)).srgb_to_linear()
			var lip:=Vector3.UP*.037
			quad(p+lip,q+lip,s,t,color)
			quad(p,q,q+lip,p+lip,color.darkened(.27))
			for corner in [p,p+lip,t]:
				tiles.set_color(color.darkened(.16));tiles.add_vertex(corner)
	beam(a,b,.14,.17,rafters)
	beam(d,c,.12,.12,trim)
	var ribs:=maxi(1,ceili(a.distance_to(b)/.62))
	for i in ribs:
		var k:=(i+.5)/ribs
		beam(a.lerp(b,k)-Vector3.UP*.10,d.lerp(c,k)-Vector3.UP*.10,.08,.13,rafters)
	var points:=PackedVector2Array()
	for p in [a,b,c,d]:points.append(Vector2(p.x,p.z))
	roof_faces.append({"outline":points,"plane":Plane(a,b,d)})

func corners(at:Vector3,x:float,z:float)->Array[Vector3]:
	return [at+Vector3(-x,0,-z),at+Vector3(x,0,-z),at+Vector3(x,0,z),at+Vector3(-x,0,z)]

func column(at:Vector3,h:float,wood:Material,base:Material)->void:
	block(at+Vector3.UP*.13,Vector3(.39,.26,.39),base)
	var shaft:=CylinderMesh.new()
	shaft.radial_segments=8;shaft.rings=0;shaft.top_radius=.12;shaft.bottom_radius=.16;shaft.height=h-.52
	home.scene.mesh_node(shaft,wood,at+Vector3.UP*(h*.5))
	for band in [[.29,.29,.08],[h-.25,.34,.11],[h-.11,.47,.16]]:
		block(at+Vector3.UP*float(band[0]),Vector3(band[1],band[2],band[1]),wood)

func build(source,h:float,porch:float)->void:
	home=source
	var o:Vector3=home.floor_at;var f:Vector3=home.front
	var x:float=home.width*.5;var z:float=home.depth*.5
	var wood:Material=home.timber
	var lime:Material=home.scene.material(Color("#d9c4a0"))
	var stone:Material=home.scene.material(Color("#655044"))
	var upper:=o+Vector3.UP*h
	var eave:=upper+Vector3.UP*2.55
	tiles.begin(Mesh.PRIMITIVE_TRIANGLES)
	# Complete the upper gallery around the east wing's staircase.
	block(upper+Vector3(-(x+1.9)*.5,-.08,0),Vector3(x-1.9,.16,2*z),wood)
	for side in [-1.,1.]:
		block(upper+Vector3(0,-.08,side*(z+1.9)*.5),Vector3(3.8,.16,z-1.9),wood)
		block(upper+Vector3(0,.46,side*1.9),Vector3(3.85,.92,.14),home.finish)
	block(upper+Vector3(-1.9,.46,0),Vector3(.14,.92,3.80),home.finish)
	# Window bays along both long facades; the centre front bay opens to the balcony.
	for side in [-1.,1.]:
		for j in 7:
			var w:=2*x/7.;var at:=upper+Vector3(-x+(j+.5)*w,0,side*z)
			var door:bool=side>0 and j==3
			var sill:=0. if door else .78
			for end in [-1.,1.]:
				block(at+Vector3(end*(w+1.)*.25,1.275,0),Vector3((w-1.)*.5,2.55,.18),home.finish)
			if not door:
				block(at+Vector3.UP*sill*.5,Vector3(1.,sill,.18),home.finish)
				for k in 4:
					beam(at+Vector3(-.44+k*.29,sill,0),at+Vector3(-.44+k*.29,2.08,0),.052,.07,rafters)
				beam(at+Vector3(-.55,sill,side*.10),at+Vector3(.55,sill,side*.10),.12,.09,rafters)
			block(at+Vector3.UP*2.315,Vector3(1.,.47,.18),home.finish)
	for side in [-1.,1.]:
		block(upper+Vector3(side*x,.52,0),Vector3(.18,1.04,2*z),home.finish)
		for j in 9:
			var at:=upper+Vector3(side*x,0,lerpf(-z,z,j/8.))
			block(at+Vector3.UP*1.79,Vector3(.20,1.5,.21),wood)
	# The cornice fills the space between the wall plate and the rising rafters.
	for side in [-1.,1.]:
		block(eave+Vector3(0,.22,side*z),Vector3(2*x+.18,.46,.20),wood)
		block(eave+Vector3(side*x,.20,0),Vector3(.20,.43,2*z),wood)
	# A single continuous double-pitched tile roof turns all four corners.
	var outer:=corners(eave,x+.78,z+.78)
	var inner:=corners(eave,1.55,1.55)
	var crown:=corners(eave+Vector3.UP*1.58,(x+.78+1.55)*.5,(z+.78+1.55)*.5)
	for i in 4:
		var j:=(i+1)%4
		slope(outer[i],outer[j],crown[j],crown[i])
		slope(inner[j],inner[i],crown[i],crown[j])
		column(o+Vector3(inner[i].x-o.x,0,inner[i].z-o.z),h,wood,stone)
		beam(crown[i],outer[i],.12,.10,trim)
	for side in [-1.,1.]:
		home.scene.rain_shelter(eave+Vector3(side*(x+.78+1.55)*.5,0,0),Vector2(x+.78-1.55,2*(z+.78)))
		home.scene.rain_shelter(eave+Vector3(0,0,side*(z+.78+1.55)*.5),Vector2(3.10,z+.78-1.55))
	# Stone paving makes the open court legible from the surrounding gallery.
	block(o+Vector3.UP*.015,Vector3(3.14,.03,3.14),stone)
	# Projecting poomukham and gallery, with a cream panelled parapet over the entrance.
	var reach:=porch+1.36
	block(f+Vector3(0,-.255,(porch+reach)*.5),Vector3(5.45,.51,reach-porch),stone)
	for i in 3:
		var height:float=(3-i)*.12
		block(f+Vector3(0,height*.5-.47,reach+.16+i*.31),Vector3(2.55,height,.33),stone)
	for side in [-1.,1.]:
		for at_z in [.42,reach-.24]:column(f+Vector3(side*2.42,0,at_z),h,wood,stone)
		column(f+Vector3(side*x*.92,0,porch-.15),h-.54,wood,stone)
	block(f+Vector3(0,h-.10,reach*.5),Vector3(5.55,.20,reach),wood)
	for side in [-1.,1.]:
		block(f+Vector3(side*2.61,h+.37,reach*.5),Vector3(.17,.74,reach),lime)
		beam(f+Vector3(side*2.61,h+.79,0),f+Vector3(side*2.61,h+.79,reach),.20,.09,rafters)
	block(f+Vector3(0,h+.37,reach-.10),Vector3(5.38,.74,.18),lime)
	for k in 11:
		var px:float=-2.6+k*.52
		beam(f+Vector3(px,h+.08,reach),f+Vector3(px,h+.70,reach),.065,.06,rafters)
	beam(f+Vector3(-2.74,h+.79,reach),f+Vector3(2.74,h+.79,reach),.21,.095,rafters)
	home.scene.rain_shelter(f+Vector3(0,h,reach*.5),Vector2(5.55,reach))
	for side in [-1.,1.]:
		var a:=f+Vector3(side*2.76,h-.53,porch+.40)
		var b:=f+Vector3(side*(x+.62),h-.53,porch+.40)
		slope(a,b,b+Vector3(0,.87,-porch-.48),a+Vector3(0,.87,-porch-.48))
		home.scene.rain_shelter((a+b)*.5-Vector3.BACK*porch*.5,Vector2(x+.62-2.76,porch+.50))
	# Recess the upper loggia behind the balcony edge, under its own tile hips.
	var loggia:=f+Vector3(0,h+2.12,1.18)
	var edges:=corners(loggia,2.51,1.55)
	var top:=corners(loggia+Vector3.UP*.83,1.04,.065)
	for j in 4:slope(edges[j],edges[(j+1)%4],top[(j+1)%4],top[j])
	for x_at in [-2.14,-.85,.85,2.14]:
		column(f+Vector3(x_at,h,2.36),2.12,lime,stone)
	home.scene.rain_shelter(loggia,Vector2(5.02,3.10))
	tiles.generate_normals()
	var tile:StandardMaterial3D=home.scene.material(Color.WHITE)
	tile.vertex_color_use_as_albedo=true;tile.cull_mode=BaseMaterial3D.CULL_DISABLED
	home.scene.mesh_node(tiles.commit(),tile)
	var unit:=BoxMesh.new();unit.size=Vector3.ONE
	home.scene.instances(unit,wood,rafters)
	home.scene.instances(unit,home.scene.material(Color("#9b5639")),trim)
	for face in roof_faces:home.roofs.append(face)
