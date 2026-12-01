extends SceneTree
## Calibrate the independent steering oracle against the delivered GLB mesh.
## The 5 mm requirement is fixed; rounding the fixture must not relax it.

const Surface = preload('res://adventure/tests/skinned_surface_audit.gd')
const REQUIRED_CLEARANCE = .005
var failures: Array[String] = []
var evaluate = Callable(Surface, 'steering_local_distances')

func check(ok: bool, label: String) -> void:
 print(('PASS ' if ok else 'FAIL ') + label)
 if not ok: failures.append(label)

func _initialize() -> void:
 call_deferred('run')

func oracle(point: Vector3) -> Dictionary:
 if evaluate.is_valid(): return evaluate.call(point)
 # Keep the numerical regression executable against the previous helper.
 return Surface.steering_clearance({'points': PackedVector3Array([point]), 'indices': PackedInt32Array([0, 0, 0])}, Transform3D.IDENTITY, Transform3D.IDENTITY)

func actual_distance(point: Vector3, geometry: Dictionary) -> float:
 var nearest = INF
 var points: PackedVector3Array = geometry.points
 var indices: PackedInt32Array = geometry.indices
 for triangle in range(0, indices.size(), 3):
  var closest = Surface._closest_triangle(point, points[indices[triangle]], points[indices[triangle + 1]], points[indices[triangle + 2]])
  nearest = minf(nearest, point.distance_to(closest))
 return nearest

func run() -> void:
 var model = load('res://assets/monsoon-jeep.glb').instantiate()
 root.add_child(model)
 await process_frame
 var wheel = model.find_child('steering_wheel', true, false)
 var inverse: Transform3D = wheel.global_transform.affine_inverse()
 var geometry = {}
 for part in ['rim', 'disk', 'hub']:
  geometry[part] = {'points': PackedVector3Array(), 'indices': PackedInt32Array()}
 for node in wheel.find_children('*', 'MeshInstance3D', true, false):
  for surface in range(node.mesh.get_surface_count()):
   var arrays = node.mesh.surface_get_arrays(surface)
   var points = PackedVector3Array()
   for point in arrays[Mesh.ARRAY_VERTEX]: points.append(inverse * node.to_global(point))
   var indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
   for triangle in range(0, indices.size(), 3):
    var radial = 0.0
    for corner in range(3):
     var point = points[indices[triangle + corner]]
     radial = maxf(radial, Vector2(point.x, point.z).length())
    var part = 'disk' if String(node.name).contains('Nickel') else ('hub' if radial < .05 else 'rim')
    var offset: int = geometry[part].points.size()
    for corner in range(3):
     geometry[part].points.append(points[indices[triangle + corner]])
     geometry[part].indices.append(offset + corner)
 for part in geometry:
  check(geometry[part].indices.size() > 0, 'actual imported ' + part + ' triangles are present')

 var spoke_point = Vector3(.08, .014, 0)
 var spoke_actual = actual_distance(spoke_point, geometry.disk)
 var spoke_oracle = float(oracle(spoke_point).disk)
 check(spoke_actual > .0059 and spoke_actual < .0061, 'actual spoke has 6 mm clearance at the thin axial face')
 check(spoke_oracle >= REQUIRED_CLEARANCE and absf(spoke_oracle - spoke_actual) < .00003, 'oracle preserves the real 6 mm spoke gap without a fat disk')

 var horn_point = Vector3(0, .021, 0)
 var horn_actual = actual_distance(horn_point, geometry.hub)
 var horn_oracle = float(oracle(horn_point).get('hub', INF))
 check(horn_actual > .0039 and horn_actual < .0041, 'actual horn-button interior is 4 mm from its face')
 check(horn_oracle < 0 and absf(horn_oracle + horn_actual) < .00003, 'oracle detects the separate horn-button solid')

 var inner_angle = PI / 64.0
 var inner_point = Vector3(cos(inner_angle), 0, sin(inner_angle)) * (.2039 - .012 - REQUIRED_CLEARANCE)
 var inner_actual = actual_distance(inner_point, geometry.rim)
 var inner_oracle = float(oracle(inner_point).rim)
 check(inner_actual < REQUIRED_CLEARANCE and inner_actual > .0047, 'actual inner rim facet leaves less than the required 5 mm')
 check(inner_oracle < REQUIRED_CLEARANCE and absf(inner_oracle - inner_actual) < .00003, 'oracle retains the full 5 mm margin at the faceted inner rim')

 check(evaluate.is_valid(), 'steering oracle exposes calibrated local distances for mesh and lock regressions')
 var largest_outside = {'rim': -INF, 'disk': -INF, 'hub': -INF}
 var largest_lock_error = 0.0
 var samples = 0
 if evaluate.is_valid():
  for part in geometry:
   var points: PackedVector3Array = geometry[part].points
   var indices: PackedInt32Array = geometry[part].indices
   for triangle in range(0, indices.size(), 3):
    var a = points[indices[triangle]]
    var b = points[indices[triangle + 1]]
    var c = points[indices[triangle + 2]]
    # Include facet interiors: vertex-only calibration misses the inner rim.
    for i in range(9):
     for j in range(9 - i):
      var point = a * (i / 8.0) + b * (j / 8.0) + c * (1 - (i + j) / 8.0)
      var distance = float(evaluate.call(point)[part])
      largest_outside[part] = maxf(largest_outside[part], distance)
      samples += 1
    for angle in [-8.8, -2.4, -.2, .65, 3.4, 8.8]:
     var rotated = Basis(Vector3.UP, angle) * a
     largest_lock_error = maxf(largest_lock_error, absf(float(evaluate.call(rotated)[part]) - float(evaluate.call(a)[part])))
   check(float(largest_outside[part]) <= .000001, 'swept ' + part + ' oracle contains actual vertices and facet interiors at every lock')
  check(largest_lock_error < .000001, 'full steering sweep is invariant across both locks and multiple turns')
 print('STEERING_ORACLE_MEASUREMENTS ', {'spoke_actual_mm': spoke_actual * 1000, 'spoke_oracle_mm': spoke_oracle * 1000, 'horn_actual_mm': horn_actual * 1000, 'horn_oracle_mm': horn_oracle * 1000, 'inner_rim_actual_mm': inner_actual * 1000, 'inner_rim_oracle_mm': inner_oracle * 1000, 'largest_mesh_outside_m': largest_outside, 'largest_lock_error_m': largest_lock_error, 'actual_triangle_samples': samples})
 print('STEERING_ORACLE_FAILURES ', failures)
 quit(0 if failures.is_empty() else 1)
