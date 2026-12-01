extends RefCounted
## The independently posed wheels retain their authored hubs at the distant switch.
const FAR:PackedScene=preload("res://assets/estate_lod/jeep_exterior.res")
var near_model:Node3D
var far_model:Node3D
var simplified:=false

func setup(jeep:Node3D)->void:
	near_model=jeep.get_child(0)
	far_model=FAR.instantiate()
	jeep.add_child(far_model)
	far_model.hide()

func matches_parked_shape(state:Dictionary)->bool:
	var j:Dictionary=state.jeep
	var fitted:bool=state.paint=="blue" and state.doorsFitted and j.top=="curtains-up" and state.rearCurtainRolled and j.windscreen=="up"
	var closed:bool=not (state.bonnet or state.tailgate or state.doorLeft or state.doorRight or state.fuelCap)
	var parked:bool=j.engine=="stopped" and absf(j.speed)<.1 and not j.rolled
	var intact:bool=j.damage<=0. and j.broken.is_empty()
	return fitted and closed and parked and intact and state.job!="loaded" and not state.lights and not state.wiper and not state.wet

func update(jeep:Node3D,state:Dictionary,camera:Camera3D,on_foot:bool)->void:
	var distance_squared:=camera.global_position.distance_squared_to(jeep.global_position)
	var wanted:=on_foot and distance_squared>(38.*38. if simplified else 46.*46.) and matches_parked_shape(state)
	if wanted!=simplified:
		simplified=wanted
		near_model.visible=not wanted
		jeep.gear_visual.visible=not wanted
		far_model.visible=wanted
	if simplified:
		var model_from_world:=jeep.global_transform.affine_inverse()
		for part in far_model.get_children():
			part.transform=model_from_world*jeep.nodes[String(part.name)].global_transform
