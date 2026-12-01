extends RefCounted

# Surveyed yard corners relative to each existing front door; the workshop has a wide service entrance.
const LOTS=[
	[Vector2(-9,-13),Vector2(10,-13),Vector2(10,7),Vector2(-9,7)],
	[Vector2(-13,-17),Vector2(12,-17),Vector2(12,8),Vector2(-13,8)],
	[Vector2(-18,-20),Vector2(9,-20),Vector2(10,-7),Vector2(15,24),Vector2(-18,24)],
	[Vector2(-12,-15),Vector2(-6,-13),Vector2(6,-4),Vector2(11,8),Vector2(-12,8)],
	[Vector2(-10,-12),Vector2(11,-12),Vector2(11,9),Vector2(-10,9)],
	[Vector2(-10,-14),Vector2(9,-14),Vector2(9,2.7),Vector2(-10,2.7)],
	[Vector2(-9,-12),Vector2(10,-12),Vector2(10,8),Vector2(-9,8)],
	[Vector2(-7,-11),Vector2(9,-11),Vector2(9,6),Vector2(-7,6)]]

const World = preload("res://scripts/test_world.gd")
var gate_at := Vector3.ZERO
var leaf_length := 0.0
var gate_height := 0.0
var leaves: Array[StaticBody3D] = []
var proxy_ids: Array[int] = []
var panels:Array[Dictionary]=[]
var porch_caps:Array[Dictionary]=[]
var panel_mesh:MultiMesh
var panel_transforms:Array[Transform3D]=[]
var standing_damage:Dictionary={}
var swing: Tween
var initialized := false
var target_open := false
var published_angle := -2.0

func build(home,porch:float)->void:
	var origin:Vector3=home.front
	var stone:Material=home.scene.material(Color("#965f43"))
	var cap:Material=home.scene.material(Color("#85452f"))
	if home.slot!=0:
		var length:float=home.width*.31
		for side in [-1.,1.]:
			var pos:=origin+Vector3(side*(home.width*.5-length*.5-.15),.20,porch*.57)
			home.solid(Vector3(length,.40,.43),pos,stone)
			home.solid(Vector3(length+.08,.06,.50),pos+Vector3.UP*.22,cap)
			porch_caps.append({"at":pos+Vector3.UP*.25,"axis":Vector3.RIGHT,"fallen":false})
	if home.slot in [1,3]:
		var work:Vector3=home.floor_at+Vector3(-home.width*.5-1.07,0,-home.depth*.17)
		home.physical_box(Vector3(2.1,.13,3.15),work-Vector3.UP*.065,stone)
		home.roof(work+Vector3.UP*2.12,Vector2(2.32,3.35),.27)
		for end in [-1.,1.]:home.solid(Vector3(.13,2.12,.13),work+Vector3(-.95,1.06,end*1.42),home.timber)
		home.solid(Vector3(.70,.55,.92),work+Vector3(-.32,.275,-.87),stone)
		home.vessel(work+Vector3(-.32,.55,-.87),.28,.14,home.scene.material(Color("#5b5142")))
	var boundary:Array=LOTS[home.slot]
	var rng:=RandomNumberGenerator.new()
	rng.seed=1980+home.slot
	var masonry:Array[Transform3D]=[]
	var colors:Array[Color]=[]
	var brush:Array[Transform3D]=[]
	var wood_colors:Array[Color]=[]
	var thorn:bool=home.kind=="hut"
	var height:=1.65 if thorn else 2.42 if home.kind=="mana" else 1.48
	# Put the workshop driveway beside the building. The roadside setback in
	# front of its veranda is too shallow for a vehicle gate to swing there.
	var gate_x:=-6.8 if home.slot==5 else 0.
	var half_gate:=2.25 if home.slot==5 else 2.0
	var face:=boundary.size()-2
	for i in boundary.size():
		var a:Vector2=boundary[i]
		var b:Vector2=boundary[(i+1)%boundary.size()]
		var spans:Array=[[a,b]]
		if i==face:
			spans=[[a,Vector2(gate_x+half_gate,a.y)],[Vector2(gate_x-half_gate,a.y),b]]
		for span in spans:
			var start:Vector2=span[0]
			var end:Vector2=span[1]
			var count:=ceili(start.distance_to(end)/1.0)
			for j in count:
				var p:=start.lerp(end,(j+.5)/count)
				var x:=origin.x+p.x
				var z:=origin.z+p.y
				if World.road_clearance(x,z)<.8:continue
				var at:=Vector3(x,home.scene.height_at(x,z),z)
				var axis:=(end-start).normalized()
				var basis:=Basis(Vector3.UP,-atan2(axis.y,axis.x))
				var length:=start.distance_to(end)/count
				var first:=brush.size() if thorn else masonry.size()
				if thorn:
					thorn_panel(at,basis,length,height,rng,brush,wood_colors)
				else:
					stone_panel(at,basis,length,height,home.kind=="mana",rng,masonry,colors)
				var half:=Vector2(absf(axis.x),absf(axis.y))*length*.5+Vector2(.16,.16)
				var count_after:=brush.size() if thorn else masonry.size()
				panels.append({"at":at,"axis":basis.x,"first":first,"end":count_after,"proxy":home.scene.collision_obstacles.size(),"fallen":false})
				home.scene.register_proxy({"kind":"wall","brush":thorn,"box":{"minX":x-half.x,"maxX":x+half.x,"minZ":z-half.y,"maxZ":z+half.y},"minY":at.y-.12,"maxY":at.y+height},"home/%d/boundary"%home.slot,str(panels.size()-1))
	var mat:StandardMaterial3D=home.scene.material(Color.WHITE)
	mat.vertex_color_use_as_albedo=true
	if masonry.size():
		var unit:=BoxMesh.new()
		unit.size=Vector3.ONE
		var laterite:=ShaderMaterial.new()
		laterite.shader=preload("res://scripts/vettukallu.gdshader")
		if home.EstateArt.active(home):home.EstateArt.apply(home,laterite,"laterite")
		for i in colors.size():colors[i]=colors[i].srgb_to_linear()
		panel_transforms=masonry
		panel_mesh=home.scene.instances(unit,laterite,masonry,colors).multimesh
	if brush.size():
		var branch:=CylinderMesh.new()
		branch.bottom_radius=.5
		branch.top_radius=.24
		branch.height=1.
		branch.radial_segments=5
		branch.rings=0
		panel_transforms=brush
		panel_mesh=home.scene.instances(branch,mat,brush,wood_colors).multimesh
	var z:=origin.z+float(boundary[face].y)
	gate_at=Vector3(origin.x+gate_x,home.scene.height_at(origin.x+gate_x,z),z)
	build_gate(home,half_gate,height,stone)
	draw_approach(home, porch, gate_x)

func draw_approach(home, porch:float, gate_x:float)->void:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var end_z:=gate_at.z
	while end_z<gate_at.z+15. and World.road_clearance(gate_at.x,end_z)>.12:
		end_z+=.20
	var start:Vector3=home.front+Vector3(0,0,porch+.36)
	var steps:=maxi(1,ceili(end_z-start.z))
	for i in steps:
		for uv in [Vector2(-1,0),Vector2(-1,1),Vector2(1,1),Vector2(-1,0),Vector2(1,1),Vector2(1,0)]:
			var z:=lerpf(start.z,end_z,(i+uv.y)/steps)
			var along:=smoothstep(start.z,gate_at.z,z)
			var x:float=start.x+gate_x*along+uv.x*lerpf(.82,1.32,along)
			st.set_normal(Vector3.UP)
			st.add_vertex(Vector3(x,home.scene.height_at(x,z)+.036,z))
	var earth:Material=home.scene.material(Color("#925d3e"))
	earth.cull_mode=BaseMaterial3D.CULL_DISABLED
	if home.EstateArt.active(home):earth=home.EstateArt.surface(home,"compacted-soil")
	home.scene.mesh_node(st.commit(),earth)

func stone_panel(at:Vector3,basis:Basis,length:float,height:float,mana:bool,rng:RandomNumberGenerator,blocks:Array[Transform3D],colors:Array[Color])->void:
	# Recess the bedding behind the stone faces so daylight cannot pass through the joints.
	blocks.append(Transform3D(basis.scaled_local(Vector3(length+.012,height,.365)),at+Vector3.UP*(height*.5-.03)))
	colors.append(Color("#baaa8f"))
	var courses:=8 if mana else 5
	var course_height:=height/courses
	for row in courses:
		var split:=rng.randf_range(.34,.65)
		var cuts: Array=[0.,split,1.] if row%2==0 else [0.,1.]
		for i in range(cuts.size()-1):
			var centre:Vector3=at+basis.x*((cuts[i]+cuts[i+1])*.5-.5)*length+Vector3.UP*((row+.5)*course_height-.025)
			var depth:=.45-row*.008+rng.randf_range(-.025,.04)
			var block:=basis*Basis(Vector3.BACK,rng.randf_range(-.016,.016))
			blocks.append(Transform3D(block.scaled_local(Vector3((cuts[i+1]-cuts[i])*length-.021,course_height-.020,depth)),centre))
			colors.append(Color("#ae5537").lerp(Color("#673626"),rng.randf_range(.05,.86)))
	var cap:=at+Vector3.UP*height
	blocks.append(Transform3D(basis.scaled_local(Vector3(length-.009,.092,.49)),cap))
	colors.append(Color("#6e5847").lerp(Color("#5f6347"),rng.randf_range(0.,.68)))

func branch_piece(base:Vector3,tip:Vector3,diameter:float,color:Color,brush:Array[Transform3D],colors:Array[Color])->void:
	var axis:=tip-base
	var basis:=Basis(Quaternion(Vector3.UP,axis.normalized()))
	brush.append(Transform3D(basis.scaled_local(Vector3(diameter,axis.length(),diameter)),(base+tip)*.5))
	colors.append(color)

func thorn_panel(at:Vector3,basis:Basis,length:float,height:float,rng:RandomNumberGenerator,brush:Array[Transform3D],colors:Array[Color])->void:
	var bark:=Color("#594638")
	var dry:=Color("#a18f6f")
	var stake:=at-basis.x*length*.45
	branch_piece(stake,stake+Vector3.UP*(height+.13)+basis.z*.075,.12,bark,brush,colors)
	for layer in 6:
		var y:=(layer+.63)*height/6.
		var a:=at-basis.x*(length*.5+.025)+Vector3.UP*y+basis.z*(.077 if layer%2==0 else -.077)
		var mid:=at+Vector3.UP*(y+rng.randf_range(-.09,.09))-basis.z*(.095 if layer%2==0 else -.095)
		var b:=at+basis.x*(length*.5+.025)+Vector3.UP*y+basis.z*(.077 if layer%2==0 else -.077)
		var hue:=bark.lerp(dry,rng.randf_range(.1,.76))
		branch_piece(a,mid,.056,hue,brush,colors)
		branch_piece(mid,b,.051,hue,brush,colors)
	for k in 6:
		var foot:=at+basis.x*rng.randf_range(-.45,.45)+basis.z*rng.randf_range(-.10,.10)
		var tip:=foot+Vector3.UP*rng.randf_range(height*.78,height*1.16)+basis.x*rng.randf_range(-.64,.64)
		var hue:=bark.lerp(dry,rng.randf_range(.10,.67))
		branch_piece(foot,tip,.043,hue,brush,colors)
		for j in 3:
			var fork:=foot.lerp(tip,rng.randf_range(.26,.87))
			var end:=fork+Vector3.UP*rng.randf_range(.13,.33)+basis.x*rng.randf_range(-.27,.27)+basis.z*rng.randf_range(-.13,.13)
			branch_piece(fork,end,.024,hue,brush,colors)

func gate_board(leaf:Node3D,at:Vector3,size:Vector3,mat:Material)->MeshInstance3D:
	var mesh:=BoxMesh.new()
	mesh.size=size
	var board:=MeshInstance3D.new()
	board.mesh=mesh
	board.material_override=mat
	leaf.add_child(board)
	board.position=at
	return board

func build_gate(home,half_gate:float,height:float,stone:Material)->void:
	var mana:bool=home.kind=="mana"
	var iron:Material=home.scene.material(Color("#474843"),.78,.38)
	var post_width:=.45 if mana else .22
	leaf_length=half_gate-post_width*.5-.03
	gate_height=minf(height,1.95)
	for side:float in [-1.,1.]:
		var post:=gate_at+Vector3.RIGHT*(half_gate*side)
		post.y=home.scene.height_at(post.x,post.z)
		var post_height:=2.92 if mana else height+.18
		home.solid(Vector3(post_width,post_height,post_width+.08),post+Vector3.UP*post_height*.5,stone if mana else home.timber)
		var pivot:=StaticBody3D.new()
		home.add_child(pivot)
		pivot.position=Vector3(post.x-side*(post_width*.5+.014),maxf(gate_at.y,post.y)+.09,post.z)
		leaves.append(pivot)
		var mid:=-side*leaf_length*.5
		var mat:Material=iron if home.slot==5 else home.timber
		for fraction in [.16,.80]:
			gate_board(pivot,Vector3(mid,gate_height*fraction,0),Vector3(leaf_length,.095,.09),mat)
			gate_board(pivot,Vector3(-side*.12,gate_height*fraction,.065),Vector3(.25,.06,.035),iron)
		var spacing:=.22 if mana else .37
		var slats:=ceili(leaf_length/spacing)
		for n in range(slats+1):
			var x:float=-side*(.04+(leaf_length-.08)*n/slats)
			gate_board(pivot,Vector3(x,gate_height*.49,.047),Vector3(.12 if mana else .060,gate_height*.98,.062),mat)
		var rise:=gate_height*.62
		var brace:=gate_board(pivot,Vector3(mid,gate_height*.48,-.065),Vector3(Vector2(leaf_length,rise).length(),.07,.055),mat)
		brace.rotation.z=-side*atan2(rise,leaf_length)
		gate_board(pivot,Vector3(-side*(leaf_length-.12),gate_height*.62,.112),Vector3(.19,.052,.06),iron)
		var shape:=BoxShape3D.new()
		shape.size=Vector3(leaf_length,gate_height,.17)
		var collider:=CollisionShape3D.new()
		collider.shape=shape
		pivot.add_child(collider)
		collider.position=Vector3(mid,gate_height*.5,0)
		home.scene.animal_solids.append(collider)
		for segment in 3:
			proxy_ids.append(home.scene.collision_obstacles.size())
			home.scene.register_proxy({"kind":"wall","native_gate_leaf":true},"home/%d/gate"%home.slot,"%d/%d"%[leaves.size()-1,segment])
	if mana:
		home.roof(gate_at+Vector3.UP*2.92,Vector2(5.30,2.5),.52)
	refresh(home)

func set_pose(angle:float,home)->void:
	for i in leaves.size():
		var direction:=1. if i==0 else -1.
		var leaf:=leaves[i]
		leaf.rotation.y=angle*direction
	if absf(angle-published_angle)<.26 and angle>0.001 and angle<PI*.5-.001:return
	published_angle=angle
	for i in leaves.size():
		var direction:=1. if i==0 else -1.
		var leaf:=leaves[i]
		for j in 3:
			var a:=leaf.position+leaf.basis.x*direction*(leaf_length*j/3.)
			var b:=leaf.position+leaf.basis.x*direction*(leaf_length*(j+1)/3.)
			var proxy:Dictionary=home.scene.collision_obstacles[proxy_ids[i*3+j]]
			proxy.box={"minX":minf(a.x,b.x)-.08,"maxX":maxf(a.x,b.x)+.08,"minZ":minf(a.z,b.z)-.08,"maxZ":maxf(a.z,b.z)+.08}
			proxy.minY=leaf.position.y
			proxy.maxY=leaf.position.y+gate_height
	home.scene.gate_collisions_changed.emit()

func strike_boundary(home,point:Vector2,radius:float,strength:float)->void:
	if point.distance_squared_to(Vector2(home.front.x,home.front.z))>45.*45.:return
	for i in panels.size():
		var panel:=panels[i]
		if panel.fallen:continue
		var at:Vector3=panel.at
		if point.distance_squared_to(Vector2(at.x,at.z))>radius*radius:continue
		var resistance:=8. if home.kind=="mana" else 6.
		standing_damage[i]=float(standing_damage.get(i,0.))+strength*strength
		if standing_damage[i]<resistance*resistance:continue
		var saved:Dictionary=home.settings()
		var fallen:Array=saved.get("fallen_boundary",[])
		fallen.append(i)
		saved.fallen_boundary=fallen
		home.scene.life.home_changes[str(home.slot)]=saved
		fell_panel(home,i)

func fell_panel(home,i:int)->void:
	if i<0 or i>=panels.size() or panels[i].fallen:return
	var panel:=panels[i]
	panel.fallen=true
	var tilt:=Basis(panel.axis,PI*.49)
	for k in range(panel.first,panel.end):
		var rest:=panel_transforms[k]
		var position:Vector3=panel.at+tilt*(rest.origin-panel.at)
		position.y=maxf(position.y,panel.at.y+.05)
		panel_mesh.set_instance_transform(k,Transform3D(tilt*rest.basis,position))
	home.scene.collision_obstacles[panel.proxy].disabled=true
	home.scene.panel_broken.emit(panel.proxy)

func refresh(home)->void:
	for index in home.settings().get("fallen_boundary",[]):fell_panel(home,int(index))
	if leaves.is_empty():return
	var opened:bool=home.settings().get("yard_gate_open",home.slot==5)
	if initialized and target_open==opened:return
	target_open=opened
	var angle:=PI*.5 if opened else 0.
	if initialized:
		if swing and swing.is_valid():swing.kill()
		swing=home.create_tween().set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
		for leaf in leaves:leaf.set_meta(&"animal_swing",swing)
		swing.tween_method(set_pose.bind(home),leaves[0].rotation.y,angle,.8)
	else:
		set_pose(angle,home)
		initialized=true

func options(home,pos:Vector3)->Array:
	if not initialized:return []
	var d:=pos-gate_at
	var distance:=Vector2(d.x,d.z).length()
	for i in leaves.size():
		var direction:=1. if i==0 else -1.
		var latch:Vector3=leaves[i].position+leaves[i].basis.x*direction*(leaf_length-.12)
		distance=minf(distance,Vector2(pos.x-latch.x,pos.z-latch.z).length())
	if distance>1.85 or absf(d.y)>2.2:return []
	return [{"id":"home-%d-gate"%home.slot,"label":"Close yard gate" if target_open else "Open yard gate","reason":"","enabled":true,"distance":distance,"hint":"E · swing gate"}]

func use_gate(home,pos:Vector3)->String:
	if options(home,pos).is_empty():return ""
	if swing and swing.is_running():return "The gate is swinging."
	if preload("res://scripts/livestock_steering.gd").animal_in_swing(leaves):return "An animal is in the gateway."
	var d:=pos-gate_at
	if d.z<.3:
		for leaf in leaves:
			if Vector2(pos.x-leaf.position.x,d.z).length()<leaf_length+.26:
				return "Step clear of the swinging gate."
	var state:Dictionary=home.settings()
	state.yard_gate_open=not target_open
	home.scene.life.home_changes[str(home.slot)]=state
	refresh(home)
	home.get_tree().call_group("village_soundscape", "play_fixture", "gate", gate_at + Vector3.UP * .7)
	return "Opening yard gate." if target_open else "Closing yard gate."
