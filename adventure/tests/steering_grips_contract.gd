extends SceneTree

const PLANNER_PATH = 'res://adventure/steering_grips.gd'
const RADIUS = .204
const FACE = .025
var failures: Array[String] = []

func check(value: bool, label: String) -> void:
 print(('PASS ' if value else 'FAIL ') + label)
 if not value: failures.append(label)

func _initialize() -> void:
 call_deferred('run')

func run() -> void:
 check(FileAccess.file_exists(PLANNER_PATH), 'a dedicated steering grip planner exists')
 if not failures.is_empty():
  quit(1)
  return
 var planner = load(PLANNER_PATH).new()
 planner.reset()
 var neutral: Dictionary = planner.sample(0.0, 1.0 / 60.0)
 for side in ['l', 'r']:
  var expected = Vector3(-RADIUS if side == 'l' else RADIUS, FACE, 0)
  check(Vector3(neutral[side].point).distance_to(expected) < .000001, 'neutral ' + side + ' grip is exactly at nine or three')
  check(float(neutral[side].grip) == 1.0 and absf(float(neutral[side].curl) - .80) < .000001, 'neutral ' + side + ' fingers close around the rim')
 for angle in [-.18, -.06, .06, .18]:
  var pose: Dictionary = planner.sample(angle, 1.0 / 60.0)
  for side in ['l', 'r']:
   var rest = Vector3(-RADIUS if side == 'l' else RADIUS, FACE, 0)
   check(Vector3(pose[side].point).distance_to(Basis(Vector3.UP, angle) * rest) < .000001, 'small steering carries ' + side + ' on the actual wheel at ' + str(angle))
 var endpoint_error = 0.0
 for side in ['l', 'r']:
  var boundaries = [.35, 1.15] if side == 'l' else [1.25, 2.05]
  for boundary in boundaries:
   var before: Dictionary = planner.sample(float(boundary) - .0001, .0001)
   var at: Dictionary = planner.sample(boundary, .0001)
   var after: Dictionary = planner.sample(float(boundary) + .0001, .0001)
   var derivative = (Vector3(after[side].point) - Vector3(before[side].point)) / .0002
   var material_velocity = Vector3.UP.cross(Vector3(at[side].point))
   endpoint_error = maxf(endpoint_error, derivative.distance_to(material_velocity))
 check(endpoint_error < .002, 'release and regrip join the rotating rim with matching velocity')

 # Variable frame lengths, many turns, reversals inside release arcs, and a
 # stopped wheel all share the same geometric and material-contact contract.
 planner.reset()
 var angle = 0.0
 var previous: Dictionary = planner.sample(angle, .016)
 var previous_angle = angle
 var metrics = {
  'finite': true, 'workspace': true, 'frames': true,
  'min_separation': INF, 'min_release_clearance': INF,
  'max_contact_radius_error': 0.0, 'max_material_slip': 0.0,
  'max_step_per_radian': 0.0, 'max_stopped_step': 0.0,
  'planted_samples': 0, 'released_l': 0, 'released_r': 0,
  'supported_samples': 0, 'samples': 0
 }
 var targets = [8.8, -8.8, 17.6, -17.6, .63, .48, .71, .34, 1.63, 1.41, 1.74, 0.0]
 var frame = 0
 for target in targets:
  while absf(angle - float(target)) > .0000001:
   var dt = [.004, .011, .016666667, .025, .043][frame % 5]
   angle = move_toward(angle, float(target), float(dt) * 2.1)
   var pose: Dictionary = planner.sample(angle, dt)
   observe(metrics, pose, previous, angle, previous_angle)
   previous = pose
   previous_angle = angle
   frame += 1
  for stopped in range(8):
   var pose: Dictionary = planner.sample(angle, .023)
   observe(metrics, pose, previous, angle, previous_angle)
   previous = pose
   previous_angle = angle
 for side in ['l', 'r']:
  var expected = Vector3(-RADIUS if side == 'l' else RADIUS, FACE, 0)
  check(Vector3(previous[side].point).distance_to(expected) < .000001, 'returning to zero settles ' + side + ' at the exact rest grip')

 # The game can move the actual wheel at approximately 14.4 rad/s. Exercise
 # that rate with coarse frames as well as the slower contact derivative run.
 var clock = 0.0
 for fast_frame in range(1200):
  var dt = [.004, .011, .016666667, .025, .043][fast_frame % 5]
  clock += float(dt)
  angle = 8.8 * sin(clock * 1.6)
  var pose: Dictionary = planner.sample(angle, dt)
  observe(metrics, pose, previous, angle, previous_angle)
  previous = pose
  previous_angle = angle
 planner.reset(angle)
 var after_reset: Dictionary = planner.sample(angle, 0.0)
 check(Vector3(after_reset.l.point).distance_to(previous.l.point) < .000001 and Vector3(after_reset.r.point).distance_to(previous.r.point) < .000001 and float(after_reset.angular_velocity) == 0.0, 'reset and zero dt preserve contact positions without invalid velocities')

 check(metrics.finite, 'all full-turn and reversal samples are finite')
 check(metrics.workspace, 'all hand targets stay on their own reachable side of the wheel')
 check(metrics.frames, 'grip frames stay normalized and match the wheel normal')
 check(float(metrics.min_separation) > .12, 'hands never overlap during alternating regrips')
 check(float(metrics.max_contact_radius_error) < .000002, 'every planted hand touches the actual .204 m rim')
 check(float(metrics.max_material_slip) < .000003, 'a planted hand follows the same material point as the actual wheel')
 check(float(metrics.min_release_clearance) > .04, 'an open hand clears the rim by more than four centimetres')
 check(float(metrics.max_step_per_radian) < 1.6, 'release arcs and direction reversals have no position discontinuities')
 check(float(metrics.max_stopped_step) < .000001, 'a stationary wheel cannot teleport a grip')
 check(int(metrics.released_l) > 100 and int(metrics.released_r) > 100, 'both hands repeatedly release and regrip across many wheel turns')
 check(int(metrics.supported_samples) == int(metrics.samples), 'at least one hand supports the wheel throughout every regrip')
 print('STEERING_GRIPS_METRICS ', metrics)
 print('STEERING_GRIPS_FAILURES ', failures)
 quit(0 if failures.is_empty() else 1)

func observe(metrics: Dictionary, pose: Dictionary, previous: Dictionary, angle: float, previous_angle: float) -> void:
 metrics.samples += 1
 var delta = angle - previous_angle
 var left: Vector3 = pose.l.point
 var right: Vector3 = pose.r.point
 metrics.min_separation = minf(float(metrics.min_separation), left.distance_to(right))
 if float(pose.l.grip) == 1.0 or float(pose.r.grip) == 1.0:
  metrics.supported_samples += 1
 for side in ['l', 'r']:
  var entry: Dictionary = pose[side]
  var before: Dictionary = previous[side]
  var point: Vector3 = entry.point
  var radial: Vector3 = entry.radial
  var tangent: Vector3 = entry.tangent
  var direction: Vector3 = entry.direction
  var radius = Vector2(point.x, point.z).length()
  var grip = float(entry.grip)
  var gap = Vector2(radius - RADIUS, point.y - FACE).length()
  metrics.finite = bool(metrics.finite) and point.is_finite() and direction.is_finite() and is_finite(grip)
  metrics.workspace = bool(metrics.workspace) and radius >= RADIUS - .000001 and radius < .28 and point.y >= FACE - .000001 and point.y < .105 and absf(point.x) > .04 and (point.x < 0 if side == 'l' else point.x > 0)
  metrics.frames = bool(metrics.frames) and absf(radial.length() - 1.0) < .00001 and absf(tangent.length() - 1.0) < .00001 and absf(direction.length() - 1.0) < .00001 and absf(radial.dot(tangent)) < .00001 and Vector3(entry.normal).distance_to(Vector3.UP) < .00001
  if grip == 1.0:
   metrics.planted_samples += 1
   metrics.max_contact_radius_error = maxf(float(metrics.max_contact_radius_error), absf(radius - RADIUS))
   if float(before.grip) == 1.0:
    var expected = Basis(Vector3.UP, delta) * Vector3(before.point)
    metrics.max_material_slip = maxf(float(metrics.max_material_slip), point.distance_to(expected))
  if grip < .05:
   metrics['released_' + side] += 1
   metrics.min_release_clearance = minf(float(metrics.min_release_clearance), gap)
   metrics.workspace = bool(metrics.workspace) and point.y > FACE + .025 and radius > RADIUS + .025
  var step = point.distance_to(Vector3(before.point))
  if absf(delta) > .000001:
   metrics.max_step_per_radian = maxf(float(metrics.max_step_per_radian), step / absf(delta))
  else:
   metrics.max_stopped_step = maxf(float(metrics.max_stopped_step), step)
