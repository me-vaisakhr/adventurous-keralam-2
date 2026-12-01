extends RefCounted
## Test-only readout of the rendered skin and cached cloth surfaces.
## Collision predicates below use fixture geometry, independently of the pose
## solver. Sampling triangle interiors catches cloth spanning a clear pair of
## vertices and the several millimetres missed by bone/vertex-only checks.

static var _cloth_caches: Dictionary = {}

# Cross-section of the full rotational sweep of the authored 64 x 12 torus.
# Outer facets reach their vertex radii; the inner facets reach the midpoint
# of a major segment, hence cos(PI / 64). A smooth torus misses that inner
# surface by .237 mm. The 10 micrometre guard contains GLB quantization.
const _RIM_PROFILE = [
 Vector2(.2039, -.012), Vector2(.2099, -.0103923048454),
 Vector2(.2142923048454, -.006), Vector2(.2159, 0),
 Vector2(.2142923048454, .006), Vector2(.2099, .0103923048454),
 Vector2(.2039, .012), Vector2(.2036543935202, .012),
 Vector2(.1976616207830, .0103923048454), Vector2(.1932746066611, .006),
 Vector2(.1916688480458, 0), Vector2(.1932746066611, -.006),
 Vector2(.1976616207830, -.0103923048454), Vector2(.2036543935202, -.012)
]

static func skin_geometry(person, prefixes: Array = ['thigh_', 'calf_']) -> Dictionary:
 var mesh: MeshInstance3D = person.actor.find_child('StudyBody', true, false)
 var transforms: Array[Transform3D] = []
 var names: Array[String] = []
 for i in range(mesh.skin.get_bind_count()):
  var bone = mesh.skin.get_bind_bone(i)
  if bone < 0: bone = person.rig.find_bone(mesh.skin.get_bind_name(i))
  transforms.append(person.rig.global_transform * person.rig.get_bone_global_pose(bone) * mesh.skin.get_bind_pose(i))
  names.append(person.rig.get_bone_name(bone))
 var points = PackedVector3Array()
 var labels: Array[String] = []
 var indices = PackedInt32Array()
 for surface in range(mesh.mesh.get_surface_count()):
  var arrays = mesh.mesh.surface_get_arrays(surface)
  var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
  var bones = arrays[Mesh.ARRAY_BONES]
  var weights = arrays[Mesh.ARRAY_WEIGHTS]
  var influences = int(bones.size() / vertices.size())
  var offset = points.size()
  for vertex in range(vertices.size()):
   var point = Vector3.ZERO
   var label = ''
   var highest = -1.0
   for influence in range(influences):
    var index = vertex * influences + influence
    var weight = float(weights[index])
    var binding = int(bones[index])
    point += (transforms[binding] * vertices[vertex]) * weight
    if weight > highest:
     highest = weight
     label = names[binding]
   points.append(point)
   labels.append(label)
  var source_indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
  for triangle in range(0, source_indices.size(), 3):
   var kept = prefixes.is_empty()
   for corner in range(3):
    var label = labels[offset + source_indices[triangle + corner]]
    for prefix in prefixes:
     if label.begins_with(String(prefix)): kept = true
   if kept:
    for corner in range(3): indices.append(offset + source_indices[triangle + corner])
 return {'points': points, 'indices': indices, 'labels': labels}

static func _cached(person, label: String, phase: float, uv: Vector2) -> Vector3:
 var profile: Dictionary = person.profiles[label]
 if not _cloth_caches.has(label):
  _cloth_caches[label] = FileAccess.get_file_as_bytes(person.ROOT + String(profile.file)).to_float32_array()
 var values: PackedFloat32Array = _cloth_caches[label]
 var rows = int(profile.rows)
 var row = clampf(uv.y, 0, 1) * (rows - 1)
 var a = int(row)
 var b = mini(a + 1, rows - 1)
 var column = int(round(clampf(uv.x, 0, 1) * 96))
 var frame = clampf(phase, 0, 1) * (int(profile.frames) - 1)
 var first = int(frame)
 var next = mini(first + 1, int(profile.frames) - 1)
 var samples: Array[Vector3] = []
 for time in [first, next]:
  var ia = ((time * rows + a) * 97 + column) * 3
  var ib = ((time * rows + b) * 97 + column) * 3
  samples.append(Vector3(values[ia], values[ia + 1], values[ia + 2]).lerp(Vector3(values[ib], values[ib + 1], values[ib + 2]), fposmod(row, 1)))
 return samples[0].lerp(samples[1], fposmod(frame, 1))

static func _texture_data(texture) -> Dictionary:
 if not texture is Texture2D: return {'valid': false, 'error': 'missing texture'}
 var image: Image = texture.get_image()
 if not image or image.get_format() != Image.FORMAT_RGBF:
  return {'valid': false, 'error': 'cache is not RGBF'}
 var values = image.get_data().to_float32_array()
 if values.size() != image.get_width() * image.get_height() * 3:
  return {'valid': false, 'error': 'cache byte count does not match image dimensions'}
 return {'valid': true, 'values': values, 'width': image.get_width(), 'height': image.get_height()}

static func _texel(data: Dictionary, column: int, frame: int) -> Vector3:
 var offset = (frame * int(data.width) + column) * 3
 var values: PackedFloat32Array = data.values
 return Vector3(values[offset], values[offset + 1], values[offset + 2])

static func _waist_weights(texture, width: int) -> Dictionary:
 if not texture is Texture2D: return {'valid': false, 'error': 'missing supported waist weights'}
 var image: Image = texture.get_image()
 if not image or image.get_format() != Image.FORMAT_RF or image.get_width() != width or image.get_height() != 1:
  return {'valid': false, 'error': 'supported waist weights must be one RF row matching garment vertices'}
 var values = image.get_data().to_float32_array()
 if values.size() != width: return {'valid': false, 'error': 'supported waist weight byte count is invalid'}
 return {'valid': true, 'values': values}

static func _sample_cache(data: Dictionary, rows: int, frames: int, phase: float, uv: Vector2) -> Vector3:
 var row = clampf(uv.y, 0, 1) * (rows - 1)
 var a = int(row)
 var b = mini(a + 1, rows - 1)
 var column = int(round(clampf(uv.x, 0, 1) * 96))
 var frame = clampf(phase, 0, 1) * (frames - 1)
 var first = int(frame)
 var next = mini(first + 1, frames - 1)
 var p = _texel(data, a * 97 + column, first).lerp(_texel(data, b * 97 + column, first), fposmod(row, 1))
 var q = _texel(data, a * 97 + column, next).lerp(_texel(data, b * 97 + column, next), fposmod(row, 1))
 return p.lerp(q, fposmod(frame, 1))

static func _legacy_position(state: Dictionary, coordinate: Vector2) -> Vector3:
 var previous = _sample_cache(state.previous, state.previous_rows, state.previous_frames, state.previous_phase, coordinate)
 var current = _sample_cache(state.current, state.current_rows, state.current_frames, state.phase, coordinate)
 var point = previous.lerp(current, state.blend)
 var base: Vector3 = point + state.offset
 if float(state.fit) > .001:
  var fitted: Vector3 = (state.right * point).lerp(state.left * point, smoothstep(-.10, .10, point.x))
  var correction = fitted - base
  correction *= minf(1, .16 / maxf(correction.length(), .0001))
  base += correction * smoothstep(.10, .75, coordinate.y) * float(state.fit)
 return base

static func cloth_geometry(person) -> Dictionary:
 # Read the same RGBF texels and shader uniforms as the delivered shader.
 # The independent collision predicates do not use any baker support cage.
 var arrays = person.cloth.mesh.surface_get_arrays(0)
 var uv: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV]
 var uv2: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV2] if arrays[Mesh.ARRAY_TEX_UV2] != null else PackedVector2Array()
 var points = PackedVector3Array()
 var supported = bool(person.cotton.get_shader_parameter('supported_active'))
 var result = {'points': points, 'indices': arrays[Mesh.ARRAY_INDEX], 'uv': uv, 'uv2': uv2, 'valid': false, 'source': 'supported' if supported else 'legacy', 'error': ''}
 if uv2.size() != uv.size():
  result.error = 'garment UV2 vertex indices are missing'
  return result
 if supported:
  var data = _texture_data(person.cotton.get_shader_parameter('supported_cache'))
  var waist = _waist_weights(person.cotton.get_shader_parameter('supported_waist_weights'), uv.size())
  if not waist.valid:
   result.error = waist.error
   return result
  var waist_delta_value = person.cotton.get_shader_parameter('supported_waist_delta')
  var waist_delta: Transform3D = waist_delta_value if waist_delta_value is Transform3D else Transform3D.IDENTITY
  var frames = int(person.cotton.get_shader_parameter('supported_frames'))
  if not data.valid or frames < 1 or int(data.get('width', 0)) != uv.size() or int(data.get('height', 0)) != frames:
   result.error = 'supported cache dimensions/format do not match garment vertices and frames'
   return result
  var phase = clampf(float(person.cotton.get_shader_parameter('supported_phase')), 0, 1) * (frames - 1)
  var first = int(phase)
  var next = mini(first + 1, frames - 1)
  for vertex in range(uv.size()):
   var index = int(round(uv2[vertex].x))
   if index < 0 or index >= int(data.width):
    result.error = 'supported UV2 index outside cache'
    return result
   var local = _texel(data, index, first).lerp(_texel(data, index, next), fposmod(phase, 1))
   local = local.lerp(waist_delta * local, clampf(float(waist.values[index]), 0, 1))
   if not local.is_finite():
    result.error = 'supported cache contains non-finite positions'
    return result
   points.append(person.cloth.to_global(local))
  result['frames'] = frames
  result['phase'] = float(person.cotton.get_shader_parameter('supported_phase'))
 else:
  var state = {
   'current': _texture_data(person.cotton.get_shader_parameter('current_cache')),
   'previous': _texture_data(person.cotton.get_shader_parameter('previous_cache')),
   'current_rows': int(person.cotton.get_shader_parameter('current_rows')),
   'previous_rows': int(person.cotton.get_shader_parameter('previous_rows')),
   'current_frames': int(person.cotton.get_shader_parameter('current_frames')),
   'previous_frames': int(person.cotton.get_shader_parameter('previous_frames')),
   'phase': float(person.cotton.get_shader_parameter('phase')),
   'previous_phase': float(person.cotton.get_shader_parameter('previous_phase')),
   'blend': float(person.cotton.get_shader_parameter('transition')),
   'offset': person.cotton.get_shader_parameter('cloth_offset'),
   'left': person.cotton.get_shader_parameter('thigh_delta_l'),
   'right': person.cotton.get_shader_parameter('thigh_delta_r'),
   'fit': float(person.cotton.get_shader_parameter('pose_fit'))
  }
  for prefix in ['current', 'previous']:
   var data: Dictionary = state[prefix]
   if not data.valid or int(data.get('width', 0)) != int(state[prefix + '_rows']) * 97 or int(data.get('height', 0)) != int(state[prefix + '_frames']):
    result.error = prefix + ' legacy cache dimensions/format are invalid'
    return result
  for vertex in range(uv.size()):
   var coordinate = uv[vertex]
   var local: Vector3
   if uv2[vertex].y >= 0:
    # fallback_at() interpolates the two already-fitted endpoint positions.
    local = _legacy_position(state, Vector2(64.0 / 96.0, coordinate.y)).lerp(_legacy_position(state, Vector2(0, coordinate.y)), uv2[vertex].y)
   else: local = _legacy_position(state, coordinate)
   if not local.is_finite():
    result.error = 'legacy cache produced non-finite positions'
    return result
   points.append(person.cloth.to_global(local))
 result.points = points
 result.valid = true
 return result

static func _column_distance(point: Vector3) -> float:
 # Measured batched body__Oiled_chassis_steel column: 48 welded vertices,
 # bounds (.352,.986,-.381)..(.388,1.249,-.0684), radius .018 m.
 var lower = Vector3(.37, 1.0, -.3697)
 var upper = Vector3(.37, 1.235, -.0797)
 var line = upper - lower
 var relative = point - (lower + upper) * .5
 var along = relative.dot(line.normalized())
 var radial = sqrt(maxf(0, relative.length_squared() - along * along))
 var q = Vector2(radial - .018, absf(along) - line.length() * .5)
 return Vector2(maxf(q.x, 0), maxf(q.y, 0)).length() + minf(maxf(q.x, q.y), 0)

static func _rim_distance(point: Vector2) -> float:
 var nearest_squared = INF
 var inside = true
 for i in range(_RIM_PROFILE.size()):
  var a: Vector2 = _RIM_PROFILE[i]
  var edge: Vector2 = _RIM_PROFILE[(i + 1) % _RIM_PROFILE.size()] - a
  var relative = point - a
  var closest = a + edge * clampf(relative.dot(edge) / edge.length_squared(), 0, 1)
  nearest_squared = minf(nearest_squared, point.distance_squared_to(closest))
  if edge.cross(relative) < 0: inside = false
 return sqrt(nearest_squared) * (-1 if inside else 1) - .000010

static func _rounded_axial_cylinder_distance(point: Vector2, radius: float, half_height: float, bevel: float) -> float:
 var q = Vector2(point.x - (radius - bevel), absf(point.y) - (half_height - bevel))
 return Vector2(maxf(q.x, 0), maxf(q.y, 0)).length() + minf(maxf(q.x, q.y), 0) - bevel

static func steering_local_distances(point: Vector3) -> Dictionary:
 var radial = Vector2(point.x, point.z).length()
 # The three authored .008 m radius spokes have .002 m end bevels.
 # Their rotational sweep is this rounded axial cylinder, not a rim-sized
 # .012 m thick disk. A separate horn button occupies the positive axle side.
 return {
  'rim': _rim_distance(Vector2(radial, point.y)),
  'disk': _rounded_axial_cylinder_distance(Vector2(radial, point.y), .194096, .0080002, .002),
  'hub': _rounded_axial_cylinder_distance(Vector2(radial, point.y - .019), .0250056, .0060002, .002)
 }

static func steering_clearance(geometry: Dictionary, wheel: Transform3D, body: Transform3D) -> Dictionary:
 var minima = {'rim': INF, 'disk': INF, 'hub': INF, 'column': INF}
 var at = {'rim': Vector3.ZERO, 'disk': Vector3.ZERO, 'hub': Vector3.ZERO, 'column': Vector3.ZERO}
 var samples_at = {'rim': {}, 'disk': {}, 'hub': {}, 'column': {}}
 var vertices: PackedVector3Array = geometry.points
 var indices: PackedInt32Array = geometry.indices
 var uv: PackedVector2Array = geometry.get('uv', PackedVector2Array())
 var uv2: PackedVector2Array = geometry.get('uv2', PackedVector2Array())
 var inverse_wheel = wheel.affine_inverse()
 var inverse_body = body.affine_inverse()
 var samples = 0
 for triangle in range(0, indices.size(), 3):
  var ids = [indices[triangle], indices[triangle + 1], indices[triangle + 2]]
  var a = inverse_wheel * vertices[indices[triangle]]
  var b = inverse_wheel * vertices[indices[triangle + 1]]
  var c = inverse_wheel * vertices[indices[triangle + 2]]
  # A uniform 8-division lattice samples actual triangle interiors, with the
  # same fixed resolution for skin and garment (including wrapped seam).
  for i in range(9):
   for j in range(9 - i):
    var point = a * (i / 8.0) + b * (j / 8.0) + c * (1 - (i + j) / 8.0)
    var distances = steering_local_distances(point)
    distances['column'] = _column_distance(inverse_body * (wheel * point))
    for part in minima:
     if float(distances[part]) < float(minima[part]):
      minima[part] = distances[part]
      at[part] = inverse_body * (wheel * point)
      var sample = {'vertices': ids, 'uv': Vector2.ZERO, 'seam': -1.0}
      var weights = Vector3(i / 8.0, j / 8.0, 1 - (i + j) / 8.0)
      if uv.size() == vertices.size(): sample.uv = uv[ids[0]] * weights.x + uv[ids[1]] * weights.y + uv[ids[2]] * weights.z
      if uv2.size() == vertices.size() and minf(uv2[ids[0]].y, minf(uv2[ids[1]].y, uv2[ids[2]].y)) >= 0:
       sample.seam = uv2[ids[0]].y * weights.x + uv2[ids[1]].y * weights.y + uv2[ids[2]].y * weights.z
      samples_at[part] = sample
    samples += 1
 minima['at'] = at
 minima['sample'] = samples_at
 minima['samples'] = samples
 return minima

static func pedal_gap(geometry: Dictionary, side: String, pad: MeshInstance3D) -> float:
 # Distance to the actual rubber mesh bounds in its authored local frame.
 # Rounded corners make this a reach bound; the 20 mm tolerance is larger
 # than their bevel, and the pose solver must also reach its ankle target.
 var bounds = pad.get_aabb()
 var gap = INF
 for i in range(geometry.points.size()):
  if geometry.labels[i] not in ['foot_' + side, 'ball_' + side]: continue
  var point: Vector3 = pad.to_local(geometry.points[i])
  var nearest = Vector3(clampf(point.x, bounds.position.x, bounds.end.x), clampf(point.y, bounds.position.y, bounds.end.y), clampf(point.z, bounds.position.z, bounds.end.z))
  gap = minf(gap, point.distance_to(nearest))
 return gap

static func _closest_triangle(point: Vector3, a: Vector3, b: Vector3, c: Vector3) -> Vector3:
 var ab = b - a
 var ac = c - a
 var ap = point - a
 var d1 = ab.dot(ap)
 var d2 = ac.dot(ap)
 if d1 <= 0 and d2 <= 0: return a
 var bp = point - b
 var d3 = ab.dot(bp)
 var d4 = ac.dot(bp)
 if d3 >= 0 and d4 <= d3: return b
 var vc = d1 * d4 - d3 * d2
 if vc <= 0 and d1 >= 0 and d3 <= 0: return a + ab * (d1 / (d1 - d3))
 var cp = point - c
 var d5 = ab.dot(cp)
 var d6 = ac.dot(cp)
 if d6 >= 0 and d5 <= d6: return c
 var vb = d5 * d2 - d1 * d6
 if vb <= 0 and d2 >= 0 and d6 <= 0: return a + ac * (d2 / (d2 - d6))
 var va = d3 * d6 - d5 * d4
 if va <= 0 and d4 - d3 >= 0 and d5 - d6 >= 0:
  return b + (c - b) * ((d4 - d3) / ((d4 - d3) + (d5 - d6)))
 var denominator = 1 / (va + vb + vc)
 return a + ab * (vb * denominator) + ac * (vc * denominator)

static func _box_distance_squared(point: Vector3, bounds: AABB) -> float:
 var nearest = Vector3(clampf(point.x, bounds.position.x, bounds.end.x), clampf(point.y, bounds.position.y, bounds.end.y), clampf(point.z, bounds.position.z, bounds.end.z))
 return point.distance_squared_to(nearest)

static func _skin_tree(triangles: Array, faces: Array) -> Dictionary:
 var bounds: AABB = triangles[faces[0]].bounds
 for face in faces: bounds = bounds.merge(triangles[face].bounds)
 if faces.size() <= 12: return {'bounds': bounds, 'faces': faces}
 var axis = 0
 if bounds.size.y > bounds.size.x: axis = 1
 if bounds.size.z > bounds.size[axis]: axis = 2
 var middle = bounds.get_center()[axis]
 var left: Array = []
 var right: Array = []
 for face in faces:
  if triangles[face].bounds.get_center()[axis] < middle: left.append(face)
  else: right.append(face)
 if left.is_empty() or right.is_empty():
  left = faces.slice(0, faces.size() / 2)
  right = faces.slice(faces.size() / 2)
 return {'bounds': bounds, 'left': _skin_tree(triangles, left), 'right': _skin_tree(triangles, right)}

static func _nearest_skin(point: Vector3, triangles: Array, tree: Dictionary) -> Dictionary:
 var best = INF
 var face = -1
 var nearest = Vector3.ZERO
 var pending: Array = [tree]
 while not pending.is_empty():
  var node: Dictionary = pending.pop_back()
  if _box_distance_squared(point, node.bounds) >= best: continue
  if node.has('faces'):
   for index in node.faces:
    var triangle: Dictionary = triangles[index]
    if _box_distance_squared(point, triangle.bounds) >= best: continue
    var closest = _closest_triangle(point, triangle.a, triangle.b, triangle.c)
    var distance = point.distance_squared_to(closest)
    if distance < best:
     best = distance
     nearest = closest
     face = index
  else:
   var left_first = _box_distance_squared(point, node.left.bounds) < _box_distance_squared(point, node.right.bounds)
   pending.append(node.right if left_first else node.left)
   pending.append(node.left if left_first else node.right)
 return {'distance_squared': best, 'point': nearest, 'face': face}

static func _ray_box(point: Vector3, inverse_direction: Vector3, bounds: AABB) -> bool:
 var near = -INF
 var far = INF
 for axis in range(3):
  var first = (bounds.position[axis] - point[axis]) * inverse_direction[axis]
  var last = (bounds.end[axis] - point[axis]) * inverse_direction[axis]
  near = maxf(near, minf(first, last))
  far = minf(far, maxf(first, last))
 return far >= maxf(near, 0)

static func _ray_skin_parity(point: Vector3, triangles: Array, tree: Dictionary, direction: Vector3) -> bool:
 var hits: Array[float] = []
 var faces: Array = []
 if tree.is_empty(): faces = range(triangles.size())
 else:
  var inverse_direction = Vector3(1 / direction.x, 1 / direction.y, 1 / direction.z)
  var pending: Array = [tree]
  while not pending.is_empty():
   var node: Dictionary = pending.pop_back()
   if not _ray_box(point, inverse_direction, node.bounds): continue
   if node.has('faces'): faces.append_array(node.faces)
   else:
    pending.append(node.left)
    pending.append(node.right)
 for face in faces:
  var triangle: Dictionary = triangles[face]
  var edge1: Vector3 = triangle.b - triangle.a
  var edge2: Vector3 = triangle.c - triangle.a
  var h = direction.cross(edge2)
  var determinant = edge1.dot(h)
  if absf(determinant) < .000000000001: continue
  var inverse = 1 / determinant
  var s: Vector3 = point - triangle.a
  var u = inverse * s.dot(h)
  if u < 0 or u > 1: continue
  var q = s.cross(edge1)
  var v = inverse * direction.dot(q)
  if v < 0 or u + v > 1: continue
  var distance = inverse * edge2.dot(q)
  if distance > .0000001: hits.append(distance)
 hits.sort()
 var count = 0
 var previous = -INF
 for hit in hits:
  if hit - previous > .00001:
   count += 1
   previous = hit
 return count % 2 == 1

static func _inside_closed_skin(point: Vector3, triangles: Array, tree: Dictionary = {}) -> bool:
 # Posed fingers and coincident mesh boundaries can make a single grazing
 # ray ambiguous. Majority parity from three nonparallel directions retains
 # the complete body and avoids treating free space beyond a hand as solid.
 var votes = 0
 for direction in [Vector3(.9648, .2197, .1458), Vector3(-.173, .957, .232), Vector3(.297, -.113, -.948)]:
  if _ray_skin_parity(point, triangles, tree, direction.normalized()): votes += 1
 return votes >= 2

static func _body_sample(point: Vector3, sample: Dictionary, triangles: Array, tree: Dictionary, result: Dictionary) -> void:
 var nearest = _nearest_skin(point, triangles, tree)
 if int(nearest.face) < 0: return
 var label: String = triangles[int(nearest.face)].label
 var inside = tree.bounds.has_point(point) and _inside_closed_skin(point, triangles, tree)
 var signed_distance = sqrt(float(nearest.distance_squared)) * (-1 if inside else 1)
 if signed_distance < float(result.by_label.get(label, INF)):
  result.by_label[label] = signed_distance
  result.by_label_at[label] = {'garment': point, 'skin': nearest.point, 'sample': sample}
 if inside and signed_distance < -.002: result.inside_samples += 1
 if signed_distance < float(result.minimum):
  result.minimum = signed_distance
  result.garment = point
  result.skin = nearest.point
  result.label = label
  result.sample = sample
 result.samples += 1

static func body_skin_clearance(skin: Dictionary, garment: Dictionary) -> Dictionary:
 # Every garment region is tested against the COMPLETE closed skin. The
 # spatial hierarchy only accelerates queries; it excludes no body parts or
 # wheel-local region. Ray parity supplies the sign independently of normals.
 var triangles: Array = []
 var body_points: PackedVector3Array = skin.points
 var body_indices: PackedInt32Array = skin.indices
 for i in range(0, body_indices.size(), 3):
  var a = body_points[body_indices[i]]
  var b = body_points[body_indices[i + 1]]
  var c = body_points[body_indices[i + 2]]
  # Preserve tiny authored faces so the complete skin stays closed for parity.
  if (c - a).cross(b - a).length_squared() == 0: continue
  var bounds = AABB(a, Vector3.ZERO).expand(b).expand(c)
  triangles.append({'a': a, 'b': b, 'c': c, 'bounds': bounds, 'label': skin.labels[body_indices[i]]})
 var result = {'minimum': INF, 'garment': Vector3.ZERO, 'skin': Vector3.ZERO, 'sample': {}, 'samples': 0, 'label': '', 'by_label': {}, 'by_label_at': {}, 'inside_samples': 0}
 if triangles.is_empty(): return result
 var tree = _skin_tree(triangles, range(triangles.size()))
 var points: PackedVector3Array = garment.points
 var indices: PackedInt32Array = garment.indices
 var uv: PackedVector2Array = garment.get('uv', PackedVector2Array())
 var uv2: PackedVector2Array = garment.get('uv2', PackedVector2Array())
 var visited: Dictionary = {}
 for offset in range(0, indices.size(), 3):
  var ids = [indices[offset], indices[offset + 1], indices[offset + 2]]
  # Four divisions include face interiors and edges, not only baked vertices.
  # Long triangles get eight divisions, including the wrap's adjacent edges.
  var length = maxf(points[ids[0]].distance_to(points[ids[1]]), maxf(points[ids[1]].distance_to(points[ids[2]]), points[ids[2]].distance_to(points[ids[0]])))
  var divisions = 8 if length > .05 else 4
  for i in range(divisions + 1):
   for j in range(divisions + 1 - i):
    var weights = Vector3(i / float(divisions), j / float(divisions), 1 - (i + j) / float(divisions))
    var point = points[ids[0]] * weights.x + points[ids[1]] * weights.y + points[ids[2]] * weights.z
    var key = Vector3i(roundi(point.x * 1000000), roundi(point.y * 1000000), roundi(point.z * 1000000))
    if visited.has(key): continue
    visited[key] = true
    var sample = {'vertices': ids, 'uv': Vector2.ZERO, 'seam': -1.0}
    if uv.size() == points.size(): sample.uv = uv[ids[0]] * weights.x + uv[ids[1]] * weights.y + uv[ids[2]] * weights.z
    if uv2.size() == points.size() and minf(uv2[ids[0]].y, minf(uv2[ids[1]].y, uv2[ids[2]].y)) >= 0:
     sample.seam = uv2[ids[0]].y * weights.x + uv2[ids[1]].y * weights.y + uv2[ids[2]].y * weights.z
    _body_sample(point, sample, triangles, tree, result)
 return result

static func lap_skin_clearance(skin: Dictionary, garment: Dictionary, _wheel: Transform3D) -> Dictionary:
 # Compatibility for previous probe scripts; this now checks the full surface.
 return body_skin_clearance(skin, garment)
