extends SceneTree
const Behavior := preload("res://scripts/yard_animal_behavior.gd")
class Farm extends "res://scripts/scenery.gd":
	func _ready(): pass
	func _process(_dt): pass
var failures := 0

func check(ok: bool, label: String) -> void:
	if not ok:
		failures+=1
		push_error(label)
	else: print("PASS ",label)

func _initialize() -> void: call_deferred("run")

func run() -> void:
	var farm := Farm.new()
	farm.life.livestock_seed=5279
	root.add_child(farm)
	farm.make_home(1,Vector3(104,0,-27.1))
	var yard=farm.homes[1].get_node("HomesteadLivestock")
	yard.set_physics_process(false)
	yard.sheltered=false
	yard.weather_timer=10000.
	yard.sense_time=10000.
	var cat:Dictionary=yard.flock[2]
	var cow:Dictionary=yard.flock[0]
	var calf:Dictionary=yard.flock[1]
	var squirrel:=Node3D.new()
	yard.add_child(squirrel)
	squirrel.add_to_group("palm_squirrels")
	cat.body.rotation.y=0
	squirrel.position=cat.body.position+Vector3(1.6,1.7,.35)
	await physics_frame
	yard.notice(cat)
	for i in 6: yard.update_gaze(cat,.05)
	check(cat.mode=="track_squirrel" and cat.look_pitch>.15,"Cat looks up at a visible squirrel")
	var wall:=StaticBody3D.new()
	yard.add_child(wall)
	wall.position=cat.body.position+Vector3(.8,.8,.15)
	yard.collision_box(wall,Vector3.ZERO,Vector3(.4,2.,1.))
	await physics_frame
	await physics_frame
	for i in 28:
		if i%5==0: yard.notice(cat)
		yard._physics_process(.05)
	check(cat.mode!="track_squirrel","Occluded squirrel loses the cat's attention")
	wall.free()
	yard.animal("dog",Vector3(4.2,0,-4.2),Vector3(4.2,0,-4.2))
	var dog:Dictionary=yard.flock.back()
	squirrel.position=dog.body.position+Vector3(.60,0,0)
	squirrel.set_meta("disturbed_position",squirrel.global_position)
	squirrel.set_meta("disturbed_at",Time.get_ticks_msec()*.001)
	squirrel.set_meta("grounded",false)
	yard.notice(dog)
	check(dog.mode!="investigate_scent","Dog ignores a squirrel in a tree")
	squirrel.set_meta("grounded",true)
	yard.notice(dog)
	check(dog.mode=="investigate_scent","Dog approaches a recent ground disturbance")
	for i in 160:
		yard._physics_process(.05)
		if dog.mode=="sniffing": break
	check(dog.mode=="sniffing" and dog.player.current_animation=="sniff","Dog reaches and sniffs the marked spot")
	squirrel.free()
	farm.life.days=.875 # 13:00 on the village clock
	farm.rain_intensity=0.
	var hot:Dictionary={"id":"ox","walking":true,"walk_velocity":Vector2(1.,0.),"mode":"graze"}
	Behavior.needs(yard,hot,12.)
	farm.life.days=.625 # 07:00
	var cool:Dictionary={"id":"ox","walking":false,"mode":"idle"}
	Behavior.needs(yard,cool,12.)
	check(hot.thirst>cool.thirst and hot.fatigue>cool.fatigue,"Midday sun and exertion raise thirst and fatigue")
	cow.thirst=.95
	calf.body.position=Vector3(-2.7,0,-3.5)
	cow.body.position=Vector3(-.7,0,-2.9)
	cow.walking=false
	cow.alarm=0.
	yard.choose_activity(cow)
	check(cow.mode=="trough","Thirsty cow chooses the trough")
	var drank:=false
	for i in 500:
		yard._physics_process(.04)
		if float(cow.thirst)<.4: drank=true;break
	check(drank,"Cow walks to the trough, lowers her head and drinks")
	calf.mode="graze"
	calf.target=Vector3(-1.2,0,-3.8)
	check(Behavior.reserved(yard,cow,calf.target),"Calf's grazing claim excludes another bovine")
	cow.body.position=Vector3(0,0,-.15)
	cow.walking=false
	cow.thirst=0.
	cow.fatigue=.9
	yard.choose_activity(cow)
	check(cow.mode=="shade","Tired cow chooses the shed")
	cow.body.position=cow.bed
	for i in 75: yard._physics_process(.04)
	check(cow.mode=="resting_shade" and cow.fatigue<.85,"Cow lies down and recovers under the shed")
	farm.make_home(0,Vector3(40,0,-18.8))
	var coop=farm.homes[0].get_node("HomesteadLivestock")
	coop.set_physics_process(false)
	coop.sheltered=false
	coop.weather_timer=10000.
	coop.sense_time=10000.
	var rooster:Dictionary
	for hen in coop.flock:
		if hen.id=="rooster": rooster=hen
	var hen:Dictionary=coop.flock[0]
	coop.stimuli.assign([{"at":rooster.body.position+Vector3.RIGHT*4.,"horn":true,"vehicle":true,"speed":3.}])
	var return_to:Vector3=hen.body.position
	rooster.voice_wait=75.
	coop.notice(rooster)
	check(rooster.body.get_node_or_null("AlarmVoice")!=null,"Rooster alarm bypasses normal crow cooldown")
	check(hen.has("alarm_return") and hen.mode=="flee","Rooster alarm sends flock away from the threat")
	coop.stimuli.clear()
	var returned:=false
	for i in 1200:
		coop._physics_process(.04)
		if hen.mode=="alarm_return": returned=true
		if returned and not hen.walking: break
	check(returned and not hen.walking and coop.flat(hen.body.position-return_to).length()<.25 and hen.player.current_animation=="peck","Hen resumes foraging after returning")
	farm.free()
	# Advance untouched farm positions and sense ticks at the surveyed homesteads.
	var live := Farm.new()
	live.life.livestock_seed=5279
	root.add_child(live)
	for slot in [1,2]:
		var site=preload("res://scripts/test_world.gd").config().houses[slot]
		live.make_home(slot,Vector3(site[0],0,site[1]))
		var herd=live.homes[slot].get_node("HomesteadLivestock")
		herd.set_physics_process(false)
		var had_drink:Dictionary={}
		var seen_follow:=false
		for m in herd.flock:
			if m.id in Behavior.CATTLE: m.thirst=.93
		for i in 2500:
			herd._physics_process(.04)
			for m in herd.flock:
				if m.id not in Behavior.CATTLE: continue
				if m.mode=="drinking" and m.thirst<.55: had_drink[m.id]=true
				if m.id=="calf" and m.mode=="follow": seen_follow=true
			if had_drink.size()==(2 if slot==1 else 1) and (seen_follow or slot==2): break
		for species in (["cow","calf"] if slot==1 else ["ox"]):
			check(had_drink.has(species),"Surveyed yard "+str(slot)+" "+species+" reaches water and drinks")
		if slot==1: check(seen_follow,"Calf regroups with the cow between activities in its home yard")
	var ox_yard=live.homes[2].get_node("HomesteadLivestock")
	var ox:Dictionary=ox_yard.flock[0]
	ox.thirst=.81
	ox.fatigue=.47
	ox_yard.go(ox,Behavior.TROUGH,"trough",.50)
	ox_yard.weather_timer=0.
	live.rain_intensity=.85
	ox_yard._physics_process(.04)
	check(ox_yard.sheltered and ox.mode=="shelter","Heavy rain interrupts travel to water")
	var path := "/tmp/keralam-cattle-needs-%s.cfg" % OS.get_process_id()
	var old:Vector2=Vector2(ox.thirst,ox.fatigue)
	live.life.store(path)
	var reload_farm := Farm.new()
	reload_farm.life.restore(path)
	root.add_child(reload_farm)
	reload_farm.make_home(2,Vector3(72,0,-42.8))
	var restored:Dictionary=reload_farm.homes[2].get_node("HomesteadLivestock").flock[0]
	check(Vector2(restored.thirst,restored.fatigue).is_equal_approx(old),"Saved ox needs survive reopening its household")
	DirAccess.remove_absolute(path)
	reload_farm.free()
	live.free()
	await process_frame
	print("YARD_BEHAVIOR_FAILURES ",failures)
	quit(int(failures>0))
