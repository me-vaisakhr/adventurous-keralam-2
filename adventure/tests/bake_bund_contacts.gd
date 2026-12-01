extends SceneTree
# Centimetres above the bare terrain, sampled from the rendered bank triangles.
func _initialize():
	var field=preload("res://adventure/paddy_field.gd").new()
	var water=preload("res://scripts/water_depth.gd")
	water.active=true
	var bank:=SurfaceTool.new()
	bank.begin(Mesh.PRIMITIVE_TRIANGLES)
	var tufts:Array[Transform3D]=[]
	field.trace_bunds(bank,bank,tufts)
	var vertices:=bank.commit().get_faces()
	var width:=737
	var rows:=945
	var data:=PackedByteArray()
	data.resize(width*rows)
	for i in range(0,vertices.size(),3):
		var a:=vertices[i];var b:=vertices[i+1];var c:=vertices[i+2]
		var p:=Vector2(a.x,a.z);var ab:=Vector2(b.x,b.z)-p;var ac:=Vector2(c.x,c.z)-p
		var det:=ab.cross(ac)
		if absf(det)<.000001:continue
		for z in range(ceili((minf(a.z,minf(b.z,c.z))-2)*8),floori((maxf(a.z,maxf(b.z,c.z))-2)*8)+1):
			for x in range(ceili((minf(a.x,minf(b.x,c.x))+71)*8),floori((maxf(a.x,maxf(b.x,c.x))+71)*8)+1):
				var at:=Vector2(-71+x/8.,2+z/8.)
				var u:=(at-p).cross(ac)/det;var v:=ab.cross(at-p)/det
				if u<0 or v<0 or u+v>1:continue
				var rise:=a.y+u*(b.y-a.y)+v*(c.y-a.y)+float(water.at(at.x,at.y))
				var index:=z*width+x
				data[index]=maxi(data[index],clampi(roundi(100.*rise),0,255))
	var out:=FileAccess.open("res://assets/bund-rise.bin",FileAccess.WRITE)
	out.store_buffer(data)
	field.free()
	quit()
