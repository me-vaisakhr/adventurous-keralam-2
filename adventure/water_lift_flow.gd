extends MeshInstance3D
## A release follows the scoop, the sloping trough and the airborne outlet.
const SCOOP_LITRES := 3.5
const POUR := .44
const INTAKE := .16
const CHANNEL := 1.24
const RELEASE_ANGLE := PI/3.
const AXLE := Vector3(0,.51,0)
const PITCH := TAU/12.
var wheel_angle := 0.
var drawn_angle := -1.
var loads:Array[Dictionary]=[]
var surface:=ImmediateMesh.new()
var start:Vector3
var downhill:Basis
var length:float
var lip:Vector3
var impact_point:=Vector3.ZERO
var impact_started:=false

func configure(channel_start:Vector3,frame:Basis,channel_length:float)->void:
	start=channel_start+frame.y*.031
	downhill=frame
	length=channel_length
	lip=start+downhill.z*length
	mesh=surface
	cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var water:=ShaderMaterial.new()
	water.render_priority=2
	water.shader=preload("res://adventure/scoop_water.gdshader")
	material_override=water

func release(index:int,age:float)->void:
	loads.append({"seed":float(index),"age":age,"credited":0.,"fresh":true,"pour_samples":[Vector2(0.,RELEASE_ANGLE)]})

func needs_tick()->bool:
	return not loads.is_empty() or drawn_angle!=wheel_angle

func advance(dt:float,field_y:float)->float:
	impact_started=false
	drawn_angle=wheel_angle
	var fall:=sqrt(2.*maxf(.01,lip.y-field_y)/9.81)
	var arrival:=INTAKE+CHANNEL+fall
	var delivered:=0.
	surface.clear_surfaces()
	surface.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	draw_scoops()
	for i in range(loads.size()-1,-1,-1):
		var load:=loads[i]
		if load.fresh:load.fresh=false
		else:load.age+=dt
		var age:float=load.age
		# Integrate the same finite-duration pulse that feeds the visible fall.
		var fraction:=maxf(float(load.credited),smoothstep(0.,POUR,age-arrival))
		if fraction>0. and float(load.credited)==0.:
			impact_started=true
			impact_point=fall_point(fall)
		delivered+=(fraction-float(load.credited))*SCOOP_LITRES
		load.credited=fraction
		if age>arrival+POUR+.42:
			loads.remove_at(i)
			continue
		if age<=POUR+INTAKE:
			var samples:Array=load.pour_samples
			var current_theta:=RELEASE_ANGLE+float(load.seed)*PITCH-wheel_angle
			samples.append(Vector2(age,current_theta))
			draw_intake(age,load.seed,samples)
		draw_channel(age-INTAKE,load.seed)
		draw_outlet(age-INTAKE-CHANNEL,load.seed,fall)
		draw_runout(age-arrival,load.seed,fall)
	surface.surface_end()
	return delivered

func triangle(a:Vector3,b:Vector3,c:Vector3,shade:float,normal_hint:=Vector3.ZERO)->void:
	surface.surface_set_color(Color(shade,0.,0.))
	surface.surface_set_uv(Vector2.ZERO)
	var normal:=(b-a).cross(c-a).normalized()
	if normal_hint!=Vector3.ZERO:normal=normal_hint
	elif normal.y<0.:normal=-normal
	surface.surface_set_normal(normal)
	surface.surface_add_vertex(a)
	surface.surface_add_vertex(b)
	surface.surface_add_vertex(c)

func strip(a:Vector3,b:Vector3,c:Vector3,d:Vector3,foam:float,normal_hint:=Vector3.ZERO)->void:
	triangle(a,c,b,foam,normal_hint)
	triangle(b,c,d,foam,normal_hint)

func draw_scoops()->void:
	for k in 12:
		var theta:=fposmod(k*PITCH-wheel_angle,TAU)
		if theta<RELEASE_ANGLE or theta>PI:continue
		var joint:=Basis(Vector3.RIGHT,theta)
		var center:=AXLE+joint*Vector3(0,.477,-.052)
		var wet:=minf(1.,(theta-RELEASE_ANGLE)*3.+.2)
		var across:=Vector3.RIGHT*.249
		var along:=Vector3.BACK*.043*wet
		var ridge:=center+Vector3.UP*.018*wet
		strip(center-across-along,center+across-along,ridge-across,ridge+across,.19)
		strip(ridge-across,ridge+across,center-across+along,center+across+along,.04)

func draw_intake(age:float,seed_value:float,samples:Array)->void:
	var lo:=clampf((age-POUR)/INTAKE,0.,1.)
	var hi:=clampf(age/INTAKE,0.,1.)
	if hi<=lo:return
	var left:=Vector3.ZERO
	var right:=Vector3.ZERO
	var i:=samples.size()-1
	for j in 7:
		var u:=lerpf(lo,hi,j/6.)
		var emitted:=clampf(age-u*INTAKE,0.,POUR)
		while i>1 and samples[i-1].x>emitted:i-=1
		var a:Vector2=samples[i-1]
		var b:Vector2=samples[i]
		var amount:=clampf((emitted-a.x)/maxf(.00001,b.x-a.x),0.,1.)
		var rotation_at_pour:=Basis(Vector3.RIGHT,lerpf(a.y,b.y,amount))
		var origin:=AXLE+rotation_at_pour*Vector3(0,.486,-.060)
		var point:=origin.lerp(start,u)+Vector3.UP*.054*sin(PI*u)
		var across:=Vector3.RIGHT*(.024+.15*sin(PI*emitted/POUR))*(1.+.04*sin(seed_value+u*14.))
		if j>0:strip(left,right,point-across,point+across,.36)
		left=point-across
		right=point+across

func draw_channel(age:float,seed_value:float)->void:
	var lo:=clampf((age-POUR)/CHANNEL,0.,1.)
	var hi:=clampf(age/CHANNEL,0.,1.)
	if hi<=lo:return
	var last:=PackedVector3Array()
	for j in 16:
		var u:=lerpf(lo,hi,j/15.)
		var e:=clampf((age-u*CHANNEL)/POUR,0.,1.)
		# The nose spreads across the boards; the thinning tail divides into runnels.
		var head:=smoothstep(0.,.16,e)*(1.-smoothstep(.46,1.,e))
		var width:=(.006+.187*head)*(1.+.045*sin(u*30.+seed_value))*smoothstep(0.,.06,e)*(1.-smoothstep(.90,1.,e))
		var row:=PackedVector3Array()
		for k in 6:
			var lateral:=k*.4-1.
			var skew:=.044*sin(seed_value+lateral*3.+u*14.)+.052*(1.-lateral*lateral)
			var distance:=clampf(length*u+skew*sin(PI*u),0.,length)
			var crown:=(.006+.027*head)*(1.-.78*absf(lateral))
			crown+=.009*head*sin(lateral*7.+seed_value+u*32.)
			var center:=start+downhill.z*distance+downhill.y*crown
			center.x+=width*lateral+.017*(1.-head)*sin(u*18.+seed_value)
			row.append(center)
			if j>0 and k>0:
				var broken_crest:=smoothstep(.0,.8,sin(u*26.+seed_value+lateral*5.))
				var foam:=.035+.48*broken_crest*(1.-smoothstep(.02,.18,absf(e-.16)))
				strip(last[k-1],last[k],row[k-1],row[k],foam,downhill.y)
		last=row

func fall_point(t:float)->Vector3:
	return lip+Vector3(0,-4.905*t*t,1.22*t)

func draw_outlet(age:float,seed_value:float,fall:float)->void:
	var lo:=clampf((age-POUR)/fall,0.,1.)
	var hi:=clampf(age/fall,0.,1.)
	if hi<=lo:return
	var previous:=PackedVector3Array()
	var previous_uv:=PackedVector2Array()
	for j in 15:
		var u:=lerpf(lo,hi,j/14.)
		var emitted:=clampf((age-u*fall)/POUR,0.,1.)
		var head:=smoothstep(0.,.16,emitted)*(1.-smoothstep(.46,1.,emitted))
		var width:=(.006+.187*head)*smoothstep(0.,.06,emitted)*(1.-smoothstep(.90,1.,emitted))
		var row:=PackedVector3Array()
		var uvs:=PackedVector2Array()
		for k in 10:
			var across:=k/4.5-1.
			var flutter:=sin(across*5.+seed_value*2.+emitted*12.)
			var point:=fall_point(u*fall)
			point.x+=width*across*(1.-.20*u)+u*.020*flutter
			point.z+=u*(.017*flutter+.012*sin(across*11.+u*4.+seed_value))
			row.append(point)
			uvs.append(Vector2(across,u))
			if j>0 and k>0:
				var normal:=Vector3(0.,1.22,9.81*u*fall).normalized()
				surface.surface_set_normal(normal)
				for corner in [0,2,1,1,2,3]:
					var h:int=k-1+int(corner)%2
					var uv:=previous_uv[h] if corner<2 else uvs[h]
					var vertex:=previous[h] if corner<2 else row[h]
					surface.surface_set_color(Color(.16,1.,fposmod(seed_value*.313,1.),1.))
					surface.surface_set_uv(Vector2(uv.x,uv.y))
					surface.surface_set_uv2(Vector2(age,fall))
					surface.surface_add_vertex(vertex)
		previous=row
		previous_uv=uvs

# The falling sheet spreads forward over the shallow bed and loses its foam.
func draw_runout(age:float,seed_value:float,fall:float)->void:
	if age<=0.:return
	var hit:=fall_point(fall)+Vector3.UP*.012
	var previous:=PackedVector3Array()
	for j in 11:
		var travel:=lerpf(maxf(0.,age-POUR),minf(.42,age),j/10.)
		var strength:=sin(PI*clampf((age-travel)/POUR,0.,1.))*(1.-travel/.42)
		var width:=(.20+travel*.45)*sqrt(maxf(0.,strength))
		var row:=PackedVector3Array()
		for k in 7:
			var across:=k/3.-1.
			var ripple:=sin(seed_value*2.+across*8.+travel*22.)
			var point:=hit+Vector3(across*width,.025*strength*(1.+ripple),travel*(1.50-.46*across*across))
			row.append(point)
			if j>0 and k>0:
				strip(previous[k-1],previous[k],row[k-1],row[k],strength*(.46+.27*ripple),Vector3.UP)
		previous=row
