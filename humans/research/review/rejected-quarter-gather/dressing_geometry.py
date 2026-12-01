"""Continuous material-coordinate sheet paths for the reference dressing study.

Authored guide geometry, not a free cloth dynamics solver. A travelling fold
preserves material ordering; an S fold models gathering through the hands.
"""
import math
from mathutils import Vector
COLS=97;ROWS=49
DURATIONS={'Wear':8.4,'Fold':8.1,'Unfold':3.6}
PHASES={'Wear':[(0,.8,'Hold the sheet'),(.8,2.6,'First wrap'),(2.6,4.4,'Overlap the free edge'),(4.4,6.3,'Secure the upper edge'),(6.3,7.3,'Release the shirt'),(7.3,8.4,'Settle')],'Fold':[(0,.6,'Reach for the cloth'),(.6,5.9,'Gather and lift'),(5.9,7.1,'Secure the front madakku'),(7.1,8.1,'Release and settle')],'Unfold':[(0,.8,'Take the front tuck'),(.8,1.25,'Release the tuck'),(1.25,2.8,'Let the sheet down'),(2.8,3.6,'Settle')]}
def smooth(x):x=max(0,min(1,x));return x*x*(3-2*x)
def mix(a,b,t):return a*(1-t)+b*t
def sample(points,u,v):
 c=max(0,min(COLS-1,u*(COLS-1)));r=max(0,min(ROWS-1,v*(ROWS-1)));a=int(c);b=min(a+1,COLS-1);j=int(r);k=min(j+1,ROWS-1)
 return points[j*COLS+a].lerp(points[j*COLS+b],c-a).lerp(points[k*COLS+a].lerp(points[k*COLS+b],c-a),r-j)
def fold_state(t,waist,depth):
 if t<.6:return {'vg':.25,'h':waist-depth*.25,'gather':0,'settle':0,'rows':[.25,.25],'held':[False,False],'reach':smooth(t/.6)}
 cursor=.6
 for pull,vg in enumerate([.25,.5,.75,1.]):
  low=waist-depth*.25 if pull==0 else waist+.020-depth*.25
  high=waist if pull==3 else waist+.020
  if t<cursor+.8:
   f=smooth((t-cursor)/.8);return {'vg':vg,'h':mix(low,high,f),'gather':1,'settle':0,'rows':[vg,vg],'held':[True,True],'reach':1}
  cursor+=.8
  if pull==3:break
  if t<cursor+.7:
   f=(t-cursor)/.7;q=smooth(max(0,(f-.5)*2));v=vg+.25*q;h=high-depth*.25*q
   rows=[vg if f<.5 else mix(vg,vg+.25,smooth((f-.5)*2)),mix(vg,vg+.25,smooth(min(1,f*2)))]
   return {'vg':v,'h':h,'gather':1,'settle':0,'rows':rows,'held':[f<.5 or f>.96,f>.48],'reach':1,'regrip':f}
  cursor+=.7
 return {'vg':1.,'h':waist,'gather':1,'settle':smooth((t-cursor)/1.2),'rows':[1.,1.],'held':[t<cursor+1.2,t<cursor+1.0],'reach':1,'release':smooth((t-(cursor+1.2))/1.0)}
def state(label,t,waist,depth):
 if label=='Wear':
  first=smooth((t-.8)/1.8);second=smooth((t-2.6)/1.8);finish=smooth((t-4.4)/1.9);release=smooth((t-6.3)/1.0)
  return {'first':first,'second':second,'finish':finish,'release':release,'root':0.0,'lean':.055*math.sin(math.pi*min(t/6.3,1)),'shirt_lift':1-release,'held':[t<5.7,t<6.5],'reach':1,'rows':[0.,0.],'cols':[0.,1.]}
 if label=='Fold':
  s=fold_state(t,waist,depth);bend=smooth(t/.5)*(1-smooth((t-5.4)/1.5));s.update(root=0.0,lean=.30*bend,shirt_lift=0,cols=[.26,1.]);return s
 lift=smooth(t/.7);fall=smooth((t-1.25)/1.55);s={'settle':1.,'fold_amount':1-fall,'root':0.0,'lean':.07*math.sin(math.pi*min(t/2.8,1)),'shirt_lift':0,'held':[.6<t<1.25,.6<t<1.12],'reach':lift,'release':smooth((t-1.2)/.8),'rows':[1.,1.],'cols':[.26,1.]};return s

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
   end_hem=waist-.12+.09*front+.03*smooth((u-.96)/.04)-.085*outer*math.sin(math.pi*max(0,min(1,(u-.80)/.20)))
   end_f=max(0,min(1,(end_hem-(waist-depth))/depth))
   if label=='Unfold':
    f=s['fold_amount']*end_f;pivot=1-f/2;z=waist-depth*(v if v<=pivot else 2*pivot-v);returned=smooth((v-pivot)*ROWS);layer=returned
   else:
    vg=s['vg'];h=s['h'];hem=h-depth*(1-vg);f=max(0,min(1,(hem-(waist-depth))/depth));f=mix(f,end_f,s['settle']);pivot=1-f/2;z=waist-depth*(v if v<=pivot else 2*pivot-v);returned=smooth((v-pivot)*ROWS);layer=returned
    if t>=.6 and s['settle']<1:
     joint=(vg+(waist-h)/depth)/2
     gathered=waist-depth*v if v<=joint else waist-depth*(2*joint-v)if v<=vg else h-depth*(v-vg)
     g=max(front,math.exp(-((u-.26)/.10)**2),math.exp(-((u-1.0)/.10)**2))*(1-s['settle']);z=mix(z,gathered,g);returned=max(returned,g*smooth((v-joint)*ROWS));gather_layer=smooth((v-joint)*ROWS)+smooth((v-vg)*ROWS);layer=mix(layer,gather_layer,g)
   effective=max(0,min(1,(waist-z)/depth));p=sample(base,u,effective);radius=math.hypot(p.x-center.x,p.y-center.y);material_radius=math.hypot(original.x-center.x,original.y-center.y);radius+=.008*layer+.006*u
   radius+=.002*math.sin(11*angle+1.5*effective)*math.sin(math.pi*effective)*returned
   q=Vector((center.x+radius*math.sin(angle),center.y-radius*math.cos(angle),z+(p.z-(waist-depth*effective))+s['root']));q.z=max(.018,q.z);out.append(q);layers.append(layer)
 s['_layers']=layers;return out,s
