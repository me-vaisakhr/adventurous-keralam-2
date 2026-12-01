extends SceneTree
var game
var failures:Array[String]=[]
var result:Array=[]
func _initialize()->void:call_deferred('run')
func wait_for(test:Callable,seconds:float)->bool:
 var end=Time.get_ticks_msec()+int(seconds*1000)
 while not test.call()and Time.get_ticks_msec()<end:await process_frame
 return bool(test.call())
func run()->void:
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):game.finish(1);return
 var actions=['bonnet']if '--bonnet-only'in OS.get_cmdline_user_args()else ['bonnet','fuel-cap','rear-curtain','rear-curtain','curtains','curtains','hubs','vent-left','vent-right','battery','bonnet','tailgate','tailgate','door-right','door-right']
 for action in actions:
  game.walker.settle(game.director.stance(action),game.jeep.rotation.y)
  var maximum=0.0;var when=0.0;var count=0;var duration=0.0;var closest_commit=INF;var commit_grip:Dictionary={}
  game.request_action(action)
  if game.policy.mode!=game.policy.Mode.SERVICE:failures.append('could not start '+action);continue
  var end=Time.get_ticks_msec()+10000
  while game.policy.mode==game.policy.Mode.SERVICE and Time.get_ticks_msec()<end:
   await process_frame
   duration=game.director.duration
   if game.director.service_started:
    var commit_distance=absf(game.director.clock-float(game.director.service_profile.commit))
    if commit_distance<closest_commit:
     closest_commit=commit_distance;commit_grip={'weight':0.0,'error':INF}
     for grip in game.person.interaction_contacts:
      if float(grip.weight)>float(commit_grip.weight):commit_grip=grip.duplicate(true)
   for contact in game.person.interaction_contacts:
    if float(contact.get('weight',0))>.995:
     count+=1
     if float(contact.error)>maximum:maximum=float(contact.error);when=game.director.clock/maxf(.01,duration)
  var row={'action':action,'error':maximum,'phase':when,'loaded_frames':count,'commit_contact':commit_grip,'completed':game.policy.is_on_foot()};result.append(row)
  print('SERVICE_CONTACT ',row)
  if maximum>.045 or not game.policy.is_on_foot()or count==0:failures.append(action+' unreachable contact or incomplete action')
  if float(commit_grip.get('weight',0))<.99 or float(commit_grip.get('error',INF))>.045:failures.append(action+' loses its actual rig contact at mechanical commit')
 var file=FileAccess.open('res://adventure/review/interaction-v2/'+('bonnet-contact-metrics.json'if '--bonnet-only'in OS.get_cmdline_user_args()else 'service-contact-metrics.json'),FileAccess.WRITE);file.store_string(JSON.stringify(result,'  '));file.close()
 print('SERVICE_CONTACT_FAILURES ',failures);game.finish(0 if failures.is_empty()else 1)
