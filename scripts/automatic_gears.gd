extends RefCounted
var cooldown:=0.0
var torque_cut:=0.0
func select(dt:float,current:String,rpm:float,speed:float,throttle:float,engine:String,drive_range:String='D',wheelspin:bool=false) -> String:
 cooldown=maxf(0,cooldown-dt)
 torque_cut=maxf(0,torque_cut-dt)
 if drive_range=='N':return 'N'
 if drive_range=='R':return 'R' if absf(speed)<.3 or current=='R' else current
 if engine!='running':return 'N'
 if current in ['N','R']:
  cooldown=.8;torque_cut=.3
  return '4' if absf(speed)>10 else '3' if absf(speed)>6 else '2' if absf(speed)>3 else '1'
 if absf(speed)<.3 and throttle<.1:return '1'
 if cooldown>0:return current
 var gear:=int(current)
 if rpm>2500+throttle*500 and gear<4 and not wheelspin:
  cooldown=.9;torque_cut=.45;return str(gear+1)
 if rpm<1100+throttle*300 and gear>1:
  cooldown=.9;torque_cut=.25;return str(gear-1)
 return current
