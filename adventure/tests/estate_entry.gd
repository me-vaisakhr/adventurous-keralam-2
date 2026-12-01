extends SceneTree
func _initialize()->void:call_deferred("verify")
func verify()->void:
	var game=load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	var deadline:=Time.get_ticks_msec()+30000
	while (not game.adventure_ready or game.state.is_empty()) and Time.get_ticks_msec()<deadline:await process_frame
	var pilot:bool="--estate-pilot" in OS.get_cmdline_user_args()
	var yard=game.world_extension.estate_courtyard
	var native=game.world_extension.get_node_or_null("EstateTerrain3D")
	var ok:bool=game.adventure_ready and game.connected
	if pilot:
		ok=ok and is_instance_valid(yard) and is_instance_valid(native)
		if ok:
			ok=yard.herd.flock.size()==2 and yard.herd.maps.size()==2 and game.scenery.get_node("NorthernGround").visible==false
			ok=ok and yard.action(Vector3(32,13.6,370.3)).id=="estate-depot-gate"
			ok=ok and file_name(game.simulation_save_path())=="estate-pilot-jeep.json"
	else:
		ok=ok and yard==null and native==null and not game.scenery.has_node("NorthernGround")
		ok=ok and file_name(game.simulation_save_path())=="adventure-progress.json"
	print("ESTATE_ENTRY pilot=",pilot," connected=",game.connected," ready=",game.adventure_ready," ok=",ok)
	game.finish(int(not ok))
func file_name(path:String)->String:return path.get_file()
