extends RefCounted
## An independent depth-tested marker for the areas the folded mundu covers.
## The actual body is retained. Cloth and shirt must occlude this surface.
const Surface=preload('res://adventure/tests/skinned_surface_audit.gd')
static func mesh(person)->ArrayMesh:
 var data=Surface.skin_geometry(person,['thigh_','pelvis'])
 var vertices=PackedVector3Array();var keep:Dictionary={}
 for index in range(data.points.size()):
  var label:String=data.labels[index];var point:Vector3=data.points[index]
  var selected=false;var centre=person.world_point('pelvis')
  if label.begins_with('thigh_'):
   var side='l'if label.ends_with('_l')else 'r'
   var hip=person.world_point('thigh_'+side);var knee=person.world_point('calf_'+side);var line=knee-hip
   var t=(point-hip).dot(line)/line.length_squared();selected=t>=-.03 and t<=.67;centre=hip+line*clampf(t,0,1)
  elif label=='pelvis':
   var local=person.rig.to_local(point);var pelvis=person.rig.to_local(centre)
   selected=local.y<pelvis.y+.03
  if selected:keep[index]=point+(point-centre).normalized()*.0005
 for triangle in range(0,data.indices.size(),3):
  var a=int(data.indices[triangle]);var b=int(data.indices[triangle+1]);var c=int(data.indices[triangle+2])
  if keep.has(a)and keep.has(b)and keep.has(c):vertices.append_array(PackedVector3Array([keep[a],keep[b],keep[c]]))
 var arrays=[];arrays.resize(Mesh.ARRAY_MAX);arrays[Mesh.ARRAY_VERTEX]=vertices
 var result=ArrayMesh.new();result.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays);return result
static func material()->ShaderMaterial:
 var result=ShaderMaterial.new();var shader=Shader.new()
 shader.code='shader_type spatial;render_mode unshaded,cull_disabled,fog_disabled;void fragment(){ALBEDO=vec3(1,0,1);}'
 result.shader=shader;return result
static func exposed_pixels(image:Image)->int:
 image.convert(Image.FORMAT_RGBA8);var bytes=image.get_data();var exposed=0
 for index in range(0,bytes.size(),4):
  if bytes[index]>240 and bytes[index+1]<40 and bytes[index+2]>240:exposed+=1
 return exposed
