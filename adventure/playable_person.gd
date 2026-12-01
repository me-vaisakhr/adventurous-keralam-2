extends "res://adventure/person_visual.gd"

var sari_clearance=preload("res://adventure/sari_clearance.gd").new()
var lower_drape: MeshInstance3D
var playing_meera := false
var wardrobe: Node3D
var ravi_first_person: MeshInstance3D
var meera_first_person: MeshInstance3D

func select_meera(selected: bool) -> void:
	if selected == playing_meera:
		return
	if wardrobe == null:
		_fit_meera()
	playing_meera = selected
	actor.visible = not selected
	cloth.visible = not selected
	wardrobe.visible = selected
	first_person_body = meera_first_person if selected else ravi_first_person

func _fit_meera() -> void:
	var woman = preload("res://adventure/village_woman.gd").new()
	add_child(woman)
	woman.assemble(Color("#883651"))
	wardrobe = Node3D.new()
	wardrobe.name = "Meera"
	add_child(wardrobe)
	# Keep one posing skeleton for movement, hand contacts and pedal placement.
	# Retain the garment's authored inverse binds and resolve each joint by name.
	for part in woman.model.find_children("*", "MeshInstance3D", true, false):
		if not part.visible:
			continue
		var bindings: Skin = part.skin.duplicate()
		for index in bindings.get_bind_count():
			var joint := bindings.get_bind_name(index)
			if joint == &"":
				joint = woman.skeleton.get_bone_name(bindings.get_bind_bone(index))
			bindings.set_bind_name(index, joint)
			bindings.set_bind_bone(index, rig.find_bone(joint))
		part.reparent(wardrobe)
		part.skeleton = part.get_path_to(rig)
		part.skin = bindings
		if part.name == &"HumanBody":
			part.name = "StudyBody"
			_mask_under_full_length_wrap(part)
		elif part.name == &"HairLong":
			part.name = "Hair"
	lower_drape = preload("res://adventure/lower_drape.gd").new()
	wardrobe.add_child(lower_drape)
	lower_drape.attach(rig,wardrobe.get_node("StudyBody"),wardrobe.get_node("Neriyathu"))
	sari_clearance.setup(lower_drape,wardrobe.get_node("Neriyathu"))
	woman.queue_free()
	ravi_first_person = first_person_body
	var ravi_actor := actor
	actor = wardrobe
	_make_first_person_body()
	meera_first_person = first_person_body
	actor = ravi_actor

## The full-length wrap always covers the thighs and shins. Use the same
## dressed body mesh in the world and cockpit, retaining each foot and ankle.
func _mask_under_full_length_wrap(body: MeshInstance3D) -> void:
	body.set_meta("torso_triangles", body.mesh.surface_get_arrays(0)[Mesh.ARRAY_INDEX])
	var covered_binds := {}
	var shin_planes := {}
	for bind in body.skin.get_bind_count():
		var bone_name := String(body.skin.get_bind_name(bind))
		if bone_name.begins_with("thigh_") or bone_name.begins_with("calf_"):
			covered_binds[bind] = true
		if bone_name in ["calf_l", "calf_r"]:
			var calf := rig.find_bone(bone_name)
			var foot := rig.find_bone("foot_" + bone_name.right(1))
			var rest := rig.get_bone_global_rest(calf)
			var shin := rest.affine_inverse() * rig.get_bone_global_rest(foot).origin
			# Keep the ankle continuous through the moving hem, in bind space.
			var plane := Plane(shin.normalized(), shin.length()*.64)
			shin_planes[bind] = body.skin.get_bind_pose(bind).affine_inverse() * plane
	var dressed := ArrayMesh.new()
	for surface in body.mesh.get_surface_count():
		var arrays := body.mesh.surface_get_arrays(surface)
		var bones: PackedInt32Array = arrays[Mesh.ARRAY_BONES]
		var weights: PackedFloat32Array = arrays[Mesh.ARRAY_WEIGHTS]
		var indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
		var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
		var influences := int(bones.size() / vertices.size())
		var hidden := PackedByteArray()
		hidden.resize(vertices.size())
		for vertex in vertices.size():
			var coverage := 0.0
			for influence in influences:
				var i := vertex * influences + influence
				if covered_binds.has(bones[i]):
					if shin_planes.has(bones[i]) and shin_planes[bones[i]].is_point_over(vertices[vertex]):
						continue
					coverage += weights[i]
			var v := vertices[vertex]
			var under_wrap := v.y<.917 and v.y>.62 and absf(v.x)<.24 and v.z<.22
			# The front tuck overlaps the wrap here even when the blouse lifts.
			var under_tuck := v.y<.965 and v.y>.86 and v.x>-.14 and v.x<.105 and v.z>.055
			hidden[vertex] = int(coverage > 0.72 or under_wrap or under_tuck)
		var visible_indices := PackedInt32Array()
		for i in range(0, indices.size(), 3):
			if hidden[indices[i]] and hidden[indices[i+1]] and hidden[indices[i+2]]:
				continue
			visible_indices.append(indices[i])
			visible_indices.append(indices[i+1])
			visible_indices.append(indices[i+2])
		if visible_indices.is_empty():
			continue
		arrays[Mesh.ARRAY_INDEX] = visible_indices
		dressed.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		dressed.surface_set_material(dressed.get_surface_count()-1, body.get_active_material(surface))
	body.mesh = dressed

var grooming := {}
var rest_statures := {}

func _stature_cm(body:MeshInstance3D)->float:
	var binds:Array[Transform3D]=[]
	for i in body.skin.get_bind_count():
		var joint:=body.skin.get_bind_bone(i)
		if joint<0:joint=rig.find_bone(body.skin.get_bind_name(i))
		binds.append(rig.transform*rig.get_bone_global_rest(joint)*body.skin.get_bind_pose(i))
	var data:=body.mesh.surface_get_arrays(0)
	var points:PackedVector3Array=data[Mesh.ARRAY_VERTEX]
	var bones:PackedInt32Array=data[Mesh.ARRAY_BONES]
	var weights:PackedFloat32Array=data[Mesh.ARRAY_WEIGHTS]
	var count:=int(bones.size()/points.size())
	var top:=-INF
	var bottom:=INF
	for i in points.size():
		var height:=0.
		for j in count:
			var offset:=i*count+j
			height+=(binds[bones[offset]]*points[i]).y*weights[offset]
		top=maxf(top,height);bottom=minf(bottom,height)
	return (top-bottom)*100.

var gait: Dictionary = {}
var body_scale := Vector3.ONE

var meera_style := true
const WALK_STEP_SCALE := .94

func fit_profile(values:Array, is_meera:bool=true) -> void:
	meera_style = is_meera
	gait=preload("res://adventure/villager_profile.gd").traits(values)
	var model:Node3D=wardrobe if playing_meera else actor
	if not grooming.has(model):
		var groom=preload("res://adventure/villager_grooming.gd").new()
		model.add_child(groom)
		groom.setup(rig,playing_meera)
		model.find_child("Hair",true,false).hide()
		grooming[model]=groom
	grooming[model].apply(values[4],values[5],gait.maturity)
	if not rest_statures.has(model):
		rest_statures[model]=_stature_cm(model.find_child("StudyBody",true,false))
	body_scale=preload("res://adventure/villager_profile.gd").traits(values,rest_statures[model]).scale
	if playing_meera:
		var last_build = wardrobe.get_meta("sari_build",2.)
		preload("res://adventure/sari_profile.gd").apply(wardrobe,values,is_meera)
		if last_build != wardrobe.get_meta("sari_build"):
			lower_drape.fit_torso(wardrobe.get_node("StudyBody"))
			sari_clearance.setup(lower_drape,wardrobe.get_node("Neriyathu"))
			meera_first_person.free()
			var original_actor := actor
			actor = wardrobe
			_make_first_person_body()
			meera_first_person = first_person_body
			actor = original_actor
	for node in [actor,cloth,wardrobe]:
		if is_instance_valid(node):node.scale=body_scale; node.position=Vector3.ZERO

func locomotion(speed:float,running:bool) -> void:
	if gait.is_empty():
		super.locomotion(speed,running)
		return
	var jog:bool=running and speed>float(gait.walk)*1.15
	var label:="Jog" if jog else "Walk" if speed>.12 else "Standing"
	request_motion(label)
	var authored_speed:=3.5 if jog else 1.4
	if playing_meera and meera_style and not jog: authored_speed *= WALK_STEP_SCALE
	rate=clampf(speed/(authored_speed*body_scale.y*float(gait.stride)),.4,1.65)

func _seek(label:String,at:float) -> void:
	super._seek(label,at)
	if playing_meera and label=="Standing":
		_relax_standing_arms()
	if label not in ["Walk","Jog"] or gait.is_empty() or not supported_base.has("Standing"):return
	var amount:=float(gait.stride)
	var personal_walk := playing_meera and meera_style and label=="Walk"
	if personal_walk: amount *= WALK_STEP_SCALE
	if is_equal_approx(amount,1.):return
	for i in rig.get_bone_count():
		var joint:=String(rig.get_bone_name(i))
		if joint.begins_with("thigh_") or joint.begins_with("upperarm_"):
			var neutral:Transform3D=supported_base.Standing[i]
			rig.set_bone_pose_rotation(i,neutral.basis.get_rotation_quaternion().slerp(rig.get_bone_pose_rotation(i),amount*.86 if personal_walk and joint.begins_with("upperarm_") else amount))
	rig.force_update_all_bone_transforms()

	if personal_walk:
		# Keep recorded foot lift and timing while bringing each step closer to the line of travel.
		for side in ["l","r"]:
			var hip := _point("thigh_"+side)
			var foot := _point("foot_"+side)
			var knee := _point("calf_"+side)
			foot.x = lerpf(foot.x,_point("pelvis").x,.12)
			Limb.solve(rig,"thigh_"+side,"calf_"+side,"foot_"+side,foot,knee+(knee-(hip+foot)*.5))
		rig.force_update_all_bone_transforms()

func _relax_standing_arms() -> void:
	for side in ["l","r"]:
		var outward := 1. if side=="l" else -1.
		var shoulder := _point("upperarm_"+side)
		var elbow := _point("lowerarm_"+side)
		var wrist := _point("hand_"+side)
		var length := shoulder.distance_to(elbow)+elbow.distance_to(wrist)
		var settle := sin(clock*1.36+outward*.48)
		var drop := Vector3(outward*.117,-1.,.11+.018*outward+.012*settle).normalized()
		var target := shoulder+drop*length*.985
		var pole := shoulder+Vector3(outward*.028,-.27,-.30)
		Limb.solve(rig,"upperarm_"+side,"lowerarm_"+side,"hand_"+side,target,pole)
		# Knuckles face out and the long axis of the hand follows the forearm.
		var orientation := Limb.frame(Vector3(-outward*.05,-1.,.09),Vector3(outward,0.,-.12))*Basis(hand_alignment[side])
		Limb.set_global_rotation(rig,rig.find_bone("hand_"+side),orientation)
		for i in fingers.GestureRelaxed:
			var joint := String(rig.get_bone_name(i))
			if not joint.ends_with("_"+side): continue
			var curl := .42
			if joint.begins_with("index"): curl=.30
			elif joint.begins_with("ring"): curl=.52
			elif joint.begins_with("pinky"): curl=.62
			elif joint.begins_with("thumb"): curl=.48
			var rest := rig.get_bone_rest(i).basis.get_rotation_quaternion()
			rig.set_bone_pose_rotation(i,rest.slerp(fingers.GestureRelaxed[i],curl+.025*settle))
	rig.force_update_all_bone_transforms()

func tick(dt:float) -> void:
	for node in [actor,cloth,wardrobe]:
		if is_instance_valid(node):node.position=Vector3.ZERO
	super.tick(dt)

func place_pelvis(goal:Vector3,weight:float=1.) -> void:
	if motion=="Chair":
		var pivot:=to_local(goal)
		for node in [actor,cloth,wardrobe]:
			if is_instance_valid(node):node.position=(Vector3.ONE-body_scale)*pivot*weight
	super.place_pelvis(goal,weight)

func sit_on_chair(seat:Vector3)->void:
	place_pelvis(seat+Vector3.UP*.105)
	for side in ["l","r"]:
		var foot:="foot_"+str(side)
		var ankle:=world_point(foot)
		ankle.y=seat.y-.45+.068*body_scale.y
		var knee:=world_point("calf_"+str(side))
		Limb.solve(rig,"thigh_"+str(side),"calf_"+str(side),foot,rig.to_local(ankle),rig.to_local(knee+global_basis.z*.3))
		var index:=rig.find_bone(foot)
		Limb.set_global_rotation(rig,index,rig.get_bone_global_rest(index).basis)
		rig.force_update_all_bone_transforms()
		var hip:=world_point("thigh_"+str(side))
		knee=world_point("calf_"+str(side))
		reach_hand(side,hip.lerp(knee,.65)+Vector3.UP*.075,Vector3.UP,(knee-hip).normalized(),1.,.2)
	fit_seated_cloth()

func _update_supported_waist() -> void:
	supported_cloth.update_waist(cloth.global_transform.affine_inverse()*rig.global_transform*_bone("spine_02"))

func correct_sari_hands(sample:Dictionary={}) -> void:
	var weights:Dictionary={}
	if not sample.is_empty():
		var free:=1.-smoothstep(.76,.94,float(sample.progress))
		for side in ["l","r"]:weights[side]=free
		for grip in sample.hands:weights[grip.side]*=1.-float(grip.weight)
	sari_clearance.apply(weights)
