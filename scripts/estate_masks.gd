extends RefCounted
## Baked FastNoise2 RGB channels are soil iron, dampness and vegetation cover.
const MASK_TEXTURE := preload("res://assets/terrain/estate_masks.png")
const ORIGIN := Vector2i(-75,326)
static var image:Image

static func mask_at_world(x:int,z:int)->Color:
	if image==null:
		image=MASK_TEXTURE.get_image()
	var point:=Vector2i(x,z)-ORIGIN
	if point.x<0 or point.y<0 or point.x>=image.get_width() or point.y>=image.get_height():
		return Color(0,0,0,0)
	return image.get_pixelv(point)

static func color_at_world(x:int,z:int)->Color:
	var mask:=mask_at_world(x,z)
	if mask.a==0:
		return Color(1,1,1,.5)
	var soil:=Color(.91,.86,.76).lerp(Color(.95,.68,.52),mask.r)
	soil=soil.lerp(Color(.71,.78,.60),mask.b*.68).darkened(mask.g*.24)
	soil.a=.5
	return soil

## Separate seeded stream keeps established village planting and wildlife unchanged.
static func grass_placements(chunk:Dictionary, poses:Array[Transform3D], colors:Array[Color])->void:
	var rng:=RandomNumberGenerator.new()
	rng.seed=5279
	for index in 6000:
		var x:=rng.randf_range(chunk.origin[0]+1,chunk.origin[0]+chunk.cells[0]-1)
		var z:=rng.randf_range(chunk.origin[1]+1,chunk.origin[1]+chunk.cells[1]-1)
		var ix:=floori(x)
		var iz:=floori(z)
		var density:=mask_at_world(ix,iz).b
		if rng.randf()>density or density<=0:continue
		if minf(mask_at_world(ix+1,iz).b,minf(mask_at_world(ix,iz+1).b,mask_at_world(ix+1,iz+1).b))<=0:continue
		var height:=preload("res://scripts/terrain_chunks.gd").height_at(x,z)
		var basis:=Basis(Vector3.UP,rng.randf()*TAU).scaled(Vector3.ONE*rng.randf_range(.7,1.3))
		poses.append(Transform3D(basis,Vector3(x,height,z)))
		colors.append(Color(.83,.74+density*.20,.69))
