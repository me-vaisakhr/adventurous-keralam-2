extends Node3D
# World-space, bounded collision debris. Chips have gravity and ground bounce.
const LIMIT=240
var visual:Node3D
var terrain:Node3D
var last_id:=0
var burst_count:=0
var debris:Array[Dictionary]=[]
var batches:Array[MultiMeshInstance3D]=[]
var clouds:Array[Dictionary]=[]
var dust_batch:MultiMeshInstance3D
var dust_fade:Gradient
var rng:=RandomNumberGenerator.new()
var last_origin:=Vector3.ZERO

func setup(v:Node3D,ground:Node3D) -> void:
 visual=v;terrain=ground
 top_level=true
 global_transform=Transform3D.IDENTITY
 rng.seed=1980
 for kind in range(3):
  var mesh:ArrayMesh=fragment_mesh(kind)
  var material:=StandardMaterial3D.new()
  material.vertex_color_use_as_albedo=true
  material.roughness=.16 if kind==2 else .85
  material.metallic=.12 if kind==2 else 0.0
  material.cull_mode=BaseMaterial3D.CULL_DISABLED
  material.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
  mesh.surface_set_material(0,material)
  var batch:=MultiMeshInstance3D.new()
  batch.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
  var mm:=MultiMesh.new()
  mm.transform_format=MultiMesh.TRANSFORM_3D;mm.use_colors=true;mm.mesh=mesh;mm.instance_count=LIMIT;mm.visible_instance_count=0
  batch.multimesh=mm;add_child(batch);batches.append(batch)
 var texture:=dust_texture()
 dust_fade=Gradient.new()
 dust_fade.set_color(0,Color(1,1,1,0));dust_fade.set_color(1,Color(1,1,1,0))
 dust_fade.add_point(.10,Color.WHITE);dust_fade.add_point(.45,Color(1,1,1,.6))
 var quad:=QuadMesh.new();quad.size=Vector2.ONE
 var mat:=StandardMaterial3D.new()
 mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
 mat.cull_mode=BaseMaterial3D.CULL_DISABLED
 mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
 mat.vertex_color_use_as_albedo=true;mat.albedo_texture=texture
 quad.material=mat
 dust_batch=MultiMeshInstance3D.new();dust_batch.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
 var mm:=MultiMesh.new();mm.transform_format=MultiMesh.TRANSFORM_3D;mm.use_colors=true;mm.mesh=quad;mm.instance_count=128;mm.visible_instance_count=0
 dust_batch.multimesh=mm;add_child(dust_batch)

func fragment_mesh(kind:int) -> ArrayMesh:
 var points:Array[Vector3]
 var faces:Array
 if kind==2:
  points=[Vector3(-.023,0,-.012),Vector3(.018,.002,-.006),Vector3(-.005,0,.028)]
  faces=[[0,1,2]]
 elif kind==1:
  points=[Vector3(-.012,-.003,-.035),Vector3(.01,-.003,-.028),Vector3(.012,.003,.033),Vector3(-.009,.003,.022)]
  faces=[[0,1,2],[0,2,3]]
 else:
  points=[Vector3(-.014,0,-.01),Vector3(.013,0,-.008),Vector3(0,0,.016),Vector3(0,.02,0)]
  faces=[[0,2,1],[0,1,3],[1,2,3],[2,0,3]]
 var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
 for face in faces:
  for i in face:st.add_vertex(points[i])
 st.generate_normals()
 return st.commit()

func dust_texture() -> Texture2D:
 var noise:=FastNoiseLite.new();noise.seed=540;noise.frequency=.1
 var image:=Image.create(96,96,false,Image.FORMAT_RGBA8)
 for y in range(96):
  for x in range(96):
   var r:=Vector2((x-47.5)/47.5,(y-47.5)/47.5).length()
   var alpha:=pow(maxf(0,1-r*r),2)*(.55+.45*noise.get_noise_2d(x,y))
   image.set_pixel(x,y,Color(1,1,1,alpha))
 return ImageTexture.create_from_image(image)

var trail_credit := 0.0
var previous_trail_speed := 0.0

func tyre_trail(dt:float,speed:float,surface:String,wet:bool) -> void:
 var pace:=absf(speed)
 var braking:=maxf(previous_trail_speed-pace,0.)/maxf(dt,.001)
 previous_trail_speed=pace
 if wet or surface=="mud" or pace<.7 or dt>.25:
  trail_credit=0.
  return
 var loose:=clampf(pace*.65,0.,8.) if surface=="laterite" else 0.
 trail_credit+=dt*(loose+minf(braking,5.)*minf(pace,2.))
 while trail_credit>=1.:
  trail_credit-=1.
  for hub in ["rear_left_wheel","rear_right_wheel"]:
   var point:Vector3=visual.nodes[hub].global_position
   var ground:float=terrain.height_at(point.x,point.z)
   if point.y-ground>.62 or clouds.size()>=112:continue
   point.y=ground+.09
   clouds.append({'p':point,'v':Vector3(rng.randf_range(-.22,.22),rng.randf_range(.18,.38),.15),'age':0.,'life':rng.randf_range(.8,1.45),'size':rng.randf_range(.28,.47),'color':Color(.67,.45,.27,.24)})

func spin_dust(at:Vector3,side:Vector3,ahead:Vector3,pace:float)->void:
 if clouds.size()>=112:return
 var velocity:=side*rng.randf_range(.12,.34)-ahead*minf(pace*.17,1.4)+Vector3.UP*rng.randf_range(.32,.66)
 clouds.append({'p':at+Vector3.UP*.08,'v':velocity,'age':0.,'life':rng.randf_range(.85,1.5),'size':rng.randf_range(.30,.51),'color':Color(.48,.31,.20,.32)})

func cloud(at:Vector3,normal:Vector3,strength:float,wet:bool,contact:bool=false) -> void:
 var count:=roundi((7+strength*17)*(.35 if wet else 1.0))
 var sideways:=Vector3(-normal.z,0,normal.x)
 for i in range(count):
  if clouds.size()>=128:clouds.pop_front()
  var velocity:=normal*rng.randf_range(.35,.8+strength)+sideways*rng.randf_range(-1.6,1.6)*(strength+.35)+Vector3.UP*rng.randf_range(.20,.5+strength*.9)
  var color:=Color(.40,.31,.20,.19+strength*.20) if not contact else Color(.52,.49,.42,.14+strength*.16)
  clouds.append({'p':at+normal*.22+sideways*rng.randf_range(-.14,.14)+Vector3.UP*rng.randf_range(0,.12),'v':velocity,'age':0.0,'life':rng.randf_range(1.0,1.7),'size':rng.randf_range(.25,.42)+strength*rng.randf_range(.20,.48),'color':color})

func add_piece(at:Vector3,normal:Vector3,strength:float,kind:int,color:Color) -> void:
 if debris.size()>=LIMIT:debris.pop_front()
 var sideways:=Vector3(-normal.z,0,normal.x)
 var velocity:=normal*rng.randf_range(.4,1.5+strength*2.5)+sideways*rng.randf_range(-1.2,1.2)*(strength+.25)+Vector3.UP*rng.randf_range(.6,1.3+strength*2.6)
 debris.append({'p':at+normal*.06+Vector3(rng.randf_range(-.04,.04),rng.randf_range(-.04,.04),rng.randf_range(-.04,.04)),'v':velocity,'rotation':Vector3(rng.randf()*TAU,rng.randf()*TAU,rng.randf()*TAU),'spin':Vector3(rng.randfn(0,7),rng.randfn(0,7),rng.randfn(0,7)),'scale':rng.randf_range(.5,1.3)*(1+strength*.5),'kind':kind,'color':color,'age':0.0,'life':rng.randf_range(2,3.4)})

func trigger(state:Dictionary) -> void:
 var events:Array=state.get('impacts',[])
 if events.is_empty():events=[state.get('impact',{})]
 for hit in events:emit_hit(state,hit)

func emit_hit(state:Dictionary,hit:Dictionary) -> void:
 var id:=int(hit.get('id',0))
 if id<=last_id:return
 last_id=id
 # Do not replay an old impact when reconnecting after a long pause.
 if float(state.look.time)-float(hit.get('time',state.look.time))>2:return
 var speed:=float(hit.get('speed',0))
 if speed<.35:return
 burst_count+=1
 var strength:=clampf(speed/11.0,.05,1)
 var at:=Vector3(float(hit.x),float(hit.get('y',.7)),float(hit.z))
 last_origin=at
 var normal:=Vector3(float(hit.get('nx',0)),float(hit.get('ny',.05)),float(hit.get('nz',1))).normalized()
 var wet:bool=state.get('wet',false) or hit.get('ground','tar')=='mud'
 var ground:float=terrain.height_at(at.x,at.z)
 if hit.get('zone','body')!='top':cloud(Vector3(at.x,ground+.09,at.z),normal,strength,wet)
 if hit.get('kind','wall')!='tree' and not wet:cloud(at+normal*.05,normal,strength,false,true)
 var wood:bool=hit.get('kind','wall') in ['tree','post']
 for i in range(roundi(5+strength*22)):
  var color:=Color('#6b5035') if wood else Color('#8a8070')
  color=color.lightened(rng.randf_range(-.15,.15))
  add_piece(at,normal,strength,1 if wood else 0,color)
 for i in range(roundi(4+strength*12)):
  add_piece(Vector3(at.x,ground+.12,at.z),normal,strength*.7,0,Color('#5b4c37') if not wet else Color('#443c2c'))
 for pane in hit.get('glass',[]):
  var name:='windscreen_pane' if pane=='windscreen' else 'mirror_glass_'+String(pane).trim_prefix('mirror-') if String(pane).begins_with('mirror-') else 'headlamp_lens_'+String(pane).trim_prefix('headlamp-') if String(pane).begins_with('headlamp-') else 'indicator_front_'+String(pane).trim_prefix('indicator-front-')
  if not visual.nodes.has(name):continue
  var mesh:MeshInstance3D=visual.nodes[name]
  var centre:=mesh.to_global(mesh.get_aabb().get_center())
  for i in range(roundi(12+strength*25)):add_piece(centre,normal,strength,2,Color(.66,.79,.76,.8))

func _process(dt:float) -> void:
 var step:=minf(dt,.05)
 var ground_cells:Dictionary={}
 for i in range(clouds.size()-1,-1,-1):
  var p:Dictionary=clouds[i]
  p.age+=dt
  if p.age>=p.life:clouds.remove_at(i);continue
  p.p+=p.v*step;p.v*=exp(-step*.7);p.v.y+=step*.12
 for i in range(debris.size()-1,-1,-1):
  var p:Dictionary=debris[i]
  p.age+=dt
  if p.age>=p.life:debris.remove_at(i);continue
  p.v.y-=9.81*step
  p.p+=p.v*step
  var cell:=Vector2i(roundi(p.p.x*4.),roundi(p.p.z*4.))
  if not ground_cells.has(cell):ground_cells[cell]=terrain.height_at(cell.x*.25,cell.y*.25)+.014
  var floor_y:float=ground_cells[cell]
  if p.p.y<floor_y:
   p.p.y=floor_y
   if p.v.y<-.45:p.v.y=-p.v.y*(.28 if p.kind!=2 else .18)
   else:p.v.y=0
   p.v.x*=exp(-step*8);p.v.z*=exp(-step*8);p.spin*=exp(-step*12)
  p.rotation+=p.spin*step
 draw_debris()

func draw_debris() -> void:
 var camera:Camera3D=get_viewport().get_camera_3d()
 var facing:Basis=camera.global_basis.orthonormalized() if camera else Basis.IDENTITY
 for i in range(clouds.size()):
  var p:Dictionary=clouds[i]
  var t:=float(p.age)/float(p.life)
  var size:=float(p.size)*lerpf(.18,1.45,t)
  dust_batch.multimesh.set_instance_transform(i,Transform3D(facing.scaled(Vector3.ONE*size),p.p))
  var color:Color=p.color;color.a*=dust_fade.sample(t).a
  dust_batch.multimesh.set_instance_color(i,color)
 dust_batch.multimesh.visible_instance_count=clouds.size()
 var counts:=[0,0,0]
 for p in debris:
  var kind:int=p.kind
  var mm:MultiMesh=batches[kind].multimesh
  mm.set_instance_transform(counts[kind],Transform3D(Basis.from_euler(p.rotation).scaled(Vector3.ONE*float(p.scale)),p.p))
  var color:Color=p.color
  color.a*=clampf((float(p.life)-float(p.age))/.55,0,1)
  mm.set_instance_color(counts[kind],color)
  counts[kind]+=1
 for kind in range(3):batches[kind].multimesh.visible_instance_count=counts[kind]
