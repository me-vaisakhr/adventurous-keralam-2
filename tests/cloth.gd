extends SceneTree
func _initialize() -> void:
	var Cloth = load('res://scripts/taut_cloth.gd')
	if Cloth==null:
		push_error('Tensioned cloth solver is missing')
		quit(1)
		return
	var cloth = Cloth.new(Vector2(1.5,1.8),Rect2(),[5])
	for i in range(240): cloth.advance(1.0/120.0,.45)
	var peak: float = cloth.peak()
	var pinned := true
	for j in range(cloth.NY):
		for i in range(cloth.NX):
			var k: int = j*cloth.NX+i
			if i==0 or j==0 or i==cloth.NX-1 or j==cloth.NY-1 or j==5:
				pinned = pinned and cloth.offsets[k]==0
	for i in range(1200): cloth.advance(1.0/120.0,0.0)
	var settled: float = cloth.peak()
	var ok: bool = peak>.00001 and peak<=.006 and pinned and settled<peak*.05
	print('CLOTH_CHECK deflects=',peak,' pinned=',pinned,' settled=',settled)
	if not ok: push_error('Cloth tension, pins or damping failed')
	quit(0 if ok else 1)
