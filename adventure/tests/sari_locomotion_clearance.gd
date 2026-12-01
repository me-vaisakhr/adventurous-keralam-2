extends SceneTree

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var person = preload("res://adventure/playable_person.gd").new()
	root.add_child(person)
	person.select_meera(true)
	var failures := 0
	var corrected := 0
	var peak_residual := 0.0
	for height in [150, 190]:
		for weight in [45, 110]:
			person.fit_profile([55, weight, height, 100, 1, 0])
			for motion in ["Walk", "Jog"]:
				person.request_motion(motion)
				for frame in 24:
					person.phase = frame / 24.0
					person.blend_time = 2
					person.tick(0)
					person.lower_drape.refresh()
					var clearance = person.sari_clearance
					clearance.update()
					var before := Vector2(clearance.correction("l"), clearance.correction("r"))
					person.correct_sari_hands()
					var after := Vector2(clearance.correction("l"), clearance.correction("r"))
					peak_residual = maxf(peak_residual, maxf(after.x, after.y))
					for side in 2:
						if before[side] > .005 and after[side] < before[side]: corrected += 1
						if not after.is_finite() or after[side] > before[side] + .003: failures += 1
	# Fitted garments can clear an entire walking cycle. Exercise the solver
	# explicitly by moving a wrist just inside the standing hip surface.
	person.request_motion("Standing")
	person.tick(.5)
	person.lower_drape.refresh()
	var drape=person.lower_drape
	var rig: Skeleton3D=person.rig
	var contact: Vector3=drape.contact_surface(3,PI*.5)-Vector3.RIGHT*.018
	preload("res://humans/scripts/garment_clearance.gd").solve_arm(rig,"l",rig.to_local(drape.to_global(contact)))
	person.sari_clearance.update()
	var overlap: float=person.sari_clearance.correction("l")
	person.correct_sari_hands()
	if overlap>.005 and person.sari_clearance.correction("l")<overlap: corrected+=1
	print("SARI_HAND_SWEEP corrections=", corrected, " peak residual local m=", peak_residual, " regressions=", failures)
	quit(int(failures > 0 or corrected == 0 or peak_residual > .02))
