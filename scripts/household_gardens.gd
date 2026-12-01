extends Node3D

const World := preload("res://scripts/test_world.gd")
const Layout := preload("res://scripts/house_layout.gd")
const Meadow := preload("res://scripts/village_meadow.gd")
# Front-yard corners inside the laterite boundaries, outside the gate sweep and porch approach.
const PLOTS := {0: Vector2(5.9, .12), 1: Vector2(7.1, 4.0), 2: Vector2(-7.0, 14.0), 6: Vector2(-6.3, 4.5)}
const BARK := Color("#716047")
const LEAF := Color("#447443")
var beds: Array[Dictionary] = []
var meadow: Meadow
var rng := RandomNumberGenerator.new()

func setup(game) -> void:
	meadow = game.get_node("VillageMeadow")
	var sites := Layout.ordered_sites(World.config().houses)
	for slot: int in PLOTS:
		var offset: Vector2 = PLOTS[slot]
		var center := ground(sites[slot][0]+offset.x, sites[slot][1]+2.4+offset.y)
		rng.seed = 2481+slot
		build_plot(center,slot)

func ground(x: float, z: float) -> Vector3:
	return Vector3(x,World.height_at(x,z),z)

func ray(angle: float) -> Vector3:
	return Vector3(cos(angle),0,sin(angle))

func build_plot(center: Vector3, slot: int) -> void:
	var st := meadow.surface()
	var flowers := PackedVector3Array()
	var bed := {"slot":slot,"fruiting_heads":{}}
	# A low oval of worked soil follows the ground, with a loose edging of broken laterite.
	var rotation_angle := -0.26 if slot==2 else 0.18 if slot==1 else -0.48
	var axis := ray(rotation_angle)
	var across := axis.cross(Vector3.UP)
	var prev := Vector3.ZERO
	for i in 33:
		var angle := i*TAU/32.
		var xz := center+axis*2.13*cos(angle)+across*1.05*sin(angle)
		var edge := ground(xz.x,xz.z)+Vector3.UP*.025
		if i>0:
			var inner := center+Vector3.UP*.046
			meadow.triangle(st,inner,prev,edge,Color("#76553c").lightened(.022*(i%3)))
			if i%5!=0:
				var lip := prev.lerp(edge,.72)
				meadow.rod(st,prev,lip,.045,.052,Color("#9e654b").darkened(.04*(i%4)))
		prev = edge
	var citrus := center-axis*1.25-across*.21
	lime(st,ground(citrus.x,citrus.z),bed)
	var order := ["Hibiscus","Ixora","Jasmine"]
	order = [order[slot%3],order[(slot+1)%3],order[(slot+2)%3]]
	for i in 3:
		var pos := center+axis*(-.42+i*.76)-across*(.36 if i==1 else .19)
		shrub(st,ground(pos.x,pos.z),order[i],flowers,bed)
	for i in 5+slot%3:
		var pos := center+axis*(-1.32+.46*i)+across*(.47+.13*sin(i+slot))
		marigold(st,ground(pos.x,pos.z),flowers,i)
	var litter: Vector3 = bed.ground+across*.28
	bed.ground = ground(litter.x,litter.z)+Vector3.UP*.047
	var mesh := meadow.show_mesh(self,st.commit(),"HouseGarden%d"%slot,58.)
	mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	bed.flowers = flowers
	beds.append(bed)
	meadow.add_garden_flowers(center,flowers,slot)

func foliage(st: SurfaceTool, a: Vector3, b: Vector3, count: int, length: float, tint: Color) -> void:
	var yaw := rng.randf()*TAU
	for i in count:
		var stem := a.lerp(b,(i+.5)/count)
		var dir := ray(yaw+i*2.45)*length*rng.randf_range(.8,1.14)
		dir.y = length*rng.randf_range(-.2,.52)
		meadow.blade(st,stem,dir,length*.29,tint.lightened(rng.randf_range(0.,.115)))

func lime(st: SurfaceTool, base: Vector3, bed: Dictionary) -> void:
	var crotch := base+Vector3(.06,.68,-.02)
	meadow.rod(st,base,crotch,.047,.028,BARK)
	for i in 9:
		var out := ray(i*2.4)
		var joint := crotch+out*rng.randf_range(.16,.32)+Vector3.UP*rng.randf_range(.26,.61)
		meadow.rod(st,crotch,joint,.022,.011,BARK)
		for j in 4:
			var end := joint+out.rotated(Vector3.UP,(j-1.5)*.8)*.26+Vector3.UP*rng.randf_range(.05,.27)
			meadow.rod(st,joint,end,.009,.003,BARK)
			foliage(st,joint,end,8,.129,Color("#375e35"))
			if i%3==2 and j==1:
				var fruit := end-Vector3.UP*.041
				meadow.rod(st,end,fruit,.003,.030,Color("#64803b"))
				meadow.rod(st,fruit,fruit-Vector3.UP*.038,.030,.006,Color("#82994a"))
	# One outward-facing young leaf has its own mesh so feeding changes its silhouette.
	var leaf_base := crotch+Vector3(.42,.12,.20)
	meadow.rod(st,crotch,leaf_base,.014,.003,BARK)
	var host := meadow.show_mesh(self,host_leaf(false),"LimeFeedingLeaf",28.)
	host.position = leaf_base
	bed.leaf_mesh = host
	bed.leaf_nibbled = host_leaf(true)
	bed.leaf = leaf_base+Vector3(.09,.012,0)

func host_leaf(nibbled: bool) -> Mesh:
	var st := meadow.surface()
	for i in 12:
		var t := float(i)/12.
		var u := float(i+1)/12.
		var mid := Vector3(t*.18,.016*sin(t*PI)-.008*t,0)
		var tip := Vector3(u*.18,.016*sin(u*PI)-.008*u,0)
		for side: float in [-1.,1.]:
			var w := .038*sin(t*PI)
			var v := .038*sin(u*PI)
			if nibbled and side>0:
				if i in [4,5,8]: w *= .37
				if i+1 in [4,5,8]: v *= .37
			var a := mid+Vector3(0,-w*.16,side*w)
			var b := tip+Vector3(0,-v*.16,side*v)
			var color := Color("#77a94f") if side>0 else Color("#689746")
			meadow.triangle(st,mid,a,tip,color)
			meadow.triangle(st,a,b,tip,color)
	return st.commit()

func shrub(st: SurfaceTool, base: Vector3, kind: String, flowers: PackedVector3Array, bed: Dictionary) -> void:
	var height := .89 if kind=="Hibiscus" else .62 if kind=="Ixora" else .52
	for i in 8:
		var out := ray(2.4*i)
		var joint := base+out*.19+Vector3.UP*(height*.56)
		meadow.rod(st,base,joint,.017,.009,BARK)
		for j in 3:
			var tip := joint+out.rotated(Vector3.UP,(j-1)*.99)*rng.randf_range(.14,.28)+Vector3.UP*(height*rng.randf_range(.28,.52))
			meadow.rod(st,joint,tip,.009,.003,BARK)
			foliage(st,joint,tip,6,.121 if kind=="Hibiscus" else .095,LEAF)
			if kind=="Hibiscus" and i in [1,3] and j==2:
				bed["web_a" if i==1 else "web_b"] = joint.lerp(tip,.72)
				bed.ground = base
			if j==2 or (j==0 and i%2==0):
				match kind:
					"Hibiscus":
						var facing := (out+Vector3.UP*.85).normalized()
						corolla(st,tip,facing,5,.078,.040,Color("#cf3244"))
						var style := tip+facing*.091
						meadow.rod(st,tip,style,.0035,.0024,Color("#ee8663"))
						flowers.append(tip+facing*.023)
						for k in 5:
							var anther := style+ray(k*TAU/5.)*.006
							meadow.rod(st,style-facing*.018,anther,.002,.0036,Color("#f4bf56"))
					"Ixora":
						var petals:=meadow.surface()
						var head_index:=flowers.size()
						for k in 17:
							var r := sqrt(float(k)/17.)
							var star := tip+ray(k*2.4)*.06*r+Vector3.UP*(.058-.024*r*r)
							meadow.rod(st,tip,star,.002,.0028,Color("#b74a31"))
							corolla(petals,star,Vector3.UP,4,.016,.0058,Color("#ef673e"))
							if k==0: flowers.append(star+Vector3.UP*.003)
						var cluster:=meadow.show_mesh(self,petals.commit(),"IxoraFlowers",35.)
						bed.fruiting_heads[head_index]={"perch":tip,"cluster":cluster}
					"Jasmine":
						for k in 3:
							var star := tip+ray(k*2.1)*.024+Vector3.UP*.019
							meadow.rod(st,tip,star,.002,.0024,LEAF)
							corolla(st,star,Vector3.UP,7,.026,.008,Color("#fff5dd"))
							if k==0: flowers.append(star+Vector3.UP*.003)

func corolla(st: SurfaceTool, center: Vector3, normal: Vector3, count: int, radius: float, width: float, color: Color) -> void:
	var axis := Vector3.RIGHT.slide(normal).normalized()
	for i in count:
		var out := axis.rotated(normal,i*TAU/count)
		var side := normal.cross(out)*width
		var mid := center+out*radius*.59+normal*radius*.19
		var tip := center+out*radius+normal*radius*.34
		meadow.triangle(st,center,mid-side,mid+side,color.darkened(.14))
		meadow.triangle(st,mid-side,tip-side*.46,mid+side,color)
		meadow.triangle(st,mid+side,tip-side*.46,tip+side*.46,color.lightened(.04))

func marigold(st: SurfaceTool, base: Vector3, flowers: PackedVector3Array, index: int) -> void:
	for i in 4:
		var out := ray(i*2.4+index)
		var top := base+out*.12+Vector3.UP*rng.randf_range(.23,.40)
		meadow.rod(st,base,top,.005,.0025,LEAF)
		for j in 4:
			var start := base.lerp(top,.24+.14*j)
			var end := start+ray(j*2.4)*.094+Vector3.UP*.022
			meadow.rod(st,start,end,.0018,.001,LEAF)
			foliage(st,start,end,7,.036,Color("#59793b"))
		for ring in 3:
			var tint := Color("#ef9728") if index%3 else Color("#ffc446")
			corolla(st,top+Vector3.UP*ring*.009,Vector3.UP,12-ring*2,.042-ring*.011,.010-ring*.001,tint.lightened(ring*.09))
		flowers.append(top+Vector3.UP*.023)
