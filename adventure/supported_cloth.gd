extends RefCounted
## Pose-specific garment positions solved offline against the full posed skin.
## Runtime only interpolates textures; original research caches stay untouched.
const BASE='res://adventure/assets/supported-cloth/'
var profiles:Dictionary={}
var material:ShaderMaterial
var active_profile=''
var vertex_count=0
var waist_texture:Texture2D
var active_phase=0.0
func setup(target:ShaderMaterial,expected_vertices:int)->void:
 material=target;vertex_count=expected_vertices
 if not FileAccess.file_exists(BASE+'manifest.json'):return
 var data=JSON.parse_string(FileAccess.get_file_as_string(BASE+'manifest.json'))
 if not data is Dictionary or int(data.get('vertex_count',0))!=expected_vertices:return
 if data.has('waist_weights'):
  var weights=FileAccess.get_file_as_bytes(BASE+String(data.waist_weights))
  if weights.size()==expected_vertices*4:
   waist_texture=ImageTexture.create_from_image(Image.create_from_data(expected_vertices,1,false,Image.FORMAT_RF,weights))
   material.set_shader_parameter('supported_waist_weights',waist_texture)
 for id in data.get('profiles',{}):
  var profile:Dictionary=data.profiles[id];var frames=int(profile.frames)
  var bytes=FileAccess.get_file_as_bytes(BASE+String(profile.file))
  if bytes.size()!=expected_vertices*frames*12:continue
  var texture=ImageTexture.create_from_image(Image.create_from_data(expected_vertices,frames,false,Image.FORMAT_RGBF,bytes))
  var references:Array[Transform3D]=[]
  if profile.has('waist_ref'):
   var values=FileAccess.get_file_as_bytes(BASE+String(profile.waist_ref)).to_float32_array()
   if values.size()==frames*12:
    for frame in range(frames):
     var i=frame*12
     references.append(Transform3D(Basis(Vector3(values[i],values[i+1],values[i+2]),Vector3(values[i+3],values[i+4],values[i+5]),Vector3(values[i+6],values[i+7],values[i+8])),Vector3(values[i+9],values[i+10],values[i+11])))
  profiles[id]={'frames':frames,'texture':texture,'waist_refs':references}
func clear()->void:
 active_profile=''
 if material:
  material.set_shader_parameter('supported_active',false)
  material.set_shader_parameter('supported_waist_delta',Transform3D.IDENTITY)
func apply(id:String,phase:float)->bool:
 if not profiles.has(id):return false
 var profile:Dictionary=profiles[id]
 if active_profile!=id:
  material.set_shader_parameter('supported_cache',profile.texture);material.set_shader_parameter('supported_frames',profile.frames)
 active_phase=clampf(phase,0,1)
 material.set_shader_parameter('supported_phase',active_phase);material.set_shader_parameter('supported_active',true);active_profile=id
 return true
func update_waist(current:Transform3D)->void:
 if active_profile.is_empty()or not waist_texture:return
 var references:Array=profiles[active_profile].get('waist_refs',[])
 if references.is_empty():return
 var phase=active_phase*(references.size()-1);var first=int(phase);var next=mini(first+1,references.size()-1)
 var reference:Transform3D=Transform3D(references[first]).interpolate_with(references[next],fposmod(phase,1))
 material.set_shader_parameter('supported_waist_delta',current*reference.affine_inverse())
