extends SceneTree
const Life=preload("res://scripts/village_life.gd")
func _initialize():
	var life=Life.new()
	var start=life.days
	life.advance(120,true)
	assert(is_equal_approx(life.days,start+1.))
	var peak=life.moisture
	life.advance(48,false)
	assert(life.moisture<peak and life.moisture>.1)
	var where:=Vector2(35,0)
	var road={"surface":"laterite","width":4.,"points":[[35,0]]}
	var tar=life.wear[0]
	life.travel("laterite",25.,where)
	assert(life.wear[0]==tar and life.wear[1]>.19 and life.dirty)
	var path:="/tmp/monsoon-life-test-%s.cfg"%OS.get_process_id()
	life.next_month()
	life.store(path)
	var loaded=Life.new()
	loaded.restore(path)
	assert(loaded.livestock_seed==life.livestock_seed)
	assert(loaded.month()==life.month() and loaded.wear==life.wear and loaded.use_map.get_data()==life.use_map.get_data())
	loaded.maintain(1,road)
	assert(loaded.wear[1]<.04 and loaded.use_map.get_data().count(0)==Life.WIDTH*Life.HEIGHT)
	DirAccess.remove_absolute(path)
	print("LANDSCAPE_LIFE_PASS · time, rain, drying, wheel use, maintenance, save and reload")
	quit()
