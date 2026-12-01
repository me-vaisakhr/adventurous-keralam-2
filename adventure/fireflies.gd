extends Node3D

const Paddy=preload("res://adventure/paddy_field.gd")
var glow:=ShaderMaterial.new()

func build(scenery)->void:
	glow.shader=preload("res://adventure/firefly.gdshader")
	var sprite:=QuadMesh.new()
	sprite.size=Vector2(.095,.095)
	sprite.material=glow
	var rng:=RandomNumberGenerator.new()
	rng.seed=198006
	for home in scenery.homes.values():
		var edge:Vector3=home.front+Vector3(-home.width*.5-2.3,0,1.)
		colony(scenery,edge,Vector2(1.1,2.6),sprite,rng)
	for z in range(20,116,12):
		var bank:=Paddy.field_point(Vector2(-30.3,z))
		colony(scenery,Vector3(bank.x,0,bank.y),Vector2(.65,3.2),sprite,rng)
	visible=false

func colony(scenery,centre:Vector3,spread:Vector2,sprite:Mesh,rng:RandomNumberGenerator)->void:
	var batch:=MultiMesh.new()
	batch.transform_format=MultiMesh.TRANSFORM_3D
	batch.use_custom_data=true
	batch.mesh=sprite
	batch.instance_count=rng.randi_range(8,17)
	var base_y:float=scenery.height_at(centre.x,centre.z)
	var bounds:=AABB()
	for i in batch.instance_count:
		var x:=rng.randf_range(-spread.x,spread.x)
		var z:=rng.randf_range(-spread.y,spread.y)
		var y:float=scenery.height_at(centre.x+x,centre.z+z)-base_y+rng.randf_range(.55,1.40)
		var offset:=Vector3(x,y,z)
		bounds=bounds.expand(offset)
		batch.set_instance_transform(i,Transform3D(Basis(),offset))
		batch.set_instance_custom_data(i,Color(rng.randf(),rng.randf(),rng.randf(),rng.randf()))
	batch.custom_aabb=bounds.grow(.9)
	var node:=MultiMeshInstance3D.new()
	node.multimesh=batch
	node.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	node.visibility_range_end=36.
	node.position=Vector3(centre.x,base_y,centre.z)
	add_child(node)

func update_activity(hour:float,rain:float,seconds:float)->void:
	var dark:=maxf(smoothstep(17.9,19.2,hour),1.-smoothstep(4.9,6.2,hour))
	var strength:=dark*(1.-smoothstep(.2,.72,rain))
	visible=strength>.008
	if visible:
		glow.set_shader_parameter("strength",strength)
		glow.set_shader_parameter("clock",seconds)
