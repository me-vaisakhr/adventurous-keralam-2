extends MeshInstance3D
## Closed sections follow both legs from waist to ankle; the front border stays
## on the same part of the wrap as the knees separate or the hips fold.
const ROWS := 20
const COLS := 144
const FABRIC_ROWS := ROWS * 3
var rig: Skeleton3D
var joints := {}
var centres := PackedVector3Array()
var widths := PackedVector3Array()
var spans := PackedVector3Array()
var depths := PackedVector3Array()
var calf_sections := PackedVector4Array()
var hem_bias := 0.0
var stride_bias := 0.0
var knee_flex := Vector2.ZERO
var fabric := ShaderMaterial.new()

var blouse_rings: Array = []
var waistband := preload("res://adventure/sari_waist.gd").new()
const BODY_LEVELS := [.84,.77,.98,1.06,1.145,1.20]
var contours: Array = []
var panels: Array[ShaderMaterial] = []
var rim := PackedVector3Array()
var tail := PackedVector3Array()
# Angular limits of the diagonal panel, from the waist to the clavicle.
const FRONT_INNER := [-1.75,-1.71,-1.60,-1.26,-.60,-.03,.43,.73]
const FRONT_OUTER := [.82,.90,.99,1.07,1.09,1.04,.96,.93]
var shoulder_pins: Array = []
var rear_clearance := Vector3.ZERO
var shoulder_width := Vector3.ZERO
var panel_mesh: MeshInstance3D
var tuck := PackedVector3Array()

func attach(target: Skeleton3D, body: MeshInstance3D, panel: MeshInstance3D) -> void:
	rig = target
	panel_mesh = panel
	fit_torso(body)
	rim.resize(32)
	tail.resize(40)
	tuck.resize(37*13)
	for i in panel.mesh.get_surface_count():
		var material := ShaderMaterial.new()
		material.shader = preload("res://adventure/sari_panel.gdshader")
		panel.set_surface_override_material(i,material)
		panels.append(material)
	for side in ["l", "r"]:
		for joint in ["thigh_", "calf_", "foot_"]:
			joints[joint + side] = rig.find_bone(joint + side)
	fabric.shader = preload("res://adventure/lower_drape.gdshader")
	var vertices := PackedVector3Array()
	var uv := PackedVector2Array()
	var arrays := []
	calf_sections.resize(ROWS+1)
	spans.resize(ROWS+1); centres.resize(ROWS+1); widths.resize(ROWS+1); depths.resize(ROWS+1)
	var indices := PackedInt32Array()
	for row in FABRIC_ROWS + 1:
		for col in COLS + 1:
			vertices.append(Vector3.ZERO)
			uv.append(Vector2(float(col)/COLS,float(row)/FABRIC_ROWS))
			if row < FABRIC_ROWS and col < COLS:
				var a := row * (COLS + 1) + col
				indices.append_array(PackedInt32Array([a,a+1,a+COLS+2,a,a+COLS+2,a+COLS+1]))
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = vertices
	arrays[Mesh.ARRAY_TEX_UV] = uv
	arrays[Mesh.ARRAY_INDEX] = indices
	mesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	custom_aabb = AABB(Vector3(-1,-.4,-1),Vector3(2,2.5,2))
	material_override = fabric
	refresh()

func fit_torso(body: MeshInstance3D) -> void:
	waistband.fit(body,rig)
	contours.clear()
	for level in BODY_LEVELS:
		var ring := preload("res://adventure/sari_waist.gd").new()
		ring.fit(body,rig,level)
		contours.append(ring)

	blouse_rings.clear()
	var blouse: MeshInstance3D = body.get_parent().find_child("EverydayClothes",true,false)
	for level in [1.06,1.103,1.145,1.176,1.2,1.228]:
		var ring := preload("res://adventure/sari_waist.gd").new()
		ring.fit(blouse,rig,level)
		blouse_rings.append(ring)

	# Use the sewn edge on the posed shoulder for the first front row.
	shoulder_pins.clear()
	var a := panel_mesh.mesh.surface_get_arrays(0)
	var vertices: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var uv: PackedVector2Array = a[Mesh.ARRAY_TEX_UV]
	var weights: PackedFloat32Array = a[Mesh.ARRAY_WEIGHTS]
	var bones: PackedInt32Array = a[Mesh.ARRAY_BONES]
	var influences := int(weights.size()/vertices.size())
	for col in 13:
		var target := Vector2(col/12.,.5125)
		var closest := 0
		var error := INF
		for k in uv.size():
			var d := uv[k].distance_squared_to(target)
			if d<error: error=d;closest=k
		var pins := []
		for j in influences:
			var k := closest*influences+j
			if weights[k]<=.00001:continue
			var bind := bones[k]
			var joint := rig.find_bone(panel_mesh.skin.get_bind_name(bind))
			if joint<0:joint=panel_mesh.skin.get_bind_bone(bind)
			pins.append([joint,panel_mesh.skin.get_bind_pose(bind)*vertices[closest],weights[k]])
		shoulder_pins.append(pins)

func refresh(dt: float = 0.) -> void:
	var hips := PackedVector3Array()
	var knees := PackedVector3Array()
	var ankles := PackedVector3Array()
	var convert := global_transform.affine_inverse() * rig.global_transform
	for side in ["l", "r"]:
		hips.append(convert * rig.get_bone_global_pose(joints["thigh_"+side]).origin)
		knees.append(convert * rig.get_bone_global_pose(joints["calf_"+side]).origin)
		ankles.append(convert * rig.get_bone_global_pose(joints["foot_"+side]).origin)
	var hip := (hips[0]+hips[1])*.5
	var knee := (knees[0]+knees[1])*.5
	var ankle := (ankles[0]+ankles[1])*.5
	# Opposite knees can be in entirely different phases on the running board.
	for i in 2:
		var thigh := (knees[i]-hips[i]).normalized()
		var shin := (ankles[i]-knees[i]).normalized()
		knee_flex[i] = smoothstep(.10, 1.20, 1.0-thigh.dot(shin))
	fabric.set_shader_parameter("knee_flex", knee_flex)
	var pelvis:=rig.find_bone("pelvis")
	var torso:=convert.basis*(rig.get_bone_global_pose(pelvis)*rig.get_bone_global_rest(pelvis).affine_inverse()).basis
	var up:=torso.y.normalized()
	var leg_lead := clampf((ankles[0]-ankles[1]).dot(torso.z.normalized())/.58,-1.,1.)
	stride_bias = lerpf(stride_bias,leg_lead,1.-exp(-16.*dt)) if dt>0. else leg_lead
	hem_bias = lerpf(hem_bias,stride_bias,1.-exp(-7.*dt)) if dt>0. else stride_bias
	fabric.set_shader_parameter("hem_bias",hem_bias)
	fabric.set_shader_parameter("stride_bias",stride_bias)
	for contour in contours: contour.update(rig,convert)
	var hip_width: float = contours[1].at(PI*.5).distance_to(contours[1].at(-PI*.5))
	var freedom := maxf(maxf(knee_flex.x,knee_flex.y),absf(stride_bias))
	for row in ROWS + 1:
		var t := float(row)/ROWS
		# Round the turn from thigh to shin over a band of fabric instead of
		# hinging the entire circumference at a single row through both knees.
		var past_knee := maxf(t-.57,0.)
		if absf(t-.57)<.095:
			past_knee = pow(t-.475,2)/.38
		var upper := clampf((t-.13-past_knee)/.44,0,1)
		var lower := clampf(past_knee/.43,0,1)*lerpf(.99,.81,maxf(knee_flex.x,knee_flex.y))
		var centre := hip.lerp(knee,upper).lerp(ankle,lower) + up*.135*(1.-smoothstep(0,.17,t))
		centre -= up*.017*smoothstep(.85,1.,t)*(1.-maxf(knee_flex.x,knee_flex.y))
		var spread := ((hips[0]-hips[1]).lerp(knees[0]-knees[1],upper)).lerp(ankles[0]-ankles[1],lower)*.5
		var axis := (-up).lerp((knee-hip).normalized(),smoothstep(.04,.26,t)).lerp((ankle-knee).normalized(),smoothstep(.45,.69,t)).normalized()
		var right := torso.x.normalized().lerp(Vector3.RIGHT,smoothstep(.02,.28,t)).slide(axis).normalized()
		var front := axis.cross(right).normalized()
		var radius := .104 + .035*sin(PI*minf(t/.65,1.)) + .022*t
		centres[row] = centre
		# Hang the side panels from the fitted hip. Make room for an angled
		# leg during a step without carrying that extra width into standing.
		var hanging_width := hip_width*.5*lerpf(.98,1.06,smoothstep(.55,1.,t))
		var leg_margin := lerpf(.080,.052,smoothstep(.35,.75,t))
		var side_room := maxf(leg_margin,hanging_width-absf(spread.dot(right)))
		widths[row] = right*lerpf(side_room,radius,smoothstep(.12,.85,freedom))
		spans[row] = spread
		depths[row] = front*(radius+.027)
		# Fit the back of the moving shin at this cross-section. The higher
		# ankle can sit well behind the mean centre of the two legs.
		var section := Vector4.ZERO
		for leg in 2:
			var shin := ankles[leg]-knees[leg]
			var fraction := clampf((centre-knees[leg]).dot(axis)/maxf(.01,shin.dot(axis)),0.,1.)
			var leg_offset := knees[leg]+shin*fraction-centre
			section[leg*2]=leg_offset.dot(right)
			section[leg*2+1]=leg_offset.dot(front)
		calf_sections[row]=section
	fabric.set_shader_parameter("calf_sections",calf_sections)
	fabric.set_shader_parameter("spans",spans)
	waistband.update(rig,convert)
	for ring in blouse_rings: ring.update(rig,convert)
	for i in rim.size():
		var angle := TAU*i/rim.size()
		# A single turn around the natural waist, gently rising to the tuck.
		var rise := .39-.35*sin(angle)
		rim[i]=waistband.points[i].lerp(contours[2].points[i],rise)
	fabric.set_shader_parameter("waist",rim)
	fabric.set_shader_parameter("hip",contours[0].points)
	fabric.set_shader_parameter("seat",contours[1].points)
	fabric.set_shader_parameter("centres", centres)
	fabric.set_shader_parameter("widths", widths)
	fabric.set_shader_parameter("depths", depths)
	update_panel()

func update_panel() -> void:
	# Hang the rear breadth from the shoulder. Interpolate the two long
	# selvedges past the hollow of the back; keep them outside the hip.
	var right := (waistband.at(PI*.5)-waistband.at(-PI*.5)).normalized()
	var back := (waistband.at(PI)-waistband.at(0.)).normalized()
	var middle := (waistband.at(PI*.5)+waistband.at(-PI*.5))*.5
	var half_width := middle.distance_to(waistband.at(PI*.5))
	for col in 5:
		var x := col/4.
		var angle := lerpf(3.08,2.08,x)
		var target_x := half_width*lerpf(.03,.99,x)
		for r in 8:
			var p: Vector3
			if r<=4:
				var row := roundi((4-r)*3.5)
				p=contact_surface(row,angle)
			else:
				p=contours[r-3].at(angle)
			var align := 1.-smoothstep(.27,.65,absf(knee_flex.x)+absf(knee_flex.y)) if r<4 else 1.
			p+=right*(target_x-(p-middle).dot(right))*align
			var rear_edge: Vector3 = contact_surface(roundi((4-r)*3.5),PI) if r<=4 else contours[r-3].at(PI)
			var clearance := maxf(0.,(rear_edge-p).dot(back))
			var free_tail := 1.-smoothstep(5.,8.,float(r))
			p+=back*(.017+free_tail*clearance+.007*cos(x*TAU*2.))
			tail[r*5+col]=to_global(p)
	# One breadth from the shoulder to the hem. Below the tuck its outer
	# edge runs diagonally across the front pleats of the lower wrap.
	for row in 37:
		var height := row/3.
		var upper := clampf(height-5.,0.,7.)
		var j := mini(6,int(upper))
		var f := upper-j
		for col in 13:
			var x := col/12.
			var angle: float
			var p: Vector3
			if height < 5.:
				var t := (5.-height)/20.
				angle = lerpf(FRONT_INNER[0]+.5*t,.82-1.68*t,x)
				var section := 5.-height
				var lo := int(section)
				p = contact_surface(lo,angle).lerp(contact_surface(lo+1,angle),section-lo)
			else:
				angle = lerpf(lerpf(FRONT_INNER[j],FRONT_INNER[j+1],f),lerpf(FRONT_OUTER[j],FRONT_OUTER[j+1],f),x)
				p = _front_section(j,angle).lerp(_front_section(j+1,angle),f)
			var radial := (right*sin(angle)-back*cos(angle)).normalized()
			# Bias-cut folds descend from the shoulder toward the opposite hip.
			var bias := height*.37-x*1.36+.14*sin(PI*x)
			var ridge := .5+.5*cos(TAU*bias)
			var fold := ridge*ridge*smoothstep(.0,2.,height)
			var clearance := lerpf(.009,.019,smoothstep(4.,7.,height))
			p += radial*(clearance+.006*fold)
			tuck[row*13+col]=to_global(p)
	shoulder_width = global_basis*right*.012
	rear_clearance = global_basis*back*.022
	for col in 13:
		var shoulder := Vector3.ZERO
		for pin in shoulder_pins[col]:
			shoulder += (rig.get_bone_global_pose(pin[0])*Vector3(pin[1]))*float(pin[2])
		shoulder = rig.to_global(shoulder)+shoulder_width*(col/12.-.5)
		var from: Vector3 = tuck[30*13+col]
		var tangent := (from-tuck[28*13+col])*3.
		for r in range(31,37):
			var t := (r-30)/6.
			var tip := (shoulder-from)*.75
			tuck[r*13+col]=from*(2.*t*t*t-3.*t*t+1.)+tangent*(t*t*t-2.*t*t+t)+shoulder*(-2.*t*t*t+3.*t*t)+tip*(t*t*t-t*t)
	for material in panels:
		material.set_shader_parameter("shoulder_width",shoulder_width)
		material.set_shader_parameter("rear_clearance",rear_clearance)
		material.set_shader_parameter("tail",tail)
		material.set_shader_parameter("tuck",tuck)

func _front_section(level: int, angle: float) -> Vector3:
	if level==0: return contact_surface(0,angle)
	if level==1:
		# The wrap rises at the far flank. Keep this row above its neighbour.
		var low := contact_surface(0,angle)
		return low.lerp(blouse_rings[0].at(angle),.50)
	return blouse_rings[level-2].at(angle)

## Use the posed panel guides in the hand-clearance test as well as rendering.
func panel_contact(uv: Vector2, skinned: Vector3) -> Vector3:
	var u := clampf(uv.x,0.,1.)*4.
	var c := mini(3,int(u))
	var w := u-c
	var row := clampf(uv.y/.05,0.,7.)
	var r := mini(6,int(row))
	var i := r*5+c
	var goal := tail[i].lerp(tail[i+1],w).lerp(tail[i+5].lerp(tail[i+6],w),row-r)
	var offset := rear_clearance* smoothstep(.32,.39,uv.y)*(1.-smoothstep(.425,.46,uv.y))
	offset += shoulder_width*(uv.x-.5)*smoothstep(.38,.44,uv.y)
	var p := to_local(goal).lerp(skinned,smoothstep(.30,.40,uv.y))+global_basis.inverse()*offset
	row=clampf((1.-uv.y)*(36./.4875),0.,36.)
	r=mini(35,int(row))
	u=clampf(uv.x,0.,1.)*12.
	c=mini(11,int(u))
	w=u-c
	i=r*13+c
	goal=tuck[i].lerp(tuck[i+1],w).lerp(tuck[i+13].lerp(tuck[i+14],w),row-r)
	return p.lerp(to_local(goal),smoothstep(.504,.516,uv.y))

## Sample the rendered section for hand contact; row is a skeleton guide row.
func contact_surface(row: int, angle: float) -> Vector3:
	var t := float(row)/ROWS
	var s := sin(angle)
	var c := cos(angle)
	var flex := lerpf(knee_flex.y,knee_flex.x,smoothstep(-.55,.55,s))
	var knee := smoothstep(.26,.50,t)*(1.-smoothstep(.65,.87,t))
	var take_up := flex*smoothstep(.24,.54,t)*(1.-smoothstep(.76,1.,t))
	var radial := (widths[row].normalized()*s+depths[row].normalized()*c).normalized()
	var ridge := .5+.5*cos((t+.13*c+.075*s)*39.+.65*sin(3.*angle))
	var crease := flex*knee*(.004-.017*ridge*ridge)*(.55+.45*absf(s))
	var pleat := .007*cos(9.*angle+t*1.4)*smoothstep(.10,.72,t)
	var between := Vector3.DOWN*.037*(1.-s*s)*flex*knee
	var point := (centres[row]+spans[row]*s*(1.5-.5*s*s)
		+widths[row]*s*(1.-.27*take_up)+depths[row]*c*(1.-.19*take_up)
		+radial*(pleat+crease)+between)
	# A narrow bundle is held at the front tuck and spreads as it falls.
	# Stride steers the released length; the waist remains tied in place.
	var a := atan2(s,c)
	var release := smoothstep(.0,1.,t)
	var fan := lerpf(.32,.80,smoothstep(.06,.78,t))
	var bend := sin(PI*t)
	var sweep := .12*bend*(.48+stride_bias)+.23*release*hem_bias
	var q := (a-.10-sweep+.07*t)/fan
	var envelope := 1.-smoothstep(.62,1.,absf(q))
	var phase := TAU*(1.95*q+.12*sin(4.6*q+.72*t)+.19*bend*sin(2.7*q-.65)+.08*t)
	var ridge_height := pow(.5+.5*cos(phase+.46*sin(phase)),1.45)
	var opening := smoothstep(.01,.23,t)*(.42+.58*release)*(1.-.32*flex*knee)
	var gather := radial*envelope*opening*(.020*ridge_height-.002)
	gather -= Vector3.UP*.009*envelope*release*(1.-ridge_height)
	if c<0. and t>.56:
		var offset := point-centres[row]
		var x := offset.dot(widths[row].normalized())
		var z := offset.dot(depths[row].normalized())
		var back_edge := z
		var radius := lerpf(.118,.100,smoothstep(.64,.98,t))
		for leg in 2:
			var dx := absf(x-calf_sections[row][leg*2])
			if dx<radius:
				var edge := calf_sections[row][leg*2+1]-sqrt(radius*radius-dx*dx)
				back_edge=minf(back_edge,lerpf(z,edge,1.-smoothstep(.7*radius,radius,dx)))
		point+=depths[row].normalized()*(back_edge-z)*smoothstep(.56,.68,t)*smoothstep(0.,.35,-c)
	if t>=.40:return point+gather
	var u := fposmod(angle,TAU)*32/TAU
	var i := floori(u)%32
	var fitted := rim[i].lerp(rim[(i+1)%32],u-floorf(u)).lerp(contours[0].at(angle),clampf(t/.11,0.,1.))
	fitted = fitted.lerp(contours[1].at(angle),clampf((t-.11)/.10,0.,1.))
	return fitted.lerp(point,smoothstep(.21,.40,t))+gather

## Keep the idle hand outside the same posed sections the shader renders.
## Coordinates are in the skeleton's pose space, including profile scaling.
func clear_idle_hands() -> void:
	var conversion := global_transform.affine_inverse()*rig.global_transform
	for side in ["l","r"]:
		var sign_x:=1. if side=="l" else -1.
		var shift:=0.
		for name in ["hand_","index_01_","middle_03_","pinky_03_"]:
			var point:=conversion*rig.get_bone_global_pose(rig.find_bone(name+side)).origin
			var row:=0
			while row<ROWS and absf(point.y-centres[row+1].y)<absf(point.y-centres[row].y):row+=1
			var z:float=clampf((point.z-centres[row].z)/maxf(.001,depths[row].length()),-1.,1.)
			var edge:=(widths[row].length()+absf(spans[row].x))*sqrt(1.-z*z)
			var gap:float=(point.x-centres[row].x)*sign_x-edge
			shift=maxf(shift,.026-gap)
		if shift>.001:
			var wrist:=rig.get_bone_global_pose(rig.find_bone("hand_"+side)).origin
			var offset:=conversion.basis.inverse()*(Vector3.RIGHT*sign_x*shift)
			preload("res://humans/scripts/garment_clearance.gd").solve_arm(rig,side,wrist+offset)
