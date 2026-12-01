extends SceneTree
## Import or export the editable Terrain3D estate after changing the source survey.
const Chunks=preload("res://scripts/terrain_chunks.gd")
const Native=preload("res://scripts/estate_terrain.gd")
const DIRECTORY="res://assets/terrain/authoring/regions"
const AUTHOR_SCENE="res://assets/terrain/authoring/estate.tscn"
const JSON_PATH="res://assets/terrain/chunks.json"

func _initialize()->void:call_deferred("convert")

func convert()->void:
	var args:=OS.get_cmdline_user_args()
	if args.size()<1 or args.size()>2 or not args[0] in ["--from-shared","--to-shared"]:
		push_error("Choose --from-shared to build Terrain3D regions or --to-shared to publish editor changes")
		quit(1)
		return
	var scene:=Node3D.new()
	root.add_child(scene)
	if args[0]=="--from-shared":
		var terrain=Native.install(scene,Chunks.all()[0])
		if not terrain:quit(1);return
		terrain.data.save_directory(DIRECTORY)
		var material_error:=ResourceSaver.save(terrain.material,"res://assets/terrain/authoring/estate_material.tres")
		var assets_error:=ResourceSaver.save(terrain.assets,"res://assets/terrain/authoring/estate_assets.res")
		print("Saved editable regions: ",terrain.data.get_region_count())
		quit(int(material_error!=OK or assets_error!=OK))
		return
	var terrain=load(AUTHOR_SCENE).instantiate()
	scene.add_child(terrain)
	var model:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(JSON_PATH))
	var c:Dictionary=model.chunks[0]
	for iz in range(int(c.cells[1])+1):
		for ix in range(int(c.cells[0])+1):
			var p:=Vector3(c.origin[0]+ix*c.spacing,0,c.origin[1]+iz*c.spacing)
			var h:float=terrain.data.get_height(p)
			var id:int=terrain.data.get_control_base_id(p)
			if not is_finite(h) or id<0 or id>=c.surfaceNames.size():
				push_error("Undefined height or surface at "+str(p))
				quit(1)
				return
			var i:=iz*(int(c.cells[0])+1)+ix
			if iz==0 and absf(h-float(c.heights[i]))>.001:
				push_error("Keep the surveyed village seam fixed at "+str(p))
				quit(1)
				return
			c.heights[i]=snappedf(h,.000001)
			c.surfaceIds[i]=id
	var destination:String=args[1] if args.size()==2 else JSON_PATH
	var tmp:=destination+".tmp"
	var output:=FileAccess.open(tmp,FileAccess.WRITE)
	if not output:quit(1);return
	output.store_line(JSON.stringify(model))
	output.close()
	var status:=DirAccess.rename_absolute(ProjectSettings.globalize_path(tmp),ProjectSettings.globalize_path(destination))
	print("Published edited estate grid: ",error_string(status))
	quit(int(status!=OK))
