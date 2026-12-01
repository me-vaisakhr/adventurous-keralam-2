extends RefCounted
enum Mode { FOOT, ENTERING, DRIVING, EXITING, SERVICE, RIDING }
var mode:Mode=Mode.FOOT
var seat_id='driver'
const REACH=1.9
const STOPPED=.20
func is_on_foot()->bool:return mode==Mode.FOOT
func is_seated()->bool:return mode in [Mode.DRIVING,Mode.RIDING]
func can_drive_input(connected:bool)->bool:return connected and mode==Mode.DRIVING
func reject(reason:String)->Dictionary:return {'ok':false,'reason':reason}
func request_enter(distance:float,speed:float,seat:String='driver')->Dictionary:
 if mode!=Mode.FOOT:return reject('Finish the current action first.')
 if seat not in ['driver','passenger','rear-left','rear-right']:return reject('That is not a passenger seat.')
 if distance>REACH:return reject('Move closer to the driver door.')
 if absf(speed)>STOPPED:return reject('Wait for the jeep to stop.')
 seat_id=seat;mode=Mode.ENTERING
 return {'ok':true,'reason':''}
func request_exit(speed:float,clear:bool)->Dictionary:
 if not is_seated():return reject('Finish the current action first.')
 if absf(speed)>STOPPED:return reject('Stop before stepping out.')
 if not clear:return reject('The doorway is blocked. Park somewhere clear.')
 mode=Mode.EXITING
 return {'ok':true,'reason':''}
func request_service(distance:float,speed:float)->Dictionary:
 if mode!=Mode.FOOT:return reject('Finish the current action first.')
 if distance>REACH:return reject('Move closer to the control.')
 if absf(speed)>STOPPED:return reject('Wait for the jeep to stop.')
 mode=Mode.SERVICE
 return {'ok':true,'reason':''}
func complete_transition()->void:
 if mode==Mode.ENTERING:mode=Mode.DRIVING if seat_id=='driver'else Mode.RIDING
 elif mode in [Mode.EXITING,Mode.SERVICE]:mode=Mode.FOOT
func cancel_service()->void:
 if mode==Mode.SERVICE:mode=Mode.FOOT
func reset_on_foot()->void:mode=Mode.FOOT;seat_id='driver'
func label()->String:return ['On foot','Entering jeep','Driving','Leaving jeep','Inspecting','Riding · '+seat_id][mode]
