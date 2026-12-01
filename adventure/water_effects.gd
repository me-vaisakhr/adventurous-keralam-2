extends Node3D

const BASE="res://adventure/assets/water-effects/"
var last_event:Dictionary={}
var active:Dictionary={}
var started:=0
var available:=false
static var assets:Dictionary={}

func _ready()->void:
	available=preload("res://scripts/terrain_chunks.gd").enabled and "--experimental-water-fx" in OS.get_cmdline_user_args() and "--legacy-water-fx" not in OS.get_cmdline_user_args() and ClassDB.class_exists("EffekseerEmitter3D")

func live_count()->int:return active.size()

func burst(kind:String,channel:String,event:int,pose:Transform3D,strength:float)->bool:
	if not available:return false
	if not assets.has(kind):
		var path:=BASE+kind+".efkefc"
		if not ResourceLoader.exists(path):available=false;return false
		assets[kind]=load(path)
	if assets[kind]==null:available=false;return false
	if event<=int(last_event.get(channel,-1)):return true
	last_event[channel]=event
	if active.size()>=20:return true
	var emitter=ClassDB.instantiate("EffekseerEmitter3D")
	emitter.autoplay=false
	emitter.effect=assets[kind]
	add_child(emitter)
	emitter.global_transform=Transform3D(pose.basis.scaled(Vector3.ONE*clampf(strength,.4,1.5)),pose.origin)
	var token:=str(channel)+"/"+str(event)
	active[token]=emitter
	emitter.finished.connect(func():release(token),CONNECT_ONE_SHOT)
	emitter.play()
	started+=1
	return true

func release(token:String)->void:
	var emitter=active.get(token)
	active.erase(token)
	if is_instance_valid(emitter):emitter.queue_free()

func stop_all()->void:
	for token in active.keys():
		var emitter=active[token]
		active.erase(token)
		if is_instance_valid(emitter):emitter.stop();emitter.queue_free()
