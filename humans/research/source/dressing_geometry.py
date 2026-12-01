"""Continuous material-coordinate sheet paths for the reference dressing study.

Authored guide geometry, not a free cloth dynamics solver. A single returned fold preserves material ordering during the front sweep.
"""
import math
from mathutils import Vector
COLS=97;ROWS=49
DURATIONS={'Wear':8.4,'Fold':8.1,'Unfold':3.6}
PHASES={'Wear':[(0,.8,'Hold the sheet'),(.8,2.6,'First wrap'),(2.6,4.4,'Overlap the free edge'),(4.4,6.3,'Secure the upper edge'),(6.3,7.3,'Release the shirt'),(7.3,8.4,'Settle')],'Fold':[(0,1.05,'Lift the edge with the foot'),(1.05,1.55,'Catch the raised edge'),(1.55,3.8,'Support and transfer the front fold'),(3.8,5.2,'Sweep across the front'),(5.2,6.8,'Secure the front madakku'),(6.8,8.1,'Release and settle')],'Unfold':[(0,.8,'Take the front tuck'),(.8,1.25,'Release the tuck'),(1.25,1.70,'Straighten the released edge'),(1.70,3.2,'Let the sheet down'),(3.2,3.6,'Settle')]}
def smooth(x):x=max(0,min(1,x));return x*x*(3-2*x)
def mix(a,b,t):return a*(1-t)+b*t
def sample(points,u,v):
 c=max(0,min(COLS-1,u*(COLS-1)));r=max(0,min(ROWS-1,v*(ROWS-1)));a=int(c);b=min(a+1,COLS-1);j=int(r);k=min(j+1,ROWS-1)
 return points[j*COLS+a].lerp(points[j*COLS+b],c-a).lerp(points[k*COLS+a].lerp(points[k*COLS+b],c-a),r-j)
def fold_state(t,waist,depth):
 # Foot raises the rear edge; hand catches it before the supporting leg lowers.
 transfer=smooth((t-3.0)/.8);lift=smooth((t-.8)/2.7);release=smooth((t-6.8)/1.3)
 foot=smooth((t-.30)/.70)*(1-smooth((t-1.10)/.80));slot_up=smooth((t-5.20)/.45);slot_press=smooth((t-5.65)/.70)
 pickup=smooth((t-.30)/.70);rear_height=max(waist-depth,.09+.38*(1-math.cos(1.55*pickup))+.02*math.sin(1.55*pickup))+.30*smooth((t-1.05)/.40)+.14*smooth((t-1.45)/1.50)
 return {'vg':1.,'h':mix(waist-depth,waist,lift),'lift':lift,'gather':0,'settle':lift,'rows':[1.,1.],'cols':[29/96 if t<5.10 else 1.,mix(.64,90/96,transfer)],'held':[2.75<t<4.85 or 5.35<t<6.65,1.45<t<3.0 or 3.8<t<6.85],'reach':1.,'hand_reach':[smooth((t-2.2)/.55),smooth((t-1.10)/.35)],'release':release,'sweep':smooth((t-3.8)/1.4),'sweep_angle':-.45*smooth((t-2.9)/.9)+1.65*smooth((t-3.8)/.75)-1.20*smooth((t-4.85)/.75),'tuck':smooth((t-5.2)/1.6),'rear_height':rear_height,'transfer':transfer,'foot_lift':foot,'foot_contact':.55<t<1.05,'slot_height':.025*slot_up-.040*slot_press,'slot_radius':.018*slot_up-.030*slot_press,'slot_angle':0.,'tuck_strength':slot_press,'tip_up':slot_up,'tip_press':slot_press,'weight_shift':.065*smooth((t-.10)/.35)*(1-smooth((t-1.85)/.45))}
def state(label,t,waist,depth):
 if label=='Wear':
  first=smooth((t-.8)/1.8);second=smooth((t-2.6)/1.8);finish=smooth((t-4.4)/1.9);release=smooth((t-6.3)/1.0)
  return {'first':first,'second':second,'finish':finish,'release':release,'root':0.0,'lean':.055*math.sin(math.pi*min(t/6.3,1)),'shirt_lift':1-release,'held':[t<5.7,t<6.5],'reach':1,'rows':[0.,0.],'cols':[0.,1.]}
 if label=='Fold':
  s=fold_state(t,waist,depth);s.update(root=0.0,lean=.035*smooth(t/.8)*(1-smooth((t-3.2)/.6)),shirt_lift=0);return s
 lift=smooth(t/.7);fall=smooth((t-1.70)/1.30);s={'settle':1.,'fold_amount':1-fall,'root':0.0,'lean':.07*math.sin(math.pi*min(t/2.8,1)),'shirt_lift':0,'held':[.6<t<1.65,.6<t<1.35],'reach':lift,'release':smooth((t-1.70)/.60),'rows':[1.,1.],'cols':[1.,90/96]};hold=1-smooth((t-.55)/.70);s.update(slot_height=-.015*hold,slot_radius=-.012*hold,slot_angle=0.,tuck_strength=hold,tip_up=1-smooth((t-1.25)/.40),tip_press=hold);return s



def periodic_radius(base,angle,v,center):
 # A shared spatial field for all material layers. Rotating a free corner must
 # not carry the radius from its old azimuth across the front of the body.
 u=((angle+1.5)%math.tau)/(math.tau+1.5);p=sample(base,u,max(0,min(1,v)))
 return math.hypot(p.x-center.x,p.y-center.y)-.006*u

def front_tuck(u,v,z,radius,pivot,base,waist,depth,center,s):
 # A finite-radius lip keeps the tip outside the shirt and lets it enter the
 # doubled front fold. Two distinct lip rows avoid a zero-width sharp turn.
 up=s.get('tip_up',0);press=s.get('tip_press',0)
 if up<=0 or u<=.90 or v<=.88:return z,radius
 vertical=smooth((u-.90)/.05);inward=smooth((u-.95)/.05);insert=smooth(press/.55);drop=smooth((press-.55)/.45)
 inner=.215+.035-.012*u;outer=inner+.004+.013*inward;end=outer+.004-.016*inward*insert
 az=waist-.015;lipz=waist+.018;endz=waist+.015-.052*drop*smooth((inward-.70)/.30)
 if v<=.94:
  w=smooth((v-.88)/.06);original_az=waist-depth*(2*pivot-.94)
  return z+up*vertical*w*(az-original_az),mix(radius,inner,up*vertical*w)
 if v<=46/48:
  q=smooth((v-.94)/(46/48-.94));hz=mix(az,lipz,q);hr=inner
 elif v<=47/48:
  q=smooth((v-46/48)/(1/48));hz=lipz;hr=mix(inner,outer,q)
 else:
  q=smooth((v-47/48)/(1/48));hz=mix(lipz,endz,q);hr=mix(outer,end,q)
 return mix(z,hz,up*vertical),mix(radius,hr,up*vertical)


def sheet(label,t,base,waist,depth,center):
 s=state(label,t,waist,depth);out=[];layers=[]
 if label=='Wear':
  start=mix(math.pi/2,-1.5,s['first']);end=mix(math.pi*1.5,math.tau+.02,s['second']);span=end-start
  for row in range(ROWS):
   v=row/(ROWS-1)
   for col in range(COLS):
    u=col/(COLS-1);p=sample(base,u,v);angle=start+span*u
    initial_radius=math.hypot((.53+.025*v)*math.sin(angle),(.50+.04*v)*math.cos(angle))
    target_radius=math.hypot(p.x-center.x,p.y-center.y);wrap=smooth(.57*s['first']+.43*s['second']);wrap=mix(wrap,s['first'],(1-u)**4);wrap=mix(wrap,s['second'],u**4);radius=mix(initial_radius,target_radius,wrap)+.004*math.sin(18*math.pi*u)*math.sin(math.pi*v)*(1-wrap)
    z=mix(waist+.04-depth*v,p.z,wrap)+s['root'];q=Vector((center.x+radius*math.sin(angle),center.y-radius*math.cos(angle),z));q=q.lerp(p+Vector((0,0,s['root'])),s['finish']);out.append(q);layers.append(span*u/math.tau)
  s['_layers']=layers;return out,s
 for row in range(ROWS):
  v=row/(ROWS-1)
  for col in range(COLS):
   u=col/(COLS-1);original=sample(base,u,v);angle=math.atan2(original.x-center.x,-(original.y-center.y));front=max(0,math.cos(angle))**2;outer=smooth((u-.77)/.10)
   end_hem=waist-.12+.09*front+.037*u
   end_f=max(0,min(1,(end_hem-(waist-depth))/depth))
   if label=='Unfold':
    lag=.18*(1-front)+.08*u;fall=smooth((t-1.70-lag)/1.30);f=(1-fall)*end_f;pivot=1-f/2;z=waist-depth*(v if v<=pivot else 2*pivot-v);returned=smooth((v-pivot)*ROWS);layer=returned
   else:
    f=s['lift']*end_f
    rear_f=max(f,max(0,min(1,(s['rear_height']-(waist-depth))/depth)))
    f=mix(f,rear_f,math.exp(-((u-.64)/.12)**2)*(1-s['transfer']))
    pivot=1-f/2;z=waist-depth*(v if v<=pivot else 2*pivot-v);returned=smooth((v-pivot)*ROWS);layer=returned
    # Broad doubled material remains hanging while the free corner crosses the front.
    sweep=s['sweep_angle']*smooth((u-.78)/.22)*smooth((v-pivot)/max(.12,1-pivot))
    angle+=sweep

   corner=smooth((u-.93)/.07)*smooth((v-.88)/.12);angle+=corner*s['slot_angle']
   effective=max(0,min(1,(waist-z)/depth));p=sample(base,u,effective);radius=.215+.012*u+layer*(.035-.024*u)
   radius+=.002*math.sin(11*angle+1.5*effective)*math.sin(math.pi*effective)*returned
   z,radius=front_tuck(u,v,z,radius,pivot,base,waist,depth,center,s)
   radius+=periodic_radius(base,angle,(waist-z)/depth,center)-.215
   q=Vector((center.x+radius*math.sin(angle),center.y-radius*math.cos(angle),z+(p.z-(waist-depth*effective))+s['root']));q.x+=s.get('weight_shift',0)*(1-v)**2;q.z=max(.018,q.z);out.append(q);layers.append(layer)
 s['_layers']=layers;return out,s
