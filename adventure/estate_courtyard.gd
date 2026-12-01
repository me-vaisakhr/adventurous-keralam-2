extends Node3D
const Terrain=preload("res://scripts/test_world.gd")
const Herd=preload("res://adventure/estate_herd.gd")
var herd:Herd
var host
var leaves:Array[Node3D]=[]
var proxies:Array[Dictionary]=[]
var opened:=true
var swinging:=false

func setup(extension)->void:
	host=extension
	var mat:Material=host._palette.wood
	# The wall's ends physically trim the same entrance used by the baked portal.
	for side in [-1.,1.]:
		wall(Vector2(32+side*5.25,372),Vector2(5.5,.23),mat)
		wall(Vector2(32+side*8.05,378),Vector2(.22,12.),mat)
	wall(Vector2(32,384),Vector2(16.,.22),mat)
	opened=host._source.life.home_changes.get("estate-depot",{}).get("gate_open",true)
	for side in [-1.,1.]:
		var leaf:=AnimatableBody3D.new()
		leaf.sync_to_physics=false
		leaf.name="WestLeaf" if side<0 else "EastLeaf"
		add_child(leaf)
		leaf.position=Vector3(32+side*2.5,Terrain.height_at(32+side*2.5,372),372)
		var shape:=BoxShape3D.new()
		shape.size=Vector3(2.5,1.05,.13)
		var box:=CollisionShape3D.new()
		box.shape=shape
		box.position=Vector3(-side*1.25,.57,0)
		leaf.add_child(box)
		var visual:=MeshInstance3D.new()
		var mesh:=BoxMesh.new()
		mesh.size=shape.size
		visual.mesh=mesh
		visual.material_override=mat
		visual.position=box.position
		leaf.add_child(visual)
		leaves.append(leaf)
		host._source.animal_solids.append(box)
		leaf.rotation.y=side*PI/2 if opened else 0.
		var proxy:Dictionary={"kind":"wall","native_gate_leaf":true,"minY":leaf.position.y,"maxY":leaf.position.y+1.1}
		proxies.append(proxy)
		set_proxy(proxies.size()-1)
		host._source.register_proxy(proxy,"depot/gate",str(leaf.name))
	preload("res://adventure/physics_pilot/depot_loading_steps.gd").install(self,host,Vector3(26,Terrain.height_at(26,380),380))
	herd=Herd.new()
	herd.name="DepotHerd"
	add_child(herd)
	herd.setup(host._source)
	herd.set_open(opened)

func wall(at:Vector2,size:Vector2,mat:Material)->void:
	host._box(self,Vector3(size.x,1.05,size.y),Vector3(at.x,Terrain.height_at(at.x,at.y)+.52,at.y),mat)

func set_proxy(index:int)->void:
	var shape:CollisionShape3D=leaves[index].get_child(0)
	var a:Vector3=shape.to_global(Vector3(-1.25,0,0))
	var b:Vector3=shape.to_global(Vector3(1.25,0,0))
	proxies[index].box={"minX":minf(a.x,b.x)-.065,"maxX":maxf(a.x,b.x)+.065,"minZ":minf(a.z,b.z)-.065,"maxZ":maxf(a.z,b.z)+.065}

func action(at:Vector3)->Dictionary:
	if absf(at.z-372)>2.3 or absf(at.x-32)>3.6:return {}
	return {"id":"estate-depot-gate","label":"Close depot gate" if opened else "Open depot gate","enabled":not swinging,"reason":"The gate is moving." if swinging else "","distance":absf(at.z-372),"hint":"E · swing depot gate"}

func operate(at:Vector3)->String:
	if action(at).is_empty() or swinging:return ""
	var game=host._source.get_parent()
	for leaf in leaves:
		for actor in get_tree().get_nodes_in_group("village_animals"):
			if Vector2(actor.global_position.x-leaf.position.x,actor.global_position.z-372).length()<2.5+float(actor.get_meta("contact_radius")):return "An animal is in the gateway."
		if Vector2(at.x-leaf.position.x,at.z-372).length()<2.7 and at.z>=371.75:return "Step clear of the swinging gate."
		if game.jeep and Vector2(game.jeep.position.x-leaf.position.x,game.jeep.position.z-372).length()<4.4:return "Move the jeep clear of the gate."
	swinging=true
	herd.set_open(false)
	opened=not opened
	# Reserve the whole leaf sweep until the collision hulls reach their new pose.
	for i in leaves.size():
		var x:=leaves[i].position.x
		proxies[i].box={"minX":minf(x,32.)-.07,"maxX":maxf(x,32.)+.07,"minZ":371.93,"maxZ":374.57}
	host._source.gate_collisions_changed.emit()
	var tween:=create_tween().set_parallel(true)
	for i in leaves.size():tween.tween_property(leaves[i],"rotation:y",(-1 if i==0 else 1)*PI/2 if opened else 0.,.55)
	tween.chain().tween_callback(func():
		for i in leaves.size():set_proxy(i)
		swinging=false
		host._source.life.home_changes["estate-depot"]={"gate_open":opened}
		herd.set_open(opened)
		host._source.gate_collisions_changed.emit())
	return "Opening depot gate." if opened else "Closing depot gate."
