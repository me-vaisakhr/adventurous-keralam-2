extends RefCounted
# Timeline seconds are deliberately distinct; commit occurs while the relevant
# grip is loaded, not at one shared right-hand reach apex.
static func profile(action:String,opening:bool=true)->Dictionary:
 var kind='lever';var duration=1.65;var commit=.72
 match action:
  'bonnet':kind='unlatch-lift'if opening else 'support-lower';duration=3.3;commit=1.35 if opening else 1.05
  'door-left','door-right':kind='handle-pull'if opening else 'door-push';duration=2.35;commit=.90
  'tailgate':kind='gate-latch-swing';duration=3.9;commit=1.03
  'rear-curtain','curtains','top':kind='unstrap-roll-secure'if opening else 'unstrap-unroll-fasten';duration=4.8;commit=3.55
  'fuel-cap','refill':kind='brace-pinch-twist';duration=2.90;commit=1.65
  'battery':kind='terminal-pinch-lift';duration=2.55;commit=1.42
  'hubs':kind='crouch-hub-twist';duration=3.05;commit=1.85
  'job':kind='two-hand-cargo';duration=3.65;commit=2.35
  'windscreen':kind='unlatch-frame-fold';duration=3.4;commit=1.7
  'doors-fit':kind='hinge-lift-release';duration=3.5;commit=2.0
  'paint':kind='panel-inspect';duration=1.8;commit=.95
 return {'kind':kind,'duration':duration,'commit':commit,'opening':opening}
static func contact(side:String,point:Vector3,normal:Vector3,direction:Vector3,weight:float,curl:float=.5,twist:float=0.0)->Dictionary:
 return {'side':side,'point':point,'normal':normal,'direction':direction,'weight':clampf(weight,0,1),'curl':curl,'twist':twist}
static func envelope(t:float,start:float,hold:float,release:float)->float:return smoothstep(start,hold,t)*(1.0-smoothstep(maxf(hold,release-.15),release,t))
static func sample(action:String,time:float,opening:bool,anchor:Transform3D,body:Transform3D,side:float=1.0)->Dictionary:
 var p=profile(action,opening);var t=clampf(time/float(p.duration),0,1);var hands:Array=[];var lean=0.0;var squat=0.0
 var at=anchor.origin;var up=body.basis.y;var outward=body.basis.x*side;var toward=-outward
 var normal=outward;var direction=up
 match action:
  'bonnet':
   lean=.35*envelope(t,0,.23,.99)
   squat=.15*((1-smoothstep(.36,.75,t))*smoothstep(0,.16,t)if opening else smoothstep(.42,.79,t)*(1-smoothstep(.92,1,t)))
   var latch=at+body.basis*Vector3(side*.06,.18,.22)
   var latch_weight=envelope(t,.03,.16,.38)if opening else envelope(t,.72,.86,.99)
   hands.append(contact('l'if side>0 else 'r',latch,normal,up,latch_weight,.65,-.45*sin(t*PI*3)))
   for hand in ['l','r']:
    var grip=at+body.basis*Vector3(0,0,side*(.12 if hand=='l'else -.16))
    var hold=envelope(t,.28,.38,.96)if opening else envelope(t,.02,.18,.74)
    hands.append(contact(hand,grip,normal,up,hold,.60))
  'door-left','door-right','tailgate':
   var hand='r'if side>0 else 'l'
   normal=anchor.basis.z if action=='tailgate'else anchor.basis.x*side
   direction=(up*.4-normal*.9).normalized()
   var pull=body.basis*Vector3(side*.04,0,.035)*sin(PI*smoothstep(.19,.43,t))
   hands.append(contact(hand,at+pull,normal,direction,envelope(t,.04,.22,.84),.70))
   lean=.08*sin(t*PI)
  'fuel-cap','refill':
   lean=.35;squat=.05
   var active='r'if side>0 else 'l';var support='l'if active=='r'else 'r'
   hands.append(contact(support,at+up*.10,normal,up,envelope(t,.04,.23,.90),.20))
   hands.append(contact(active,at+normal*.018,normal,up,envelope(t,.10,.35,.92),.76,(1 if opening else -1)*1.05*smoothstep(.30,.67,t)))
  'rear-curtain','curtains','top':
   for hand in ['l','r']:
    var rear=action=='rear-curtain';var direction_sign=-1.0 if hand=='l'else 1.0
    var bottom=1.145 if rear else 1.16
    # Facing inward reverses the actor's anatomical left/right on the two
    # flanks: left hand is forward on the left, aft on the right.
    var forward_grip=(hand=='l')==(side<0)
    var strap=Vector3(direction_sign*.387,1.805,1.84)if rear else Vector3(side*.80,1.805,.8277 if forward_grip else 1.5704)
    var lower=Vector3(direction_sign*.28,bottom,1.84)if rear else Vector3(side*.80,bottom,strap.z)
    var upper=Vector3(lower.x,1.80,lower.z)
    var first=lower if opening else upper;var last=upper if opening else lower
    var grip=first.lerp(last,smoothstep(.27,.73,t))
    if t<.27:grip=strap.lerp(first,smoothstep(.17,.27,t))
    elif t>.73:
     var fastening=strap if opening else Vector3(direction_sign*.52,bottom+.015,1.84)if rear else lower
     grip=last.lerp(fastening,smoothstep(.73,.84,t))
    var rolling=smoothstep(.23,.30,t)*(1-smoothstep(.69,.78,t))
    var twist=lerpf(sin(t*PI*4)*.15,sin(t*PI*14)*.065,rolling)
    hands.append(contact(hand,body*grip,body.basis.z if rear else outward,up,envelope(t,.02,.16,.99),.60,twist))
   lean=.24
  'battery':
   hands.append(contact('l',at+body.basis*Vector3(.25,-.05,.05),normal,body.basis.z,envelope(t,.06,.27,.88),.20))
   hands.append(contact('r',at+up*(.065*smoothstep(.5,.72,t)),normal,up,envelope(t,.16,.43,.95),.70,-.35*sin(t*PI)))
   lean=.60
  'hubs':
   squat=.48*smoothstep(0,.20,t)*(1-smoothstep(.83,1,t))
   hands.append(contact('r',at+outward*.02,outward,-up,envelope(t,.12,.40,.92),.78,sin(t*PI)*1.0));lean=.45
  'job':
   for hand in ['l','r']:hands.append(contact(hand,at+body.basis.x*(-.22 if hand=='l'else .22),body.basis.z,-up,envelope(t,.08,.33,.95),.62))
   lean=.45*sin(t*PI);squat=.10*sin(t*PI)
  'windscreen','doors-fit':
   for hand in ['l','r']:hands.append(contact(hand,at+body.basis.x*(-.16 if hand=='l'else .16),normal,up,envelope(t,.04,.30,.96),.65))
   lean=.10
  _:
   lean=.34;squat=.10
   hands.append(contact('r',at,normal,up,envelope(t,.05,.36,.91),.36,.15*sin(t*PI)))
 var stance_weight=envelope(t,0,.12,1.0)
 return {'hands':hands,'lean':lean*stance_weight,'squat':squat*stance_weight,'phase':p.kind,'progress':t}
