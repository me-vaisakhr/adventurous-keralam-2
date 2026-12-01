extends RefCounted
const Layout=preload('res://adventure/occupant_layout.gd')
# Every curve has planted pauses. Hip and individual foot paths are independent.
static func curve(keys:Array,t:float)->Vector3:
 if t<=float(keys[0][0]):return keys[0][1]
 for i in range(1,keys.size()):
  if t<=float(keys[i][0]):return Vector3(keys[i-1][1]).lerp(keys[i][1],smoothstep(float(keys[i-1][0]),float(keys[i][0]),t))
 return keys[-1][1]
static func translate_sample(pose:Dictionary,delta:Vector3)->Dictionary:
 var result=pose.duplicate(true)
 for key in ['hip','left_foot','right_foot']:result[key]+=delta
 for side in result.get('knee_poles',{}):result.knee_poles[side]+=delta
 for grip in result.get('hands',[]):grip.point+=delta
 return result
static func sample(id:String,t:float)->Dictionary:
 var seat=Layout.seat(id);var s=float(seat.side);t=clampf(t,0,1)
 var hip:Vector3;var left:Vector3;var right:Vector3;var yaw:float;var hands:Array=[];var lean:float;var duck=0.0;var poles:Dictionary={};var knee_paths:Dictionary={};var foot_yaws:Dictionary={};var pitches:Dictionary={}
 if not seat.rear:
  # BLUE is the driver's LEFT leg: first onto the peg, then first into the
  # cabin while sitting. RED (right) stays on the front peg until the seat
  # supports the pelvis, then enters last. The passenger mirrors the sides.
  hip=curve([[0,Vector3(s*1.25,.883,.18)],[.14,Vector3(s*1.25,.883,.18)],[.24,Vector3(s*1.13,.88,.20)],[.38,Vector3(s*.98,1.36,.20)],[.44,Vector3(s*.98,1.36,.20)],[.54,Vector3(s*1.03,1.05,.20)],[.62,Vector3(s*.78,1.04,.24)],[.74,seat.hip],[1,seat.hip]],t)
  # Stay outside the rear quarter while the forward-bending knee lifts to
  # the peg; only bring the pelvis inward after the leg clears its top edge.
  hip.x+=s*.04*smoothstep(.18,.25,t)*(1-smoothstep(.60,.74,t))
  # Pass the thigh ahead of the quarter-panel edge, then perch slightly
  # forward on the cushion until the planted leg comes through the doorway.
  hip.z-=.04*smoothstep(.54,.64,t)*(1-.4*smoothstep(.68,.74,t))*(1-smoothstep(.86,.98,t))
  hip.z-=.08*smoothstep(.14,.24,t)*(1-smoothstep(.60,.74,t))
  yaw=lerp_angle(-s*PI/2.0,PI,smoothstep(.48,.90,t))
  var blue_side='l'if s>0 else 'r';var red_side='r'if s>0 else 'l'
  var blue_floor=Vector3(s*.58,Vector3(seat.feet[blue_side]).y,.08)
  # Lift the toes above the sill before crossing it. Put BLUE on the outer
  # floor first; position it on the pedal only after the cushion takes weight.
  var blue=curve([[0,Vector3(s*1.28,.08,.35)],[.08,Vector3(s*1.28,.08,.35)],[.22,Vector3(s*.94,.585,.215)],[.48,Vector3(s*.94,.585,.215)],[.54,Vector3(s*.94,.82,.10)],[.59,Vector3(s*.72,.815,.10)],[.69,blue_floor],[.74,blue_floor],[.94,seat.feet[blue_side]],[1,seat.feet[blue_side]]],t)
  var red=curve([[0,Vector3(s*1.25,.08,.02)],[.22,Vector3(s*1.25,.08,.02)],[.32,Vector3(s*1.0,.66,.02)],[.38,Vector3(s*.94,.585,.04)],[.76,Vector3(s*.94,.585,.04)],[.81,Vector3(s*.94,.84,.04)],[.86,Vector3(s*.72,.80,-.02)],[.88,Vector3(s*.62,.79,-.02)],[.905,Vector3(s*.55,Vector3(seat.feet[red_side]).y,-.01)],[.98,seat.feet[red_side]],[1,seat.feet[red_side]]],t)
  left=blue if s>0 else red;right=red if s>0 else blue
  var blue_toe_yaw=PI+(.75 if blue_side=='l'else -.75)if id=='passenger'else PI
  var red_toe_yaw=PI+(.75 if red_side=='l'else -.75)if id=='passenger'else PI
  foot_yaws[blue_side]=lerp_angle(-s*PI/2.0,blue_toe_yaw,smoothstep(.54,.90,t));foot_yaws[red_side]=lerp_angle(-s*PI/2.0,red_toe_yaw,smoothstep(.76,.98,t))
  pitches[blue_side]=-.65*smoothstep(.74,.94,t)if id=='driver'else 0.0;pitches[red_side]=-.65*smoothstep(.92,.99,t)if id=='driver'else 0.0
  # Walking stands on the road surface 12 mm above the terrain zero.
  hip.y+=.012*(1-smoothstep(.14,.24,t))
  # Meet the actual Standing0 pelvis at the on-foot approach, then move
  # into the peg stance before the first foot lifts. The actor root is
  # rebased around .975 m while the source standing pelvis is .882942 m.
  var introduction=1-smoothstep(0,.08,t)
  if introduction>0:
   var standing_hip=Vector3(s*1.23,.012,.18)+Basis(Vector3.UP,-s*PI/2.0)*Vector3(.012,.882942,.001873)
   hip+=(standing_hip-Vector3(s*1.25,.895,.18))*introduction
  if s>0:left.y+=.012*(1-smoothstep(.08,.22,t));right.y+=.012*(1-smoothstep(.22,.32,t))
  else:right.y+=.012*(1-smoothstep(.08,.22,t));left.y+=.012*(1-smoothstep(.22,.32,t))
  # The rig uses its anatomical forward plane during the step and pivot.
  # These poles only provide the existing seated endpoint for its final blend.
  var seated_spread=.36 if id=='driver'else .14
  for side in ['l','r']:
   # Route the raised trailing knee around the wheel, then close its plane
   # to the unchanged driving pose as the heel lands in the footwell.
   var spread=lerpf(.60,seated_spread,smoothstep(.89,.98,t))if id=='driver'and side==red_side else seated_spread
   poles[side]=hip+Vector3(-spread if side=='l'else spread,.18,-.50)
  var hold=smoothstep(.10,.20,t)*(1.0-smoothstep(.78,.95,t))
  var support_hand='r'if s>0 else 'l'
  var pillar_lift=smoothstep(.98,1.36,hip.y)*(1-smoothstep(.66,.76,t))
  hands.append({'side':support_hand,'point':Vector3(s*.71,lerpf(1.43,1.65,pillar_lift),-.24),'weight':hold,'curl':.62,'normal':Vector3(s,0,0),'direction':Vector3.UP})
  # Lower while still outboard; only lean through the header once the head
  # is below it. The upright peg stage remains separate and visible.
  lean=.43*sin(PI*smoothstep(.535,.78,t))
  duck=.60*smoothstep(.47,.54,t)*(1-smoothstep(.70,.83,t))+lean*.35
  var neutral_weight=smoothstep(.86,.99,t)
  lean=lerpf(lean,.035 if id=='driver'else -.045,neutral_weight);duck*=1-neutral_weight
 else:
  hip=curve([[0,Vector3(s*.24,.883,2.23)],[.20,Vector3(s*.24,.883,2.23)],[.34,Vector3(s*.18,.99,2.08)],[.48,Vector3(s*.12,1.13,1.88)],[.62,Vector3(s*.15,1.17,1.60)],[.77,Vector3(s*.45,1.16,1.25)],[.92,seat.hip],[1,seat.hip]],t)
  hip.y-=.04*sin(PI*smoothstep(.35,.90,t))
  yaw=lerp_angle(PI,float(seat.yaw),smoothstep(.62,.90,t))
  left=curve([[0,Vector3(s*.24-.12,.08,2.23)],[.20,Vector3(s*.24-.12,.08,2.23)],[.35,Vector3(-.20,.56,1.91)],[.46,Vector3(-.20,.56,1.91)],[.60,Vector3(-.17,.79,1.67)],[.77,Vector3(-.08,.70,1.30)],[.93,seat.feet.l],[1,seat.feet.l]],t)
  right=curve([[0,Vector3(s*.24+.12,.08,2.23)],[.31,Vector3(s*.24+.12,.08,2.23)],[.46,Vector3(.20,.56,1.91)],[.59,Vector3(.20,.56,1.91)],[.74,Vector3(.17,.79,1.60)],[.95,seat.feet.r],[1,seat.feet.r]],t)
  var hold=smoothstep(.24,.40,t)*(1-smoothstep(.75,.92,t))
  hold=smoothstep(.26,.40,t)*(1-smoothstep(.64,.80,t))
  hands.append({'side':'l'if s<0 else 'r','point':Vector3(s*.69,1.50,1.65),'weight':hold,'curl':.65,'normal':Vector3(s,0,0),'direction':Vector3.UP})
  lean=.45*sin(PI*smoothstep(.22,.92,t))
  duck=lean*.35
 return {'seat_id':id,'progress':t,'hip':hip,'yaw':yaw,'left_foot':left,'right_foot':right,'knee_poles':poles,'knee_paths':knee_paths,'foot_yaws':foot_yaws,'foot_pitches':pitches,'hands':hands,'lean':lean,'duck':duck,'sit':smoothstep(.48,.74,t)if not seat.rear else smoothstep(.40,.88,t),'phase':'step onto peg'if t<.38 else 'stand on peg'if t<.48 else 'duck and sit'if t<.74 else 'bring peg leg inside'if t<.98 else 'seated'}
