extends RefCounted
## Hand contact paths in the steering wheel's REST frame.
##
## Pass the actual wheel rotation in radians (JeepVisual uses steered * 16).
## Transform point, normal and direction by the wheel REST transform, never by
## the already rotated wheel node. Local +Y faces the driver; the rim is XZ.
## A planted grip follows the wheel material exactly. Each hand periodically
## opens, retreats outside the rim toward the driver and returns on its own
## side. The staggered windows always leave the other hand planted.
##
## The moving path is angle-driven. A held turn smoothly lowers a released
## hand onto its current rim radial; resuming restores the same moving path.
## Auxiliary controls can reserve the right grip before the left departs.
## sample(0, dt) is exact 9/3 rest.

const RADIUS = .204
const FACE = .025
const CYCLE = 2.4
const CONTACT_SWEEP = 1.6
const RETURN_SWEEP = CYCLE - CONTACT_SWEEP
const RADIAL_CLEARANCE = .065
const DRIVER_CLEARANCE = .065
const STATIONARY_DELAY = .22
const REPLANT_SECONDS = .24

var _previous_angle = 0.0
var _stationary_time = 0.0
var _replant = {'l': 0.0, 'r': 0.0}
var _forced_anchor = ''
var _left_support = false

func reset(angle: float = 0.0) -> void:
 _previous_angle = angle
 _stationary_time = 0.0
 _replant = {'l': 0.0, 'r': 0.0}
 _forced_anchor = ''
 _left_support = false

func sample(angle: float, dt: float, forced_anchor: String = '') -> Dictionary:
 var velocity = (angle - _previous_angle) / dt if dt > .000001 else 0.0
 _previous_angle = angle
 var elapsed = maxf(dt, 0.0)
 _stationary_time = _stationary_time + elapsed if absf(velocity) < .02 else 0.0
 var pose = {
  'wheel_angle': angle,
  'angular_velocity': velocity,
  'l': _hand(angle, true),
  'r': _hand(angle, false)
 }
 if forced_anchor == 'r' and _forced_anchor != 'r':
  _left_support = not bool(pose.r.planted) and float(_replant.r) < 1.0
  # The staggered angle windows leave the left contact planted here.
  # Retain that contact while the right hand returns, including during turns.
  if _left_support: _replant.l = 1.0
  elif bool(pose.r.planted): _replant.r = 1.0
 elif forced_anchor != 'r': _left_support = false
 _forced_anchor = forced_anchor
 for side in ['l', 'r']:
  var reserve = forced_anchor == 'r' and (side == 'r' or _left_support)
  var desired = 1.0 if reserve or _stationary_time >= STATIONARY_DELAY else 0.0
  _replant[side] = move_toward(float(_replant[side]), desired, elapsed / REPLANT_SECONDS)
  pose[side] = _replanted_hand(pose[side], float(_replant[side]))
 pose.anchor_ready = forced_anchor != 'r' or bool(pose.r.planted)
 pose.forced_anchor = forced_anchor
 pose.left_support = _left_support
 pose.replant_l = _replant.l
 pose.replant_r = _replant.r
 return pose

func _replanted_hand(hand: Dictionary, amount: float) -> Dictionary:
 if amount <= 0.0: return hand
 var blend = smoothstep(0.0, 1.0, amount)
 var lift = (Vector3(hand.point).y - FACE) / DRIVER_CLEARANCE * (1.0 - blend)
 hand.point = Vector3(hand.radial) * (RADIUS + RADIAL_CLEARANCE * lift)
 hand.point.y = FACE + DRIVER_CLEARANCE * lift
 hand.grip = lerpf(float(hand.grip), 1.0, blend)
 hand.curl = lerpf(.25, .80, float(hand.grip))
 hand.planted = bool(hand.planted) or amount >= 1.0
 return hand

func _hand(angle: float, left: bool) -> Dictionary:
 # Both windows include zero, giving genuine 9/3 grips around neutral. Their
 # return intervals do not overlap: L .35..1.15, R 1.25..2.05, modulo 2.4.
 # These limits keep the hands on their own sides, even after many full turns.
 var start = -1.25 if left else -.35
 var phase = fposmod(angle - start, CYCLE)
 var theta = start + phase
 var lift = 0.0
 var grip = 1.0
 var planted = phase <= CONTACT_SWEEP
 var release = 0.0
 if not planted:
  release = (phase - CONTACT_SWEEP) / RETURN_SWEEP
  # Quintic return with angular derivative +1 at BOTH endpoints. The hand
  # therefore peels off and rejoins the moving rim with its contact velocity.
  var ease = release * release * release * (release * (release * 6.0 - 15.0) + 10.0)
  theta = start + CONTACT_SWEEP + RETURN_SWEEP * release - CYCLE * ease
  var height = sin(PI * release)
  lift = height * height
  grip = 1.0 - smoothstep(0.0, .65, lift)
 var sign_x = -1.0 if left else 1.0
 var radial = Basis(Vector3.UP, theta) * Vector3(sign_x, 0, 0)
 var tangent = Vector3.UP.cross(radial)
 var point = radial * (RADIUS + RADIAL_CLEARANCE * lift)
 point.y = FACE + DRIVER_CLEARANCE * lift
 return {
  'point': point,
  'normal': Vector3.UP,
  'radial': radial,
  'tangent': tangent,
  # Finger direction starts at wheel-local -Z for both hands. It rotates
  # with their planted grip and unwinds only while that hand is released.
  'direction': tangent * sign_x,
  'grip': grip,
  'curl': lerpf(.25, .80, grip),
  'planted': planted,
  'hand_angle': theta,
  'phase': phase / CYCLE,
  'release': release
 }
