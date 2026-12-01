extends RefCounted
## World-space heights, z-major grid rows, with the diagonal from +X to +Z.
static var enabled:=false
static var bank:RefCounted
static var _chunks:Array=[]
static func all()->Array:
	if _chunks.is_empty():
		var data:Dictionary=JSON.parse_string(FileAccess.get_file_as_string("res://assets/terrain/chunks.json"))
		assert(data.schemaVersion==1,"Unsupported terrain chunk schema")
		for chunk in data.chunks:
			assert(chunk.spacing>0 and chunk.heights.size()==(1+int(chunk.cells[0]))*(1+int(chunk.cells[1])))
		_chunks=data.chunks
	return _chunks

static func north_limit(base:float)->float:
	for c in all():
		base=maxf(base,c.origin[1]+c.spacing*c.cells[1])
	return base

static func height_at(x:float,z:float)->float:
	if bank and bank.owns(x,z):
		var y:float=bank.height_at(x,z)
		if is_finite(y):return y
	return survey_height(x,z)

static func survey_height(x:float,z:float)->float:
	for c in all():
		var u:float=(x-c.origin[0])/c.spacing
		var v:float=(z-c.origin[1])/c.spacing
		var nx:=int(c.cells[0])
		var nz:=int(c.cells[1])
		if u<0 or v<0 or u>nx or v>nz:continue
		var i:=mini(floori(u),nx-1)
		var j:=mini(floori(v),nz-1)
		var dx:=u-i
		var dz:=v-j
		var stride:=nx+1
		var k:=j*stride+i
		var h:Array=c.heights
		if dx+dz<=1:return h[k]*(1.-dx-dz)+h[k+1]*dx+h[k+stride]*dz
		return h[k+stride+1]*(dx+dz-1.)+h[k+1]*(1.-dz)+h[k+stride]*(1.-dx)
	return NAN

static func material_at(x:float,z:float)->String:
	if not enabled:return ""
	for c in all():
		var u:float=(x-c.origin[0])/c.spacing
		var v:float=(z-c.origin[1])/c.spacing
		var nx:=int(c.cells[0])
		if u<0 or u>nx or v<0 or v>int(c.cells[1]):continue
		return c.surfaceNames[c.surfaceIds[roundi(v)*(nx+1)+roundi(u)]]
	return ""
