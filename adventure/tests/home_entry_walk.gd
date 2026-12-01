extends SceneTree

func _initialize()->void:call_deferred("walk")

func walk()->void:
	var scenery=preload("res://scripts/scenery.gd").new()
	root.add_child(scenery)
	var world=preload("res://adventure/world_extension.gd").new()
	root.add_child(world)
	world.setup(scenery)
	var routes:Array=[]
	for home in scenery.homes.values():
		var gate:Vector3=home.yard.gate_at
		if not home.yard.target_open:home.yard.use_gate(home,gate+Vector3.BACK)
		var walker=preload("res://adventure/walker.gd").new()
		root.add_child(walker)
		walker.position=gate+Vector3(0,.1,1.0)
		var targets:Array=[Vector2(gate.x,gate.z-.7)]
		if home.slot==5:
			targets.append(Vector2(gate.x,gate.z-2.65))
			targets.append(Vector2(gate.x+2.7,gate.z-2.65))
			targets.append(Vector2(gate.x+2.7,gate.z-.75))
			targets.append(Vector2(home.front.x,gate.z-.75))
		targets.append(Vector2(home.front.x,home.front.z+1.20))
		targets.append(Vector2(home.front.x,home.front.z-.85))
		routes.append([home,walker,targets])
	for frame in 1600:
		await physics_frame
		if frame<60:continue
		var pending:=false
		for r in routes:
			var body=r[1]
			if r[2].is_empty():
				body.set_controls(Vector2.ZERO,0.,false)
				continue
			pending=true
			var delta:Vector2=r[2][0]-Vector2(body.position.x,body.position.z)
			if delta.length()<.10:
				if r[2].size()==2:
					r[0].use_fixture("home-%d-1"%r[0].slot,body.position)
				r[2].pop_front()
			body.set_controls(delta.normalized(),0.,false)
		if not pending:break
	var failed:=false
	for r in routes:
		print("Home ",r[0].slot," targets remaining ",r[2]," final position ",r[1].position)
		failed=failed or not r[2].is_empty()
	print("Gate-to-interior traversal ", "FAILED" if failed else "passed")
	quit(1 if failed else 0)
