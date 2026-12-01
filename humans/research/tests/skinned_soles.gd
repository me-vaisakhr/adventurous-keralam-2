extends SceneTree
var skeleton:Skeleton3D
var player:AnimationPlayer
var meshes:Array[MeshInstance3D]=[]
func _initialize()->void:call_deferred("_run")
func _find(node:Node)->void:
 if node is Skeleton3D:skeleton=node
 if node is AnimationPlayer:player=node
 if node is MeshInstance3D and String(node.name).contains("StudyBody"):meshes.append(node)
 for child in node.get_children():_find(child)
func _run()->void:
 var actor=load("res://humans/research/assets/recorded-actor.glb").instantiate();root.add_child(actor);_find(actor)
 var refs:Array=JSON.parse_string(FileAccess.get_file_as_string("res://humans/research/assets/joint-reference.json"))
 for reference in refs:
  var animation:StringName
  for name in player.get_animation_list():
   if String(name).contains(reference.label):animation=name
  player.play(animation);player.pause()
  var worst:=0.0;var maximum_clearance:=0.0
  for frame in range(reference.frames.size()):
   player.seek(float(frame+1)/60,true);skeleton.force_update_all_bone_transforms();var low:=100.0
   for instance in meshes:
    var transforms:Array[Transform3D]=[]
    for bind in range(instance.skin.get_bind_count()):
     var bone=instance.skin.get_bind_bone(bind)
     if bone<0:bone=skeleton.find_bone(instance.skin.get_bind_name(bind))
     transforms.append(skeleton.global_transform*skeleton.get_bone_global_pose(bone)*instance.skin.get_bind_pose(bind))
    for surface in range(instance.mesh.get_surface_count()):
     var data=instance.mesh.surface_get_arrays(surface);var vertices:PackedVector3Array=data[Mesh.ARRAY_VERTEX];var bones:PackedInt32Array=data[Mesh.ARRAY_BONES];var weights:PackedFloat32Array=data[Mesh.ARRAY_WEIGHTS];var influences=bones.size()/vertices.size()
     var indices:PackedInt32Array=data[Mesh.ARRAY_INDEX]
     for i in indices if not indices.is_empty() else range(vertices.size()):
      var point:=Vector3.ZERO
      for k in range(influences):point+=transforms[bones[i*influences+k]]*vertices[i]*weights[i*influences+k]
      low=min(low,point.y)
   worst=max(worst,abs(low-float(reference.frames[frame].lowest_sole)));maximum_clearance=max(maximum_clearance,low)
   if reference.label=="Walk":assert(abs(low-.003)<.0005,"Walking sole lost contact")
  print("SKINNED_SOLES ",reference.label," worst_reference_error_m ",worst," max_clearance_m ",maximum_clearance)
  assert(worst<.0005,"Skinned sole differs from Blender")
  if reference.label=="Jog":assert(maximum_clearance>.01,"Jog must have a flight phase")
 print("SKINNED_SOLES_PASS");quit()
