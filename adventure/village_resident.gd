extends "res://humans/scripts/human_character.gd"

var blouse_colour: Color
var idle_offset: float
var grooming=preload("res://adventure/villager_grooming.gd").new()
var wrap: MeshInstance3D

func _ready() -> void:
	add_to_group("village_residents")
	var woman = preload("res://adventure/village_woman.gd").new()
	add_child(woman)
	woman.assemble(blouse_colour)
	woman.add_child(grooming)
	grooming.setup(woman.skeleton,true)
	for piece in grooming.pieces.values():piece.layers=1
	woman.model.find_child("HairLong",true,false).hide()
	player = build_player({"skeleton": woman.skeleton}, "configurable-female", ["Idle"])
	player.play("Idle")
	player.seek(idle_offset, true)
	wrap = preload("res://adventure/lower_drape.gd").new()
	add_child(wrap)
	wrap.attach(woman.skeleton,woman.model.find_child("HumanBody",true,false),woman.model.find_child("Neriyathu",true,false))
	var body := StaticBody3D.new()
	body.collision_layer = 1
	body.collision_mask = 0
	var collider := CollisionShape3D.new()
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.22
	capsule.height = 1.54
	collider.shape = capsule
	collider.position.y = 0.77
	body.add_child(collider)
	add_child(body)

var pose_elapsed:=0.
func _process(dt: float) -> void:
	pose_elapsed+=dt
	var cam:=get_viewport().get_camera_3d()
	if cam:
		var distance:=cam.global_position.distance_squared_to(global_position)
		var interval:=.30 if distance>900. or not cam.is_position_in_frustum(global_position+Vector3.UP) else .07 if distance>100. else .0
		if pose_elapsed<interval:return
	dt=pose_elapsed;pose_elapsed=0.
	player.advance(dt)
	wrap.refresh(dt)
	wrap.clear_idle_hands()

func configure_resident(values:Array,selected:bool)->void:
	var traits=preload("res://adventure/villager_profile.gd").traits(values,155.2)
	var woman=wrap.get_parent().get_child(0)
	grooming.apply(values[4],values[5],traits.maturity)
	preload("res://adventure/sari_profile.gd").apply(woman.model,values)
	wrap.fit_torso(woman.model.find_child("HumanBody",true,false))
	woman.scale=traits.scale
	wrap.scale=traits.scale
	var body=find_children("*","StaticBody3D",false,false)[0]
	var collider:CollisionShape3D=body.get_child(0)
	collider.shape.radius=.22*float(traits.scale.x)
	collider.shape.height=1.54*float(traits.scale.y)
	collider.position.y=collider.shape.height*.5
	collider.set_deferred("disabled",selected)
	visible=not selected
	set_process(not selected)
	player.speed_scale=traits.cadence
