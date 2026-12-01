extends SceneTree

const Surface = preload('res://adventure/tests/skinned_surface_audit.gd')
const Layout = preload('res://adventure/occupant_layout.gd')
class Fixtures extends Node3D:
 var nodes: Dictionary = {}
 var rests: Dictionary = {}
var failures: Array[String] = []

func check(ok: bool, label: String) -> void:
 print(('PASS ' if ok else 'FAIL ') + label)
 if not ok: failures.append(label)

func _initialize() -> void:
 call_deferred('run')

func run() -> void:
 var jeep = Fixtures.new()
 root.add_child(jeep)
 var model = load('res://assets/monsoon-jeep.glb').instantiate()
 jeep.add_child(model)
 for node in model.find_children('*', 'Node3D', true, false):
  jeep.nodes[String(node.name)] = node
  jeep.rests[String(node.name)] = node.transform
 var person = load('res://adventure/person_visual.gd').new()
 root.add_child(person)
 await process_frame
 person.reparent(jeep.nodes.body, false)
 person.transform = Layout.root_transform('driver')
 person.request_motion('Chair', .01)
 var state = {'jeep': {'steered': 0.0, 'accel': 0.0}, 'controls': {'throttle': 0.0, 'brake': 0.0, 'clutch': 0.0, 'key': 'off'}}
 var wheel: Transform3D = jeep.nodes.body.global_transform * jeep.rests.steering_wheel
 var report = {}
 # .37 exercises interpolation between supported cache frames as well as the
 # neutral, half-brake and full-brake fixture poses.
 for brake in [0.0, .37, .5, 1.0]:
  state.controls.brake = brake
  for frame in range(30):
   person.tick(1.0 / 60)
   person.pose_driver(jeep, state)
  var skin = Surface.skin_geometry(person)
  var garment = Surface.cloth_geometry(person)
  check(bool(garment.valid), 'rendered garment readout is valid at brake ' + str(brake) + (' · ' + str(garment.error) if not garment.valid else ''))
  check(garment.source == 'supported', 'driver supported cache is active at brake ' + str(brake))
  if not garment.valid: continue
  var skin_clearance = Surface.steering_clearance(skin, wheel, jeep.nodes.body.global_transform)
  var cloth_clearance = Surface.steering_clearance(garment, wheel, jeep.nodes.body.global_transform)
  var body_clearance = Surface.body_skin_clearance(Surface.skin_geometry(person, []), garment)
  report[str(brake)] = {
   'source': garment.source,
   'cache_frames': garment.get('frames', 0),
   'cache_phase': garment.get('phase', 0),
   'skin_rim_mm': float(skin_clearance.rim) * 1000,
   'cloth_mm': {'rim': float(cloth_clearance.rim) * 1000, 'disk': float(cloth_clearance.disk) * 1000, 'hub': float(cloth_clearance.hub) * 1000, 'column': float(cloth_clearance.column) * 1000},
   'body_mm': float(body_clearance.minimum) * 1000,
   'body_part': body_clearance.label,
   'body_uv': body_clearance.sample.get('uv', Vector2.ZERO),
   'body_seam': body_clearance.sample.get('seam', -1),
   'body_samples': body_clearance.samples
  }
  check(is_finite(float(body_clearance.minimum)) and int(body_clearance.samples) >= garment.points.size(), 'full closed-skin surface sampling covers the rendered garment at brake ' + str(brake))
  for part in ['rim', 'disk', 'hub', 'column']:
   check(float(skin_clearance[part]) >= .005, 'actual thigh/knee surface clears steering ' + part + ' at brake ' + str(brake))
   var detail = ' · %.2f mm, UV %s, seam %.3f' % [float(cloth_clearance[part]) * 1000, str(cloth_clearance.sample[part].get('uv', Vector2.ZERO)), float(cloth_clearance.sample[part].get('seam', -1))]
   check(float(cloth_clearance[part]) >= .005, 'rendered mundu clears steering ' + part + ' at brake ' + str(brake) + detail)
  var body_detail = ' · %.2f mm in %s, UV %s, seam %.3f' % [float(body_clearance.minimum) * 1000, String(body_clearance.label), str(body_clearance.sample.get('uv', Vector2.ZERO)), float(body_clearance.sample.get('seam', -1))]
  check(float(body_clearance.minimum) >= -.002, 'entire mundu surface stays outside the full closed skin at brake ' + str(brake) + body_detail)
  check(float(person.pose_errors.left_foot) < .002 and float(person.pose_errors.right_foot) < .002, 'pedal-transfer ankles remain reachable without stretching at brake ' + str(brake))
  var foot_skin = Surface.skin_geometry(person, ['foot_', 'ball_'])
  check(Surface.pedal_gap(foot_skin, 'l', jeep.nodes.clutch_pedal_rubber) < .020, 'left sole can contact the real clutch rubber at brake ' + str(brake))
  if brake == 0.0 or brake == 1.0:
   var pedal = 'accelerator_rubber' if brake == 0.0 else 'brake_pedal_rubber'
   var gap = Surface.pedal_gap(foot_skin, 'r', jeep.nodes[pedal])
   report[str(brake)]['right_pedal_gap'] = gap
   check(gap < .020, 'right sole can contact the real ' + pedal)
 # The full-size legs must retain their bone lengths; changing scale to gain
 # space cannot satisfy the regression. Steering targets cover both locks.
 for side in ['l', 'r']:
  for chain in [['thigh_', 'calf_'], ['calf_', 'foot_']]:
   var first = person.rig.find_bone(chain[0] + side)
   var second = person.rig.find_bone(chain[1] + side)
   var rest_length: float = person.rig.get_bone_global_rest(first).origin.distance_to(person.rig.get_bone_global_rest(second).origin)
   var posed_length: float = person.world_point(chain[0] + side).distance_to(person.world_point(chain[1] + side))
   check(absf(rest_length - posed_length) < .0005, side + ' ' + chain[0] + ' retains adult limb length')
 for steering in [-.55, -.25, 0.0, .25, .55]:
  state.jeep.steered = steering
  person.tick(1.0 / 60)
  person.pose_driver(jeep, state)
  check(float(person.pose_errors.left_hand) < .025 and float(person.pose_errors.right_hand) < .025, 'both hands reach the real rim across steering ' + str(steering))
 print('LEG_STEERING_MEASUREMENTS ', report)
 print('LEG_STEERING_FAILURES ', failures)
 quit(0 if failures.is_empty() else 1)
