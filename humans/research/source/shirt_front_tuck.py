"""Lift and tuck the lower front shirt behind the raised mundu, leaving sides/back loose."""
from mathutils import Vector

def tuck_shirt_front(shirt):
 changed=0
 # Wearing ease for the cloth layer beneath the folded outfit's shirt.
 for v in shirt.data.vertices:
  if v.co.z<1.06 and abs(v.co.x)<.235:
   amount=max(0,min(1,(1.06-v.co.z)/.12));radial=Vector((v.co.x,v.co.y+.012,0))
   if radial.length>.00001:v.co+=radial.normalized()*.008*amount
 for v in shirt.data.vertices:
  if v.co.z>=1.055 or v.co.y>=-.04 or abs(v.co.x)>=.17:continue
  side=max(0,1-(abs(v.co.x)/.17)**2);side=side*side*(3-2*side)
  front=max(0,min(1,(-v.co.y-.04)/.06))
  lower=max(0,min(1,(1.055-v.co.z)/.16));lower=lower*lower*(3-2*lower)
  amount=side*front*lower
  v.co.z+=.04*amount;v.co.y+=.012*amount;changed+=1
 shirt.data.update();print('SHIRT_FRONT_TUCK',shirt.name,changed,flush=True)
 return shirt
