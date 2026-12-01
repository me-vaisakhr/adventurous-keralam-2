extends RefCounted

# The two grips trade the loaded line. The returning hand opens and travels
# around the other wrist before taking the load on the next half-stroke.
static func sample(tools:RefCounted, facing:Basis)->Dictionary:
	var t:float=tools.well_phase
	var center:Vector3=tools.points.well
	var rope:=center+Vector3(.85,0,.75)
	var lower:=smoothstep(0,.9,t)
	var lift:=smoothstep(1.3,2.3,t)
	var turns:=(lower-lift)*1.875
	var weight:=smoothstep(0,.17,t)*(1.-smoothstep(5.05,5.32,t))
	var hands:Array=[]
	for side in ["l","r"]:
		var sign_side:=1. if side=="l" else -1.
		var phase:=fposmod(turns+(.5 if side=="l" else 0.),1.)
		var height:=1.22-.18*cos(phase*TAU)
		var return_stroke:=maxf(0.,-sin(phase*TAU) if t<1.3 else sin(phase*TAU))
		var across:=facing.x*sign_side
		var goal:=rope+Vector3.UP*height+across*(.015+.095*return_stroke)
		var curl:=lerpf(.88,.28,return_stroke)
		if side=="r":
			# Guide the bail as the bucket clears the lip. Keep the other
			# hand on the hauling line while the bucket tips over the pot.
			var transfer:=smoothstep(2.53,2.85,t)*(1.-smoothstep(4.8,5.07,t))
			goal=goal.lerp(tools.rope_end,transfer)
			curl=lerpf(curl,.84,transfer)
		hands.append({"side":side,"point":goal,"normal":-facing.z,"direction":-across,"weight":weight,"curl":curl})
	return {"hands":hands,"lean":weight*(.15+.10*sin(lift*PI))}


static func pour_sample(tools:RefCounted)->Dictionary:
	var bucket:Node3D=tools.moving.well
	var lip:=bucket.to_global(Vector3(.16,.26,0))
	var fill:=smoothstep(.9,1.3,tools.well_phase)*(1.-smoothstep(3.2,4.5,tools.well_phase))
	var impact:=Vector3(lip.x+.026,tools.products.well.global_position.y,lip.z)
	return {"lip":lip,"fill":fill,"tilt":absf(bucket.rotation.z)/1.32,"impact":impact}
