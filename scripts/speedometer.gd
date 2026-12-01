extends Node2D
var speed := 0.0
var odometer := 88213.6
func reading(kmh: float, km: float) -> void:
	if absf(speed-kmh)<.24 and roundi(odometer*10.)==roundi(km*10.):return
	speed = kmh
	odometer = km
	(get_viewport() as SubViewport).render_target_update_mode=SubViewport.UPDATE_ONCE
	queue_redraw()
func _draw() -> void:
	var centre := Vector2(128,128)
	draw_circle(centre,124,Color('#9e9d91'))
	draw_circle(centre,115,Color('#161918'))
	var font := ThemeDB.fallback_font
	for i in range(25):
		var angle := deg_to_rad(135.0+i*270.0/24.0)
		var unit := Vector2(cos(angle),sin(angle))
		draw_line(centre+unit*94,centre+unit*108,Color('#dfdbbf'),3 if i%2==0 else 1)
		if i%4==0:
			var p := centre+unit*76+Vector2(-11,5)
			draw_string(font,p,str(i*5),HORIZONTAL_ALIGNMENT_LEFT,-1,17,Color('#dfdbbf'))
	draw_string(font,Vector2(103,94),'km/h',HORIZONTAL_ALIGNMENT_LEFT,-1,15,Color('#aaa68e'))
	draw_rect(Rect2(78,145,102,25),Color('#090c0b'))
	draw_string(font,Vector2(83,164),'%07.1f'%odometer,HORIZONTAL_ALIGNMENT_LEFT,-1,17,Color('#e8dec0'))
	var needle := deg_to_rad(135.0+clampf(speed/120.0,0,1)*270.0)
	draw_line(centre-Vector2(cos(needle),sin(needle))*13,centre+Vector2(cos(needle),sin(needle))*86,Color('#d05832'),4,true)
	draw_circle(centre,9,Color('#929387'))
