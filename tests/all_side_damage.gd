extends SceneTree
var scene: Node3D
func _initialize() -> void: call_deferred('run')
func shot(name: String, yaw: float, pitch: float, size: float) -> void:
    scene.yaw = yaw
    scene.pitch = pitch
    scene.camera.size = size
    await create_timer(1.5).timeout
    await RenderingServer.frame_post_draw
    root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://studio-'+name+'.png'))
    print('STUDIO ',name)
func run() -> void:
    scene = (load('res://main.tscn') as PackedScene).instantiate()
    root.add_child(scene)
    scene.set_process_input(false)
    var ready_deadline := Time.get_ticks_msec()+15000
    while scene.state.is_empty() and Time.get_ticks_msec()<ready_deadline:await process_frame
    if scene.state.is_empty():
        push_error('Simulation did not become ready')
        scene.finish(1)
        return
    await process_frame
    scene.scenery.visible = false
    for child in scene.get_children():
        if child is CanvasLayer: child.visible = false
    var env: Environment = scene.scenery.world_environment.environment
    env.background_mode = Environment.BG_COLOR
    env.background_color = Color('#c1c7cb')
    env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_color = Color('#e1e8ed')
    env.ambient_light_energy = .6
    env.fog_enabled = false
    env.glow_enabled = false
    env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
    var sky := ProceduralSkyMaterial.new()
    sky.sky_top_color = Color('#a8b9ce')
    sky.sky_horizon_color = Color('#d9e0e7')
    sky.ground_bottom_color = Color('#596371')
    sky.ground_horizon_color = Color('#d9e0e7')
    var sky_resource := Sky.new()
    sky_resource.sky_material = sky
    env.sky = sky_resource
    var key := DirectionalLight3D.new()
    key.rotation_degrees = Vector3(-42,-35,0)
    key.light_energy = 1.6
    key.light_color = Color('#fff5e6')
    key.shadow_enabled = true
    key.light_angular_distance = 2.5
    scene.add_child(key)
    var fill := DirectionalLight3D.new()
    fill.rotation_degrees = Vector3(-25,140,0)
    fill.light_energy = .6
    fill.light_color = Color('#d9e7ff')
    scene.add_child(fill)
    var floor_mesh := MeshInstance3D.new()
    var mesh := PlaneMesh.new()
    mesh.size = Vector2(80,80)
    floor_mesh.mesh = mesh
    var m := StandardMaterial3D.new()
    m.albedo_color = Color('#8a9094')
    m.roughness = .9
    floor_mesh.material_override = m
    scene.add_child(floor_mesh)
    scene.camera.attributes = null
    scene.camera.projection = Camera3D.PROJECTION_ORTHOGONAL
    scene.distance = 10
    scene.set_process(false)
    var body:Node3D=scene.jeep.nodes.body
    var clean=scene.state.duplicate(true)
    clean.jeep.body.dents=[];clean.jeep.broken=[]
    var cases=[
     {'name':'front-left','along':1.7698,'across':-.5327,'height':.7,'radius':.4479,'depth':.2,'into':{'along':-1,'across':.2,'up':0},'part':'front_bumper','camera':Vector3(-3,1.4,-5),'broken':['headlamp-left','indicator-front-left','wheel-FL']},
     {'name':'rear','along':-1.77,'across':.50,'height':.7,'radius':.6,'depth':.20,'into':{'along':1,'across':-.2,'up':0},'part':'rear_bumper','camera':Vector3(3,1.4,5),'broken':['tail-lamp-right']},
     {'name':'left','along':-.8,'across':-.71,'height':1.0,'radius':.65,'depth':.2,'into':{'along':0,'across':1,'up':0},'part':'shaped_rear_quarter_-1','camera':Vector3(-5,1.3,1),'broken':[]},
     {'name':'right','along':-.8,'across':.71,'height':1.0,'radius':.65,'depth':.2,'into':{'along':0,'across':-1,'up':0},'part':'shaped_rear_quarter_1','camera':Vector3(5,1.3,1),'broken':[]},
     {'name':'roof','along':-.65,'across':0,'height':1.86,'radius':.7,'depth':.22,'into':{'along':0,'across':0,'up':-1},'part':'canvas_roof','camera':Vector3(-3,4,3),'broken':[]}
    ]
    var passed:=true
    for sample in cases:
     var frame=clean.duplicate(true)
     frame.jeep.body.dents=[sample];frame.jeep.broken=sample.broken
     scene.jeep.apply_state(frame,.016,scene.scenery)
     var damage=scene.jeep.get_node('VehicleDamage')
     while damage.is_busy():await process_frame
     var moved:float=damage.part_displacements.get(sample.part,0)
     var ok:bool=moved>.025 and damage.normal_changes>0
     if sample.name in ['left','right']:
      var matched:=false;var clearance:=100.0
      for bench in damage.benches:
       if bench.side!=(-1 if sample.name=='left' else 1):continue
       matched=true
       for part in bench.parts:
        if not String(part.node.name).begins_with('rear_bench'):continue
        var arrays:Array=part.node.mesh.surface_get_arrays(0)
        for vertex in arrays[Mesh.ARRAY_VERTEX]:
         var rest_point:Vector3=part.body_rest*vertex
         var wall:=Vector3(bench.side*.72,rest_point.y,rest_point.z)
         wall+=damage.displacement(wall,frame.jeep.body.dents)
         var actual:Vector3=damage.body_transform(part.node)*vertex
         clearance=minf(clearance,bench.side*(wall.x-actual.x))
      ok=ok and matched and clearance>.008
      print('BENCH_CLEARANCE ',sample.name,' metres=',clearance,' passed=',matched and clearance>.008)
     if sample.name=='front-left':
      ok=ok and not scene.jeep.nodes.headlamp_ribs_left.visible and scene.jeep.nodes.indicator_front_left.get_active_material(0) is ShaderMaterial
     print('ALL_SIDE_VISUAL ',sample.name,' part=',sample.part,' displacement=',moved,' normals=',damage.normal_changes,' passed=',ok)
     if not ok:print('PARTS ',damage.part_displacements)
     passed=passed and ok
     var target:Vector3=body.to_global(Vector3(0,1.0,0))
     scene.camera.position=target+body.global_basis*sample.camera
     scene.camera.look_at(target,Vector3.UP);scene.camera.size=4.6
     await create_timer(.3).timeout
     await RenderingServer.frame_post_draw
     root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://damage-'+sample.name+'.png'))
     scene.jeep.apply_state(clean,.016,scene.scenery)
     passed=passed and damage.max_displacement==0
    print('ALL_SIDE_VISUAL_RESULT ',passed)
    scene.finish(0 if passed else 1)
