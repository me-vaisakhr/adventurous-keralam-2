"""Reject broken dimensions, loop pops, excessive stretch and unstable steps."""
import array,json,math,sys
from pathlib import Path
R=Path(__file__).resolve().parents[1]
def area(points,cols,rows,inner):
 total=0
 for row in range(rows-1):
  for col in range(cols):
   if inner and col==inner-1:j=row*cols
   elif col==cols-1:continue
   else:j=row*cols+col+1
   i=row*cols+col
   for a,b,c in [(i,j,j+cols),(i,j+cols,i+cols)]:
    u=[points[b*3+k]-points[a*3+k]for k in range(3)];v=[points[c*3+k]-points[a*3+k]for k in range(3)];cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];total+=math.sqrt(sum(x*x for x in cross))*.5
 return total
folder=sys.argv[sys.argv.index('--folder')+1]if '--folder'in sys.argv else 'physical-contacts'
for path in sorted((R/'assets'/folder).glob('*.json')):
 c=json.loads(path.read_text())
 if '--clip'in sys.argv and c['label']!=sys.argv[sys.argv.index('--clip')+1]:continue
 a=array.array('f');a.frombytes((R/'assets'/c['file']).read_bytes());stride=c['cols']*c['rows']*3;assert len(a)==stride*c['frames'];assert all(math.isfinite(v)for v in a)
 step=max((math.sqrt(sum((a[f*stride+i+k]-a[(f-1)*stride+i+k])**2 for k in range(3)))for f in range(1,c['frames'])for i in range(0,stride,3)),default=0)
 reference=area(a[:stride],c['cols'],c['rows'],c.get('inner_columns',0));ratio=max(area(a[f*stride:(f+1)*stride],c['cols'],c['rows'],c.get('inner_columns',0))/reference for f in range(0,c['frames'],12))
 print('PHYSICAL_CACHE_BOUNDS',path.stem,'max_step_m',step,'max_area_ratio',ratio,flush=True);assert step<.18,'Unstable garment jump';assert ratio<1.7,'Excessive material stretch'
 if c['label']=='Jog':assert a[:stride]==a[-stride:],'Jog cloth loop has a position pop'
 print('PHYSICAL_CACHE_INTEGRITY_PASS',path.stem,flush=True)
