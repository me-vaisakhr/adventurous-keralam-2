extends Node3D
var visual: Node3D
var packs: Array[Dictionary] = []
var dampers: Array[Dictionary] = []
var steel: StandardMaterial3D
var bright: StandardMaterial3D
var bonnet_prop: MeshInstance3D
var tie_rod: MeshInstance3D
var drag_link: MeshInstance3D
var props: Array[Dictionary] = []
var tether: Array[MeshInstance3D] = []

func cylinder_mesh(radius: float,m: Material) -> MeshInstance3D:
	var n := MeshInstance3D.new()
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius
	mesh.bottom_radius = radius
	mesh.height = 1
	mesh.radial_segments = 16
	n.mesh = mesh
	n.material_override = m
	add_child(n)
	return n

func setup(owner_visual: Node3D) -> void:
	visual = owner_visual
	steel = StandardMaterial3D.new()
	steel.albedo_color = Color('#46463c')
	steel.metallic = .65
	steel.roughness = .5
	bright = StandardMaterial3D.new()
	bright.albedo_color = Color('#a4aaa1')
	bright.metallic = .9
	bright.roughness = .25
	if visual.nodes.has('MonsoonJeep__Oiled_chassis_steel'): visual.nodes.MonsoonJeep__Oiled_chassis_steel.visible = false
	for i in range(12):
		var link := MeshInstance3D.new()
		var ring := TorusMesh.new()
		ring.inner_radius = .0028
		ring.outer_radius = .0052
		ring.rings = 12
		ring.ring_segments = 6
		link.mesh = ring
		link.material_override = bright
		add_child(link)
		tether.append(link)
	bonnet_prop = cylinder_mesh(.005,bright)
	tie_rod = cylinder_mesh(.013,steel)
	drag_link = cylinder_mesh(.014,steel)
	for end in ['front','rear']:
		if visual.nodes.has(end+'_prop'): visual.nodes[end+'_prop'].visible = false
		props.append({'end':end,'mesh':cylinder_mesh(.025,steel)})
		for side in ['left','right']:
			var original: Node3D = visual.nodes['leaf_'+end+'_'+side]
			original.visible = false
			var mesh := MeshInstance3D.new()
			mesh.material_override = steel
			add_child(mesh)
			packs.append({'mesh':mesh,'end':end,'side':-1.0 if side=='left' else 1.0,'front':visual.nodes['leaf_mount_'+end+'_'+side+'_front'],'rear':visual.nodes['leaf_mount_'+end+'_'+side+'_rear']})
			visual.nodes['shock_upper_'+end+'_'+side].visible = false
			visual.nodes['shock_lower_'+end+'_'+side].visible = false
			dampers.append({'top':visual.nodes['shock_top_'+end+'_'+side],'bottom':visual.nodes['shock_bottom_'+end+'_'+side],'body':cylinder_mesh(.025,steel),'rod':cylinder_mesh(.011,bright)})

func tube_between(node: MeshInstance3D,a: Vector3,b: Vector3) -> void:
	var direction := b-a
	node.position = (a+b)*.5
	node.basis = Basis(Quaternion(Vector3.UP,direction.normalized()))
	node.scale.y = direction.length()

func update_pose() -> void:
	var body: Node3D = visual.nodes.body
	bonnet_prop.visible = visual.bonnet>.5
	if bonnet_prop.visible:
		tube_between(bonnet_prop,to_local(visual.nodes.bonnet_prop_base.global_position),to_local(visual.nodes.bonnet_prop_socket.global_position))
	for pack in packs:
		var axle: Node3D = visual.nodes[pack.end+'_axle']
		var along := -float(visual.rests[pack.end+'_axle'].origin.z)
		var x := float(pack.side)*.42
		var a := to_local(pack.front.global_position)
		var b := to_local(axle.to_global(Vector3(x,.063,0)))
		var c := to_local(pack.rear.global_position)
		var across := (global_basis.inverse()*axle.global_basis.x).normalized()*.026
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for leaf in range(5):
			var length: float = .91-leaf*.11
			for i in range(16):
				var points: Array[Vector3] = []
				for k in [i,i+1]:
					var t: float = .5+(-.5+k/16.0)*(length/.91)
					var p: Vector3 = a*(2*(t-.5)*(t-1))+b*(4*t*(1-t))+c*(2*t*(t-.5))
					p.y += leaf*.008
					points.append(p)
				for p in [points[0]-across,points[1]-across,points[0]+across,points[0]+across,points[1]-across,points[1]+across]: st.add_vertex(p)
		st.generate_normals()
		pack.mesh.mesh = st.commit()
	var left: Node3D = visual.nodes.steer_left
	var right: Node3D = visual.nodes.steer_right
	tube_between(tie_rod,to_local(left.to_global(Vector3(.05,.033,.086))),to_local(right.to_global(Vector3(-.05,.033,.086))))
	tube_between(drag_link,to_local(visual.nodes.steering_box_anchor.global_position),to_local(right.to_global(Vector3(-.18,.063,.106))))
	for prop in props:
		var axle: Node3D = visual.nodes[prop.end+'_axle']
		tube_between(prop.mesh,to_local(visual.nodes.transfer_case.global_position),to_local(axle.to_global(Vector3(.1,0,0))))
	if visual.nodes.has('fuel_cap'):
		var a := to_local(visual.nodes.fuel_filler.to_global(Vector3(-.006,-.03,.015)))
		var b := to_local(visual.nodes.fuel_cap.to_global(Vector3(0,-.03,.015)))
		var tangent := (b-a).normalized()
		for i in range(tether.size()):
			var t := i/float(tether.size()-1)
			tether[i].visible = visual.fuel_cap_open>.05
			tether[i].position = a.lerp(b,t)+Vector3.DOWN*sin(t*PI)*.018
			tether[i].basis = Basis(Quaternion(Vector3.FORWARD,tangent))*Basis(Vector3.FORWARD,PI*.5 if i%2 else 0.0)
	for damper in dampers:
		var top := to_local(damper.top.global_position)
		var bottom := to_local(damper.bottom.global_position)
		var axis := (bottom-top).normalized()
		var length := top.distance_to(bottom)
		tube_between(damper.body,top,top+axis*minf(.19,length*.8))
		tube_between(damper.rod,bottom,bottom-axis*minf(.22,length*.85))
