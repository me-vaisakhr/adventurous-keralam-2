"""The actual rendered triangles may overlap in projection, but must not intersect.

Canonical checks isolate the authored sheet from skin fitting and physics.
Cache checks use the native triangle diagonal and include between-frame samples.
"""
import sys,json,array,math,argparse
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
parser=argparse.ArgumentParser();parser.add_argument('--cache',choices=['dressing','dressing-guides']);parser.add_argument('--label',choices=['Fold','Unfold'],default='Fold');parser.add_argument('--all',action='store_true');parser.add_argument('--elliptic',action='store_true');parser.add_argument('--actual-profile',action='store_true');parser.add_argument('--frame',type=float);args=parser.parse_args(sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else [])
def intersections(points,cols,rows):
 faces=[]
 for r in range(rows-1):
  for c in range(cols-1):
   a=r*cols+c;faces.extend([(a,a+1,a+1+cols),(a,a+1+cols,a+cols)])
 sets=[set(face)for face in faces];tree=BVHTree.FromPolygons(points,faces,all_triangles=True,epsilon=1e-8);bad=[]
 for i,j in tree.overlap(tree):
  if i>=j or sets[i]&sets[j]:continue
  mids=[sum((points[k]for k in faces[f]),Vector())/3 for f in [i,j]]
  if any(abs(p.x-.012)<.24 and p.z>.48 and p.y<-.05 for p in mids):bad.append((i,j))
 return bad
results=[]
if not args.cache:
 from dressing_geometry import COLS,ROWS,sheet
 base=[]
 for r in range(ROWS):
  for c in range(COLS):
   u=c/(COLS-1);angle=-1.5+(math.tau+1.5)*u;radius=(.18+.045*math.sin(angle)**2 if args.elliptic else .215)+.006*u;base.append(Vector((.012+radius*math.sin(angle),-.012-radius*math.cos(angle),.955-.8*r/(ROWS-1))))
 if args.actual_profile:
  d=json.loads((R/'assets/dressing-guides/Fold.json').read_text());raw=array.array('f');raw.frombytes((R/'assets'/d['file']).read_bytes());base=[]
  for i in range(COLS*ROWS):
   p=Vector((raw[i*3],-raw[i*3+2],raw[i*3+1]));u=(i%COLS)/(COLS-1);radial=Vector((p.x-.012,p.y+.012,0));p-=radial.normalized()*.006*u;base.append(p)
  from body_chart import smooth_body_chart
  base=smooth_body_chart(base,COLS,ROWS,Vector((.012,-.012,0)))
  actual_waist=sum(p.z for p in base[:COLS])/COLS;actual_depth=actual_waist-sum(p.z for p in base[-COLS:])/COLS
 for frame in ([args.frame]if args.frame is not None else range(90,244,1)if args.all and args.label=='Fold'else range(0,109)if args.all else [114,138,156,170,180,195,210,243]if args.label=='Fold'else [0,12,24,36,43,48,60,72,90,108]):
  points,_=sheet(args.label,frame/30,base,actual_waist if args.actual_profile else .955,actual_depth if args.actual_profile else .8,Vector((.012,-.012,0)));bad=intersections(points,COLS,ROWS);results.append({'frame':frame,'crossings':len(bad),'examples':bad[:8]})
else:
 for label in ['Fold','Unfold']:
  d=json.loads((R/'assets'/args.cache/f'{label}.json').read_text());a=array.array('f');a.frombytes((R/'assets'/d['file']).read_bytes());stride=d['cols']*d['rows']*3
  samples=([args.frame]if args.frame is not None else [f*.5 for f in range(0,487)]if label=='Fold'and args.all else [f*.5 for f in range(0,217)]if args.all else [114,138,156,170,180,195,210,243]if label=='Fold'else [0,12,24,36])
  for frame in samples:
   f=int(frame);fraction=frame-f;g=min(f+1,d['frames']-1);points=[Vector((a[f*stride+i]*(1-fraction)+a[g*stride+i]*fraction,-a[f*stride+i+2]*(1-fraction)-a[g*stride+i+2]*fraction,a[f*stride+i+1]*(1-fraction)+a[g*stride+i+1]*fraction))for i in range(0,stride,3)];bad=intersections(points,d['cols'],d['rows']);results.append({'clip':label,'frame':frame,'crossings':len(bad),'examples':bad[:8]})
failures=[x for x in results if x['crossings']];name='tuck21-'+(args.cache or 'canonical')+'-embedding.json';(R/'review'/name).write_text(json.dumps({'samples':len(results),'failures':failures,'total_crossing_pairs':sum(x['crossings']for x in results)},indent=2));print('TUCK_EMBEDDING',args.cache or 'canonical','samples',len(results),'failed',len(failures),'pairs',sum(x['crossings']for x in results),'examples',failures[:4],flush=True);assert not failures,'The front tuck still contains intersecting rendered triangles';print('TUCK_EMBEDDING_PASS',flush=True)
