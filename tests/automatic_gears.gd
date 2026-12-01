extends SceneTree
func _initialize() -> void:
 var box=load('res://scripts/automatic_gears.gd').new()
 var up=box.select(.016,'1',3300,6,1,'running','D')=='2'
 var held=box.select(.016,'2',1200,6,1,'running','D')=='2'
 box.cooldown=0
 var down=box.select(.016,'3',950,3,.6,'running','D')=='2'
 var neutral=box.select(.016,'2',2000,5,.5,'running','N')=='N'
 var reverse_blocked=box.select(.016,'2',2000,5,0,'running','R')=='2'
 var reverse=box.select(.016,'N',850,0,0,'running','R')=='R'
 print('AUTOMATIC_GEARS up=',up,' anti_hunt=',held,' down=',down,' neutral=',neutral,' reverse_interlock=',reverse_blocked,' reverse=',reverse)
 quit(0 if up and held and down and neutral and reverse_blocked and reverse else 1)
