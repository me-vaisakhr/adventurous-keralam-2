extends SceneTree

func _initialize()->void:
	var masks=load("res://scripts/estate_masks.gd")
	var chunk:Dictionary=JSON.parse_string(FileAccess.get_file_as_string("res://assets/terrain/chunks.json")).chunks[0]
	var occupied:=0
	var minimum:=1.
	var maximum:=0.
	for z in range(326,391):
		for x in range(-75,236):
			var index:=(z-326)*311+x+75
			var mask:Color=masks.mask_at_world(x,z)
			if mask.a==0 or (chunk.surfaceIds[index]!=0 and mask.b>0):
				printerr("Missing mask or occupied authored exclusion at ",Vector2i(x,z));quit(1);return
			if chunk.surfaceIds[index]!=0:occupied+=1
			minimum=minf(minimum,mask.r)
			maximum=maxf(maximum,mask.r)
	if occupied<100 or maximum-minimum<.4 or masks.mask_at_world(34,357).b>0:
		printerr("Baked channel variation or culvert override missing.");quit(1);return
	if masks.color_at_world(17,325)!=Color(1,1,1,.5):
		printerr("Mask extends past the pilot boundary.");quit(1);return
	var placements:Array[Transform3D]=[]
	var colors:Array[Color]=[]
	masks.grass_placements(chunk,placements,colors)
	if placements.size()<100 or placements.size()!=colors.size():quit(1);return
	var again:Array[Transform3D]=[]
	var again_colors:Array[Color]=[]
	masks.grass_placements(chunk,again,again_colors)
	if again!=placements or again_colors!=colors:quit(1);return
	for pose in placements:
		if not is_finite(pose.origin.y) or masks.mask_at_world(floori(pose.origin.x),floori(pose.origin.z)).b<=0:quit(1);return
	print("ESTATE_SCATTER_PASS repeatable_tufts=",placements.size())
	print("ESTATE_MASK_PASS grid=20215 protected=",occupied," iron_range=",minimum,"..",maximum)
	quit()
