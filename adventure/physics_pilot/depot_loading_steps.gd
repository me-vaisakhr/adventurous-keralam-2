extends RefCounted
## Both the courtyard comparison and the playable depot use this loading stand.
const TREADS := 3
const CRATE_KG := 30.
const CRATE_SIDE := .48
const SAVE_KEY := "estate-loose-tea-crate"

static func tread_size(index:int)->Vector3:
	return Vector3(1.,.2*(index+1),2.)

static func tread_center(index:int)->Vector3:
	return Vector3(index-1,.1*(index+1),0)

static func make_crate(parent:Node3D,at:Vector3)->RigidBody3D:
	var crate:=RigidBody3D.new()
	crate.name="LooseTeaCrate"
	crate.mass=CRATE_KG
	crate.contact_monitor=true
	crate.max_contacts_reported=4
	crate.collision_layer=1
	crate.collision_mask=3
	crate.position=at
	var shape:=CollisionShape3D.new()
	var cube:=BoxShape3D.new()
	cube.size=Vector3.ONE*CRATE_SIDE
	shape.shape=cube
	crate.add_child(shape)
	var timber:=StandardMaterial3D.new()
	timber.albedo_color=Color("#916343")
	timber.roughness=.88
	var mesh:=BoxMesh.new()
	mesh.size=cube.size
	var body:=MeshInstance3D.new()
	body.mesh=mesh
	body.material_override=timber
	crate.add_child(body)
	var iron:=StandardMaterial3D.new()
	iron.albedo_color=Color("#454a44")
	iron.metallic=.6
	for side in [-1.,1.]:
		var strap:=MeshInstance3D.new()
		var band:=BoxMesh.new()
		band.size=Vector3(.027,CRATE_SIDE+.004,CRATE_SIDE+.004)
		strap.mesh=band
		strap.material_override=iron
		strap.position.x=side*.17
		crate.add_child(strap)
	parent.add_child(crate)
	return crate

static func save_crate(crate:RigidBody3D)->Dictionary:
	return {"version":1,"transform":crate.transform,"velocity":crate.linear_velocity,"spin":crate.angular_velocity}

static func restore_crate(crate:RigidBody3D,saved:Dictionary)->bool:
	var at:Variant=saved.get("transform")
	var velocity:Variant=saved.get("velocity")
	var spin:Variant=saved.get("spin")
	if saved.get("version")!=1 or not at is Transform3D or not at.is_finite():return false
	if not velocity is Vector3 or not velocity.is_finite() or not spin is Vector3 or not spin.is_finite():return false
	crate.transform=at
	crate.linear_velocity=velocity
	crate.angular_velocity=spin
	return true

static func install(depot:Node3D,host,base:Vector3)->RigidBody3D:
	for index in TREADS:
		host._box(depot,tread_size(index),base+tread_center(index),host._palette.laterite)
	var crate:=make_crate(depot,base+Vector3(1,.85,0))
	var life=host._source.life
	restore_crate(crate,life.home_changes.get(SAVE_KEY,{}))
	life.before_store.connect(func():life.home_changes[SAVE_KEY]=save_crate(crate))
	return crate
