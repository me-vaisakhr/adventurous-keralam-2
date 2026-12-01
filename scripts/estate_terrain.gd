extends RefCounted

const Chunks=preload("res://scripts/terrain_chunks.gd")
const TILE=64

static func install(host:Node3D,chunk:Dictionary)->Node3D:
	if OS.has_feature("web"):return null
	if not ClassDB.class_exists("Terrain3D"):
		var status:=GDExtensionManager.load_extension("res://addons/terrain_3d/terrain.gdextension")
		if status!=GDExtensionManager.LOAD_STATUS_OK:return null
	var terrain=ClassDB.instantiate("Terrain3D")
	terrain.name="EstateTerrain3D"
	terrain.free_editor_textures=false
	terrain.vertex_spacing=1.
	host.add_child(terrain)
	terrain.region_size=TILE
	terrain.collision.mode=0
	terrain.material.world_background=0
	# Reuse the village soil detail for all three painted surfaces.
	var grain:=preload("res://assets/village/soil-grain.png").get_image()
	if grain.is_compressed():grain.decompress()
	grain.resize(256,256)
	var image:=Image.create_empty(256,256,false,Image.FORMAT_RGBA8)
	for z in 256:
		for x in 256:
			var level:=.68+.32*grain.get_pixel(x,z).r
			image.set_pixel(x,z,Color(level,level,level,1))
	image.generate_mipmaps()
	var detail:=ImageTexture.create_from_image(image)
	var palette=[Color("#707647"),Color("#975d3c"),Color("#644837")]
	for id in palette.size():
		var asset=ClassDB.instantiate("Terrain3DTextureAsset")
		asset.name=["Grass","Estate laterite","Drain earth"][id]
		asset.albedo_texture=detail
		asset.uv_scale=.45
		asset.albedo_color=palette[id]
		terrain.assets.set_texture_asset(id,asset)
	var util=ClassDB.instantiate("Terrain3DUtil")
	var hole:=Color(util.as_float(util.enc_hole(true)),0,0,1)
	var colors:Array[Color]=[]
	for id in palette.size():colors.append(Color(util.as_float(util.enc_base(id)),0,0,1))
	var xmin:=int(chunk.origin[0])
	var zmin:=int(chunk.origin[1])
	var xmax:=xmin+int(chunk.cells[0])
	var zmax:=zmin+int(chunk.cells[1])
	var x0:=floori(float(xmin)/TILE)*TILE
	var z0:=floori(float(zmin)/TILE)*TILE
	var width:=ceili(float(xmax-x0+1)/TILE)*TILE
	var depth:=ceili(float(zmax-z0+1)/TILE)*TILE
	var heights:=Image.create_empty(width,depth,false,Image.FORMAT_RF)
	var control:=Image.create_empty(width,depth,false,Image.FORMAT_RF)
	var tint:=Image.create_empty(width,depth,false,Image.FORMAT_RGBA8)
	control.fill(hole)
	tint.fill(Color(1,1,1,.5))
	var masks=load("res://scripts/estate_masks.gd") if ResourceLoader.exists("res://scripts/estate_masks.gd") else null
	for z in range(zmin,zmax+1):
		for x in range(xmin,xmax+1):
			var idx:=(z-zmin)*(xmax-xmin+1)+x-xmin
			heights.set_pixel(x-x0,z-z0,Color(chunk.heights[idx],0,0,1))
			control.set_pixel(x-x0,z-z0,colors[chunk.surfaceIds[idx]])
			if masks:tint.set_pixel(x-x0,z-z0,masks.color_at_world(x,z))
	var images:Array[Image]=[heights,control,tint]
	terrain.data.import_images(images,Vector3(x0,0,z0),0,1)
	util.free()
	if terrain.data.get_region_count()==0:
		terrain.queue_free()
		return null
	if Chunks.bank:
		# Clip fragment and depth writes on the exact ownership rectangle. Terrain3D
		# vertex holes would also remove triangles across the surveyed border.
		terrain.material.shader_override_enabled=true
		var shader:Shader=terrain.material.shader_override
		var fragment:="void fragment() {"
		if not shader or not shader.code.contains(fragment):
			terrain.queue_free()
			return null
		shader.code=shader.code.replace(fragment,fragment+"\n if(v_vertex.x>=34. && v_vertex.x<38. && v_vertex.z>=362. && v_vertex.z<366.){discard;}\n")
	return terrain
