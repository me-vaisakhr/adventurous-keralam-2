extends RefCounted
const MATERIALS={"laterite":.72,"limewash":1.45,"clay-tile":.78,"compacted-soil":1.16}
static func active(home)->bool:
	return home.slot==1 and preload("res://scripts/terrain_chunks.gd").enabled
static func apply(home,mat:ShaderMaterial,id:String)->ShaderMaterial:
	var root:="res://assets/estate-house/"+id
	mat.set_shader_parameter("pilot_surface",true)
	mat.set_shader_parameter("pilot_color",load(root+"_albedo.png"))
	mat.set_shader_parameter("pilot_normal",load(root+"_normal.png"))
	mat.set_shader_parameter("pilot_roughness",load(root+"_roughness.png"))
	mat.set_shader_parameter("metres_per_tile",MATERIALS[id])
	mat.set_shader_parameter("relief_strength",.042 if id=="limewash" else .095 if id=="clay-tile" else .14)
	mat.set_shader_parameter("wetness",home.scene.life.moisture)
	mat.set_meta("estate_material",id)
	home.estate_surfaces.append(mat)
	return mat
static func surface(home,id:String)->ShaderMaterial:
	var mat:=ShaderMaterial.new()
	mat.shader=preload("res://scripts/estate_surface.gdshader")
	mat.set_shader_parameter("soil",id=="compacted-soil")
	return apply(home,mat,id)

static func measure_textures()->bool:
	var held:Array[Texture2D]=[]
	for i in 12:await RenderingServer.frame_post_draw
	var before:=RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TEXTURE_MEM_USED)
	var allocated:=0
	for id in MATERIALS:
		for channel in ["albedo","normal","roughness"]:
			var tex:=load("res://assets/estate-house/%s_%s.png"%[id,channel]) as Texture2D
			if not tex:return false
			var im:=tex.get_image()
			if not im.has_mipmaps() or im.get_width()!=512:return false
			allocated+=im.get_data_size()
			held.append(tex)
	for i in 12:await RenderingServer.frame_post_draw
	var after:=RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TEXTURE_MEM_USED)
	print("ESTATE_TEXTURES editor=",OS.has_feature("editor")," textures=",held.size()," mip_payload_bytes=",allocated," metal_texture_delta_bytes=",after-before," total_after_bytes=",after)
	return allocated>0 and after>before
