extends RefCounted

const CATTLE := ["cow","ox","calf"]
const TROUGH := Vector3(1.6,0,-2.9)

static func needs(yard, m: Dictionary, dt: float) -> void:
	if m.id not in CATTLE: return
	var hour := fposmod(yard.scenery.life.days*24.+16.,24.)
	var sun:float = maxf(0.,cos((hour-13.)*PI/8.))*(1.-clampf(yard.scenery.rain_intensity,0.,1.))
	var game: Node = yard.scenery.get_parent()
	if game and "weather" in game:
		sun *= 1.-.75*float(game.weather.cloud)
	var exertion := float(m.get("walk_velocity",Vector2.ZERO).length()) if m.walking else 0.
	m.thirst = minf(1.,float(m.get("thirst",.18))+dt*(.003+.007*sun+.006*exertion))
	if m.mode=="resting_shade" or yard.sheltered:
		m.fatigue = maxf(0.,float(m.get("fatigue",0.))-dt*.075)
	else:
		m.fatigue = minf(1.,float(m.get("fatigue",0.))+dt*(.007*sun+.008*exertion))

static func cattle_activity(yard, m: Dictionary) -> bool:
	if m.id not in CATTLE or yard.roadside: return false
	if float(m.get("thirst",0.))>=.64:
		for other in yard.flock:
			if other.body!=m.body and other.mode in ["trough","drinking"]: return false
		for dir in [Vector3.LEFT,Vector3.FORWARD,Vector3.RIGHT]:
			var width := .24 if dir==Vector3.FORWARD else .60
			var site: Vector3 = TROUGH+dir*(width+m.radius+.12)
			if yard.open_ground(m,site):
				yard.go(m,site,"trough",.55)
				return true
	if float(m.get("fatigue",0.))>=.54 and yard.open_ground(m,m.bed):
		yard.go(m,m.bed,"shade",.48)
		return true
	return false

static func reserved(yard, m: Dictionary, site: Vector3) -> bool:
	for other in yard.flock:
		if other.body!=m.body and other.mode in ["graze","feeding"]:
			if yard.flat(site-other.target).length()<float(m.radius)+float(other.radius)+.3: return true
	return false

static func pet_notice(yard, m: Dictionary) -> void:
	if m.id not in ["cat","dog"] or yard.sheltered or m.alarm>0. or m.mode in ["investigate_scent","sniffing"]: return
	var now := Time.get_ticks_msec()*.001
	for squirrel: Node3D in yard.get_tree().get_nodes_in_group(&"palm_squirrels"):
		if m.id=="cat":
			if not squirrel.is_visible_in_tree(): continue
			var at: Vector3 = yard.to_local(squirrel.global_position)
			if m.body.position.distance_squared_to(at)>7.5*7.5: continue
			# perceive adds .48 m to a ground target. Aim the ray at the animal here.
			if not yard.perceive(m,at-Vector3.UP*.48,7.5,false,.09): continue
			m.focus = at
			m.mode = "track_squirrel"
			m.walking = false
			m.timer = .95
			return
		var stamp := float(squirrel.get_meta("disturbed_at",-INF))
		if not squirrel.get_meta("grounded",false) or now-stamp>8. or stamp<=float(m.get("scent_stamp",-INF)): continue
		var spot: Vector3 = yard.flat(yard.to_local(squirrel.get_meta("disturbed_position",squirrel.global_position)))
		# A fresh scent can draw the dog a metre beyond its usual patrol stops.
		if yard.flat(spot-m.body.position).length()>5. or yard.flat(spot-yard.destination(m,spot)).length()>1.: continue
		if not yard.open_ground(m,spot): continue
		m.scent_stamp = stamp
		yard.go(m,spot,"investigate_scent",.72)
		return

static func sound_alarm(yard, rooster: Dictionary, source: Vector3) -> void:
	if float(rooster.get("alarm_cooldown",0.))>0.: return
	rooster.alarm_cooldown = 7.
	preload("res://scripts/animal_voice.gd").play(rooster.body,"rooster_alarm")
	for hen in yard.flock:
		if not hen.id.begins_with("hen_") or hen.body.position.distance_to(rooster.body.position)>7.: continue
		if not hen.has("alarm_return"): hen.alarm_return = hen.body.position
		yard.flee(hen,source)
		hen.alarm = 2.4

static func settle(yard, m: Dictionary, activity: String) -> bool:
	match activity:
		"trough":
			m.mode="drinking"
			m.focus=TROUGH
			m.timer=5.
			yard.pose(m,"graze")
		"shade":
			m.mode="resting_shade"
			m.timer=12.
			yard.begin_posture(m,"lie_down")
		"investigate_scent":
			m.mode="sniffing"
			m.timer=2.8
			yard.pose(m,"sniff")
		"alarm_return":
			m.timer=1.8
			yard.pose(m,"peck")
		_: return false
	return true
