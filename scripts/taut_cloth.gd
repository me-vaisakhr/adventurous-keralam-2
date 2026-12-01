extends RefCounted
# Small-displacement membrane under tension. Edge, window and bow pins are fixed.
# This models taut fabric response, not folding, contact, tearing or loose cloth.
const NX := 9
const NY := 13
const COUNT := NX*NY
const STEP := 1.0/120.0
var offsets := PackedFloat32Array()
var velocity := PackedFloat32Array()
var next := PackedFloat32Array()
var pins := PackedByteArray()
var inv_dx2: float
var inv_dy2: float
var accumulator := 0.0

func _init(size := Vector2(1.5,1.8),window := Rect2(),bow_rows: Array = []) -> void:
	offsets.resize(COUNT)
	velocity.resize(COUNT)
	next.resize(COUNT)
	pins.resize(COUNT)
	inv_dx2 = pow((NX-1)/maxf(size.x,.3),2)
	inv_dy2 = pow((NY-1)/maxf(size.y,.3),2)
	for j in range(NY):
		for i in range(NX):
			var uv := Vector2(float(i)/(NX-1),float(j)/(NY-1))
			pins[j*NX+i] = int(i==0 or j==0 or i==NX-1 or j==NY-1 or j in bow_rows or (window.has_area() and window.grow(.04).has_point(uv)))

func advance(dt: float,pressure: float) -> void:
	accumulator = minf(accumulator+dt,.05)
	while accumulator>=STEP:
		accumulator -= STEP
		for j in range(NY):
			for i in range(NX):
				var k := j*NX+i
				if pins[k]:
					next[k] = 0
					velocity[k] = 0
					continue
				var lap := (offsets[k-1]+offsets[k+1]-2*offsets[k])*inv_dx2+(offsets[k-NX]+offsets[k+NX]-2*offsets[k])*inv_dy2
				velocity[k] += (20.0*lap-7.0*velocity[k]+pressure)*STEP
				next[k] = clampf(offsets[k]+velocity[k]*STEP,-.006,.006)
				if absf(next[k])>=.006: velocity[k] = 0
		var old := offsets
		offsets = next
		next = old

func peak() -> float:
	var result := 0.0
	for value in offsets: result = maxf(result,absf(value))
	return result
