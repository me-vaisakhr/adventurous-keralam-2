extends Node3D

const Habitat = preload("res://scripts/bird_habitat.gd")
const BirdModel = preload("res://scripts/bird_model.gd")
const Voice = preload("res://scripts/wild_bird_voice.gd")
# Population, cruising speed (m/s), wingbeats/s, typical time between calls (s).
const SPECIES := {
	"crow":[4,9.0,4.1,24.], "parrot":[3,12.,6.6,21.], "myna":[4,9.,5.4,19.],
	"kingfisher":[2,12.,7.2,38.], "woodpecker":[2,9.5,6.1,34.],
	"pigeon":[4,12.,6.3,28.], "kuyil":[2,9.,4.8,23.]
}
var game
var habitats:Dictionary
var birds:Array[Dictionary]=[]
var rng:=RandomNumberGenerator.new()
var sound_gap:=1.0
var think_cursor:=0
var squirrels: Node

func setup(village)->void:
	game=village
	rng.seed=hash([game.scenery.life.livestock_seed,"wild birds"])
	habitats=Habitat.sites(game)
	var lane := Vector3.ZERO
	for id:String in SPECIES:
		var options:Array=habitats.get(id,[]).duplicate()
		# A bird at a nearby suitable site is visible on the first village visit.
		options.sort_custom(func(a,b):return a.at.distance_squared_to(lane)<b.at.distance_squared_to(lane))
		for i in int(SPECIES[id][0]):
			options=options.filter(func(site):return available(site.at))
			if options.is_empty():break
			var index:=0 if i==0 else rng.randi_range(0,options.size()-1)
			var site:Dictionary=options.pop_at(index)
			var actor:=Node3D.new()
			actor.name=id.capitalize()+str(i+1)
			add_child(actor)
			actor.global_position=site.at
			var model:=BirdModel.new()
			actor.add_child(model)
			model.configure(id)
			for mesh in model.find_children("*","GeometryInstance3D",true,false):
				mesh.visibility_range_end=110.
			var heading:=rng.randf_range(-PI,PI)
			var facing:Vector3=site.get("facing",Vector3.ZERO)
			if Vector2(facing.x,facing.z).length_squared()>.001:heading=atan2(-facing.x,-facing.z)
			var bird:Dictionary={"id":id,"actor":actor,"model":model,"site":site,"goal":site,
				"heading":heading,"phase":rng.randf_range(0.,TAU),"time":0.,"motion":"rest",
				"wait":(rng.randf_range(.8,2.5) if id=="crow" and i==0 else rng.randf_range(3.,16.)),"call":rng.randf_range(1.5,18.),"previous":Vector3.INF}
			birds.append(bird)
			rest_pose(bird,0.)

# Called once after gardens and fruit-tree residents have populated the world.
func connect_food_sites(squirrel_territories: Node) -> void:
	squirrels=squirrel_territories
	# Habitat shares branch dictionaries with koels. Diet belongs to the parakeet.
	for i in habitats.parrot.size():
		var branch:Dictionary=habitats.parrot[i].duplicate()
		branch.canopy_fruit=true
		habitats.parrot[i]=branch
	for litter: Node3D in get_tree().get_nodes_in_group("garden_litter"):
		var ground_site:=Habitat.site(litter,Vector3(.084,.006,.05),"ground","House garden leaf litter")
		ground_site.food="worm"
		for species in ["crow","myna"]:
			habitats[species].append(ground_site)
	for fruit: Node3D in get_tree().get_nodes_in_group("garden_fruit"):
		var fruit_site:=Habitat.site(fruit,Vector3.ZERO,"branch","House garden ixora")
		fruit_site.food="fruit"
		habitats.parrot.append(fruit_site)

func food_ready(site:Dictionary)->bool:
	if site.get("food")=="worm":return site.support.get_meta("worms_available",false)
	if site.get("food")=="fruit":return site.support.get_meta("fruit_available",false)
	return true

func hungry(b:Dictionary)->bool:
	var elapsed:float=game.scenery.life.days-float(b.get("meal_time",-1.))
	return elapsed<0. or elapsed>=.035

func bark_key(site:Dictionary)->String:
	var at:Vector3=site.support.global_position
	return "woodpecker_bark_%d_%d"%[roundi(at.x*10.),roundi(at.z*10.)]

func bark_ready(site:Dictionary)->bool:
	var data:Dictionary=game.scenery.life.plant_changes.get(bark_key(site),{})
	var age:float=game.scenery.life.days-float(data.get("last_fed",-100.))
	return age<0. or age>=1.

func feed(b:Dictionary)->void:
	var site:Dictionary=b.site
	if b.get("fed",false) or not hungry(b):return
	if b.id=="woodpecker" and site.pose=="trunk":
		if bark_ready(site):
			game.scenery.life.plant_changes[bark_key(site)]={"last_fed":game.scenery.life.days}
			b.fed=true
			b.last_meal="bark insects"
			b.meal_time=game.scenery.life.days
		return
	if site.get("canopy_fruit",false):
		if squirrels.take_tree_fruit(site.support):
			b.fed=true
			b.last_meal="fruit"
			b.meal_time=game.scenery.life.days
		return
	if not site.has("food") or not food_ready(site):return
	var source:Node=site.support.get_parent()
	b.fed=source.take_worm(site.support) if site.food=="worm" else source.take_fruit(site.support)
	if b.fed:
		b.last_meal=site.food
		b.meal_time=game.scenery.life.days

func available(at:Vector3,owner:Dictionary={}) -> bool:
	if squirrels and squirrels.reserves_perch(at): return false
	for b in birds:
		if not owner.is_empty() and b.actor==owner.actor: continue
		if b.actor.global_position.distance_squared_to(at)<.85 or b.goal.at.distance_squared_to(at)<.85:
			return false
	return true

func rest_pose(b:Dictionary,dt:float)->void:
	var pitch:=0.
	var pulse:=maxf(0.,sin(float(b.phase)*1.45))
	if b.site.pose=="trunk":
		pitch=1.04-.25*pow(pulse,10.)
	elif b.site.get("food")=="fruit" or (b.site.get("canopy_fruit",false) and b.get("fed",false)):
		pitch=-.32*pow(pulse,5.)
	elif b.site.pose=="ground" and b.id in ["myna","pigeon","crow"]:
		pitch=-.22*pow(pulse,12.)
	var yaw:float=b.heading
	if b.site.pose!="trunk":yaw+=sin(float(b.phase)*.41)*.14
	b.actor.rotation=Vector3(pitch,yaw,0.)
	b.phase+=dt
	if dt==0.:b.model.pose(0.,b.phase)

func flight_point(b:Dictionary,t:float)->Vector3:
	var eased:=smoothstep(0.,1.,t)
	var at:Vector3=b.origin.lerp(b.goal.at,eased)
	if b.site.pose=="trunk":
		at-=Vector3(b.site.facing)*sin(PI*minf(t*2.,1.))*1.1
	if b.goal.pose=="trunk":
		at-=Vector3(b.goal.facing)*sin(PI*maxf(2.*t-1.,0.))*1.1
	at.y+=sin(PI*t)*b.lift
	return at

func clear_route(b:Dictionary)->bool:
	var space:=get_world_3d().direct_space_state
	var prev:Vector3=b.origin
	var steps:=clampi(ceili(prev.distance_to(b.goal.at)/2.5),5,32)
	for i in range(1,steps+1):
		var point:=flight_point(b,float(i)/steps)
		if i<steps and point.y<game.scenery.height_at(point.x,point.z)+.11:return false
		# The ray follows the centre of the body above its foot contact.
		var ray:=PhysicsRayQueryParameters3D.create(prev+Vector3.UP*.17,point+Vector3.UP*.17,3)
		var omit:Array[RID]=[]
		for endpoint:Dictionary in [b.site,b.goal]:
			if endpoint.pose!="trunk" or point.distance_squared_to(endpoint.at)>3.:continue
			var proxy:int=endpoint.support.get_meta("proxy",-1)
			if proxy>=0:omit.append(game.world_extension.colliders[proxy].get_rid())
		ray.exclude=omit
		if not space.intersect_ray(ray).is_empty():return false
		prev=point
	return true

func support_available(site:Dictionary)->bool:
	if not is_instance_valid(site.support) or site.support.has_meta("fallen"):return false
	# Garden detail is culled by camera distance. Its food remains in the world.
	return site.has("food") or site.support.is_visible_in_tree()

func depart(b:Dictionary,threat:bool,night:bool,observer:Vector3)->bool:
	var choices:Array=habitats[b.id]
	var ranked:Array=[]
	for site in choices:
		if not support_available(site) or not food_ready(site):continue
		if site.has("food") and (threat or night):continue
		site.at=site.support.to_global(site.local_at)
		var distance:float=b.actor.global_position.distance_to(site.at)
		if b.id=="woodpecker" and site.support==b.site.support:continue
		if distance<1. or distance>100. or not available(site.at,b):continue
		if night and site.pose=="ground":continue
		var score:=rng.randf()*10.-distance*.17
		var feeding_site:bool=site.has("food") or (site.get("canopy_fruit",false) and squirrels.tree_fruit_available(site.support))
		if b.id=="woodpecker" and site.pose=="trunk":feeding_site=bark_ready(site)
		if feeding_site and not threat and not night and hungry(b):
			score+=22.
		# Flights across a lane or between trees are visible beyond the roofline.
		if site.support==b.site.support and site.at.distance_squared_to(b.site.at)<36.:score-=9.
		if b.previous==site.at:score-=8.
		if threat:
			if site.at.distance_to(observer)<5.:continue
			score+=minf(12.,site.at.distance_to(observer))*.55
			if site.pose=="ground":score-=6.
		ranked.append([score,site,distance])
	ranked.sort_custom(func(a,c):return a[0]>c[0])
	b.origin=b.actor.global_position
	for choice in ranked.slice(0,6):
		b.goal=choice[1]
		var distance:float=choice[2]
		b.lift=clampf(distance*.16,1.15,7.) if not threat else clampf(distance*.24,1.8,9.)
		if not clear_route(b):
			b.lift+=3.0
			if not clear_route(b):continue
		b.previous=b.site.at
		b.duration=clampf(distance/float(SPECIES[b.id][1])+.42,.8,12.)
		b.start_rotation=b.actor.quaternion
		b.motion="flight"
		b.time=0.
		return true
	b.goal=b.site
	b.time=-1.5
	b.wait=rng.randf_range(2.,5.)
	return false

func fly(b:Dictionary,dt:float)->void:
	b.time+=dt
	var t:=minf(1.,b.time/b.duration)
	var point:=flight_point(b,t)
	var toward:=flight_point(b,minf(1.,t+.015))-flight_point(b,maxf(0.,t-.015))
	var flat:=Vector2(toward.x,toward.z)
	if flat.length_squared()>.000001:b.heading=atan2(-toward.x,-toward.z)
	var target:=Quaternion.from_euler(Vector3(clampf(atan2(toward.y,flat.length()),-.40,.46),b.heading,0.))
	b.actor.global_position=point
	b.actor.quaternion=b.start_rotation.slerp(target,smoothstep(0.,.17,t))
	b.phase+=TAU*float(SPECIES[b.id][2])*dt
	var spread:=smoothstep(0.,.075,t)*(1.-smoothstep(.87,1.,t))
	var phase:float=b.phase
	if b.id in ["crow","kuyil"] and b.duration>3. and t>.2 and t<.78:
		# Brief level-wing glides between bouts of powered flight.
		phase=lerpf(phase,roundf(phase/TAU)*TAU,smoothstep(.15,.85,sin(b.time*3.1)))
	b.model.pose(spread,phase)
	if t>=1.:
		b.site=b.goal
		b.fed=false
		b.motion="rest"
		b.time=0.
		var facing:Vector3=b.site.get("facing",Vector3.ZERO)
		if Vector2(facing.x,facing.z).length_squared()>.001:b.heading=atan2(-facing.x,-facing.z)
		b.wait=rng.randf_range(6.,20.) if b.id!="kingfisher" else rng.randf_range(16.,44.)
		rest_pose(b,0.)

func _physics_process(dt:float)->void:
	if birds.is_empty() or not game.adventure_ready:return
	if game.menu_open or game.adventure_hud.is_map_open() or not game.focused:return
	var driving:bool=game.policy.is_seated()
	var observer:Vector3=game.jeep.global_position if driving else game.walker.global_position
	var hour:float=game.weather.hour(game.scenery.life.days)
	var roost:bool=hour<5.4 or hour>18.8 or game.weather.rain>.70
	sound_gap-=dt
	think_cursor=(think_cursor+1)%birds.size()
	for i in birds.size():
		var b:=birds[i]
		var near:float=b.actor.global_position.distance_squared_to(observer)
		if b.motion=="flight":
			fly(b,dt)
			continue
		b.time+=dt
		b.wait-=dt
		b.call-=dt
		if near<75.*75.:rest_pose(b,dt)
		if i!=think_cursor:continue
		var supported:=support_available(b.site)
		if supported:
			b.site.at=b.site.support.to_global(b.site.local_at)
			b.actor.global_position=b.site.at
		var range_m:=6. if driving else 3.0
		var alarm:=near<range_m*range_m
		if supported and not alarm and not roost and b.time>=.8:feed(b)
		if not roost and sound_gap<=0. and b.call<=0. and near<70.*70.:
			if Voice.play(b.actor,b.id):sound_gap=rng.randf_range(.65,1.8)
			b.call=float(SPECIES[b.id][3])*rng.randf_range(.64,1.4)
		if b.wait<=0. and (not roost or b.site.pose=="ground") or (alarm or not supported) and b.time>.6:
			depart(b,alarm,roost,observer)
