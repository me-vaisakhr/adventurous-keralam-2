extends RefCounted
var jeep:Node3D
var bindings:Array=[]
static func roll_point(point:Vector3,role:int,amount:float)->Vector3:
 var bottom=1.14 if role==4 else 1.16;var top=1.755 if role==4 else 1.835
 var edge=lerpf(bottom,top,clampf(amount,0,1));var p=point
 if p.y>=edge or amount<.0001:return p
 var radius=.012+.032*sqrt(amount);var angle=(edge-p.y)/radius;p.y=edge+radius*sin(angle)
 if role==4:p.z+=radius*(1-cos(angle))
 else:p.x+=(-1 if role==2 else 1)*radius*(1-cos(angle))
 return p
func setup(vehicle:Node3D)->void:
 jeep=vehicle
 for side in ['left','right','rear']:
  var root:Node3D=jeep.nodes.get('curtain_'+side)
  if not root:continue
  var role=4 if side=='rear'else 2 if side=='left'else 3
  for node in root.find_children('*','MeshInstance3D',true,false):
   if String(node.name).begins_with('fixed_'):continue
   var originals:Array=[];var materials:Array=[]
   var transform=jeep.nodes.body.global_transform.affine_inverse()*node.global_transform
   for surface in range(node.mesh.get_surface_count()):
    var source:Material=node.get_active_material(surface);originals.append(node.get_surface_override_material(surface))
    var material=ShaderMaterial.new();material.shader=load('res://adventure/canvas_roll.gdshader')
    var window=('window'in String(node.name).to_lower())or(source!=null and 'window'in source.resource_name.to_lower())
    material.set_shader_parameter('clear_window',window);material.set_shader_parameter('woven',load('res://assets/canvas-weave.png'));material.set_shader_parameter('role',role)
    material.set_shader_parameter('part_to_body',transform);material.set_shader_parameter('body_to_part',transform.affine_inverse());materials.append(material)
   # Rolled vertices can rise above the unrolled panel's authored AABB.
   var bounds=node.mesh.get_aabb()
   for corner in range(8):
    var point=transform*(bounds.position+Vector3(bounds.size.x if corner&1 else 0,bounds.size.y if corner&2 else 0,bounds.size.z if corner&4 else 0))
    bounds=bounds.expand(transform.affine_inverse()*roll_point(point,role,1.0))
   node.custom_aabb=bounds.grow(.06)
   bindings.append({'node':node,'originals':originals,'materials':materials,'side':side})
func apply(action:String,amount:float,wet:bool)->void:
 var sides=['rear']if action=='rear-curtain'else ['left','right']
 for side in sides:
  jeep.nodes['curtain_'+side].visible=amount<.999;jeep.nodes['curtain_roll_'+side].visible=amount>.95
 for binding in bindings:
  if binding.side not in sides:continue
  for surface in range(binding.materials.size()):
   var material:ShaderMaterial=binding.materials[surface];material.set_shader_parameter('roll_amount',amount);material.set_shader_parameter('wet',wet)
   binding.node.set_surface_override_material(surface,material)
func clear()->void:
 for binding in bindings:
  for surface in range(binding.originals.size()):binding.node.set_surface_override_material(surface,binding.originals[surface])
