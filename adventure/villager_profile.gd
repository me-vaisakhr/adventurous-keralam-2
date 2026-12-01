extends RefCounted

const DEFAULTS = {
	"Ravi": [32, 72, 174, 100, 0, 0],
	"Meera": [32, 62, 166, 100, 1, 0],
	"Devika": [48, 70, 160, 100, 2, 0],
	"Leela": [72, 61, 158, 100, 3, 0],
}
const FIELDS = [["Age",18,90," years"],["Weight",45,110," kg"],["Height",150,190," cm"],["Mobility",80,120,"%"]]
const PATH = "user://adventure-villagers.cfg"
var people: Dictionary = DEFAULTS.duplicate(true)
var active := "Ravi"

static func clean(values: Array) -> Array:
	var result := []
	for i in FIELDS.size():
		result.append(clampi(int(values[i]),FIELDS[i][1],FIELDS[i][2]))
	result.append(clampi(int(values[4]),0,4))
	result.append(clampi(int(values[5]),0,3))
	return result

static func traits(p: Array, native_height: float = 174.) -> Dictionary:
	var height := float(p[2])/native_height
	var build := clampf(pow(float(p[1])/72.*pow(174./float(p[2]),2.),.36),.81,1.22)
	var maturity := smoothstep(36.,90.,float(p[0]))
	var mobility := float(p[3])/100.
	var stride := clampf(1.-.19*maturity + .15*(mobility-1.),.78,1.04)
	var cadence := (1.-.10*maturity)*mobility
	return {"scale":Vector3(height*build,height,height*build),"stride":stride,"cadence":cadence,
		"walk":1.45*float(p[2])/174.*stride*cadence,"run":3.6*float(p[2])/174.*stride*cadence*(1.-.10*maturity),
		"action":clampf((1.-.23*maturity)*mobility,.62,1.2),"maturity":maturity}

func load_profiles(path:String=save_path()) -> void:
	var config := ConfigFile.new()
	if config.load(path)!=OK:return
	for id in DEFAULTS:
		var values = config.get_value("people",id,DEFAULTS[id])
		if values is Array and values.size()==6 and values.all(func(v):return v is int or v is float):
			people[id]=clean(values)
	var saved = config.get_value("game","active","Ravi")
	if saved in DEFAULTS:active=saved

func save_profiles(path:String=save_path()) -> Error:
	var config := ConfigFile.new()
	for id in people:config.set_value("people",id,people[id])
	config.set_value("game","active",active)
	var err := config.save(path+".tmp")
	if err!=OK:return err
	return DirAccess.rename_absolute(path+".tmp",path)

static func save_path()->String:
	return "user://estate-pilot-villagers.cfg" if preload("res://scripts/terrain_chunks.gd").enabled else PATH
