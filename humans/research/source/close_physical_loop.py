"""Close a simulated periodic cache with a bounded endpoint window.
The result must be body-contact audited again before it can be accepted.
"""
import json,array,math
from pathlib import Path
R=Path(__file__).resolve().parents[1];path=R/'assets/physical-contacts/Jog-long.json';c=json.loads(path.read_text());file=R/'assets'/c['file'];backup=file.with_name('jog-long-unclosed.bin')
if not backup.exists():backup.write_bytes(file.read_bytes())
a=array.array('f');a.frombytes(backup.read_bytes());out=array.array('f',a);stride=c['cols']*c['rows']*3;frames=c['frames'];window=10
smooth=lambda t:t*t*t*(10+t*(-15+6*t))
for i in range(stride):
 first=a[i];last=a[(frames-1)*stride+i];average=(first+last)*.5;vf=a[stride+i]-first;vl=last-a[(frames-2)*stride+i];velocity=(vf+vl)*.5
 for f in range(window+1):
  u=f/window;w=1-smooth(u);out[f*stride+i]+= (average-first)*w+(velocity-vf)*f*(1-u)**2
 for distance in range(window+1):
  f=frames-1-distance;u=distance/window;w=1-smooth(u);out[f*stride+i]+=(average-last)*w+(velocity-vl)*(-distance)*(1-u)**2
 out[i]=average;out[(frames-1)*stride+i]=average
file.write_bytes(out.tobytes());c['loop_closed']=True;c['loop_window_frames']=window;c['raw_physics_file']='physical-contacts/'+backup.name;path.write_text(json.dumps(c,indent=2));print('PHYSICAL_LOOP_CLOSED',max(abs(out[i]-out[(frames-1)*stride+i])for i in range(stride)))
