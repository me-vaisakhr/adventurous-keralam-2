extends Node3D
# Two planar reflected views, clipped at the mirror face to exclude the Jeep ahead.
var mirrors:Array[Dictionary]=[]
var clock:=0.0
func setup(visual:Node3D) -> void:
 for side in ['left','right']:
  var glass:MeshInstance3D=visual.nodes['mirror_glass_'+side]
  var bounds:=glass.get_aabb()
  var face:=MeshInstance3D.new()
  var quad:=QuadMesh.new()
  quad.size=Vector2(.106,.171)
  face.mesh=quad
  glass.add_child(face)
  face.position=bounds.get_center()+Vector3(0,0,bounds.size.z/2+.0008)
  var viewport:=SubViewport.new()
  viewport.size=Vector2i(192,304)
  viewport.world_3d=get_viewport().world_3d
  viewport.transparent_bg=false
  viewport.render_target_update_mode=SubViewport.UPDATE_DISABLED
  viewport.msaa_3d=Viewport.MSAA_DISABLED
  add_child(viewport)
  var camera:=Camera3D.new()
  viewport.add_child(camera)
  camera.current=true
  camera.keep_aspect=Camera3D.KEEP_HEIGHT
  var shader:=Shader.new()
  shader.code='''shader_type spatial;
render_mode unshaded;
uniform sampler2D reflection_tex : source_color, filter_linear;
void fragment(){vec2 uv=vec2(1.0-UV.x,UV.y);ALBEDO=texture(reflection_tex,uv).rgb*0.91;}
'''
  var material:=ShaderMaterial.new()
  material.shader=shader
  material.set_shader_parameter('reflection_tex',viewport.get_texture())
  face.material_override=material
  mirrors.append({'face':face,'viewport':viewport,'camera':camera,'next_update':0.})
func update(viewer:Camera3D,dt:float) -> void:
 clock+=dt

 for mirror in mirrors:
  var face:MeshInstance3D=mirror.face
  var viewport:SubViewport=mirror.viewport
  var camera:Camera3D=mirror.camera
  var basis:=face.global_basis.orthonormalized()
  var centre:=face.global_position
  var normal:=basis.z
  var eye:=viewer.global_position
  var distance:=normal.dot(eye-centre)
  if distance<=.015 or eye.distance_to(centre)>24 or not face.is_visible_in_tree() or not viewer.is_position_in_frustum(centre):
   viewport.render_target_update_mode=SubViewport.UPDATE_DISABLED
   continue
  if clock<float(mirror.next_update):continue
  var distance_to_viewer:=eye.distance_to(centre)
  mirror.next_update=clock+clampf(distance_to_viewer*.027,.05,.35)
  var reflected:=eye-2.0*distance*normal
  camera.global_transform=Transform3D(Basis(-basis.x,basis.y,-normal),reflected)
  var local_centre:=camera.to_local(centre)
  var near_clip:=distance+.003
  camera.set_frustum(.171*near_clip/distance,Vector2(local_centre.x,local_centre.y)*near_clip/distance,near_clip,150)
  viewport.render_target_update_mode=SubViewport.UPDATE_ONCE
