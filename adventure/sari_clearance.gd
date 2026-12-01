extends RefCounted
## Lateral sections of the posed garments. Interpolate in the YZ plane so a
## raised knee or a swinging hand keeps its actual height and depth.
const ROWS := 10
const COLS := 12
var wrap
var panel: MeshInstance3D
var pins: Array = []
var lower := PackedVector3Array()
var upper := PackedVector3Array()

func setup(lower_wrap, pallu:MeshInstance3D)->void:
	wrap=lower_wrap;panel=pallu
	var size:=(ROWS+1)*(COLS+1)
	lower.resize(size);upper.resize(size);pins.resize(size)
	var errors:=PackedFloat32Array();errors.resize(size);errors.fill(INF)
	for surface in panel.mesh.get_surface_count():
		var a:=panel.mesh.surface_get_arrays(surface)
		var vertices:PackedVector3Array=a[Mesh.ARRAY_VERTEX]
		var count:=int(a[Mesh.ARRAY_BONES].size()/vertices.size())
		for i in vertices.size():
			var uv:Vector2=a[Mesh.ARRAY_TEX_UV][i]
			var r:=roundi(uv.y*ROWS);var c:=roundi(uv.x*COLS);var idx:=r*(COLS+1)+c
			var error:=uv.distance_squared_to(Vector2(float(c)/COLS,float(r)/ROWS))
			if error>=errors[idx]:continue
			errors[idx]=error
			var binds:=[]
			for j in count:
				var k:=i*count+j;var w:float=a[Mesh.ARRAY_WEIGHTS][k]
				if w<.00001:continue
				var b:int=a[Mesh.ARRAY_BONES][k]
				var joint:=panel.skin.get_bind_bone(b)
				if joint<0:joint=wrap.rig.find_bone(panel.skin.get_bind_name(b))
				binds.append([joint,panel.skin.get_bind_pose(b)*vertices[i],w])
			pins[idx]=binds

func update()->void:
	var convert:Transform3D=wrap.global_transform.affine_inverse()*wrap.rig.global_transform
	var bones:Array[Transform3D]=[]
	for b in wrap.rig.get_bone_count():bones.append(convert*wrap.rig.get_bone_global_pose(b))
	for row in ROWS+1:
		for col in COLS+1:
			var i:=row*(COLS+1)+col;var r:=2*row
			var angle:=TAU*col/COLS
			lower[i]=wrap.contact_surface(r,angle)
			var point:=Vector3.ZERO
			for bind in pins[i]:point+=(bones[bind[0]]*Vector3(bind[1]))*float(bind[2])
			upper[i]=wrap.panel_contact(Vector2(float(col)/COLS,float(row)/ROWS),point)

func _edge(points:PackedVector3Array,p:Vector3,side:float)->float:
	var edge:=-INF
	for row in ROWS:
		for col in COLS:
			var k:=row*(COLS+1)+col
			var a:=points[k];var b:=points[k+1];var c:=points[k+COLS+1];var d:=points[k+COLS+2]
			if p.y<minf(minf(a.y,b.y),minf(c.y,d.y)) or p.y>maxf(maxf(a.y,b.y),maxf(c.y,d.y)):continue
			if p.z<minf(minf(a.z,b.z),minf(c.z,d.z)) or p.z>maxf(maxf(a.z,b.z),maxf(c.z,d.z)):continue
			edge=maxf(edge,maxf(_crossing(a,b,d,p,side),_crossing(a,d,c,p,side)))
	return edge

func _crossing(a:Vector3,b:Vector3,c:Vector3,p:Vector3,side:float)->float:
	var v:=b-a;var w:=c-a;var q:=p-a
	var det:=v.y*w.z-w.y*v.z
	if absf(det)<.0000001:return -INF
	var t:=(q.y*w.z-w.y*q.z)/det;var u:=(v.y*q.z-q.y*v.z)/det
	if t<0 or u<0 or t+u>1:return -INF
	return (a.x+t*v.x+u*w.x)*side

func correction(side:String)->float:
	var direction:=1. if side=="l" else -1.
	var delta:=0.
	for joint in ["hand_","middle_01_","index_03_","pinky_03_","thumb_03_"]:
		var p:Vector3=wrap.to_local(wrap.rig.to_global(wrap.rig.get_bone_global_pose(wrap.rig.find_bone(joint+side)).origin))
		var edge:=_edge(lower,p,direction)
		var scarf:=_edge(upper,p,direction)
		if scarf-p.x*direction<.075:edge=maxf(edge,scarf)
		var margin:=.027 if joint in ["hand_","middle_01_"] else .014
		delta=maxf(delta,edge+margin-p.x*direction)
	return delta

func apply(weights:Dictionary)->void:
	update()
	for side in ["l","r"]:
		var weight:float=weights.get(side,1.)
		if weight<=.001:continue
		var shift:=correction(side)*weight
		if shift<.001:continue
		var rig:Skeleton3D=wrap.rig
		var wrist:=rig.get_bone_global_pose(rig.find_bone("hand_"+side)).origin
		var delta:Vector3=rig.global_basis.inverse()*wrap.global_basis.x*shift*(1. if side=="l" else -1.)
		preload("res://humans/scripts/garment_clearance.gd").solve_arm(rig,side,wrist+delta)
