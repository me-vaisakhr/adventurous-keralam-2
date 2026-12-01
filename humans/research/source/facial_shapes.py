"""Anatomical facial morphs for the existing MakeHuman body topology."""
import bpy,gzip,json,math,hashlib,addon_utils
from pathlib import Path
from mathutils import Vector,Quaternion
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
R=Path(__file__).resolve().parents[1]
addon_utils.enable('bl_ext.user_default.mpfb',default_set=False)
from bl_ext.user_default.mpfb.services.locationservice import LocationService
DATA=Path(LocationService.get_mpfb_data('targets'))/'expression/units'
def add_facial_shapes(body,eyes,brows):
 assert len(body.data.vertices)==13380,'Facial targets require the verified body topology'
 neutral=[v.co.copy()for v in body.data.vertices];sources=[]
 if not body.data.shape_keys:body.shape_key_add(name='Basis')
 def target(unit):
  result=[Vector((0,0,0))for _ in neutral]
  for population,weight in [('asian',.65),('african',.20),('caucasian',.15)]:
   path=DATA/population/(unit+'.target.gz');sources.append({'file':str(path.relative_to(DATA)),'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
   for line in gzip.open(path,'rt'):
    if not line.strip()or line.startswith('#'):continue
    i,x,y,z=line.split();i=int(i)
    if i<len(result):result[i]+=Vector((float(x),-float(z),float(y)))*(.1*weight)
  return result
 def combine(parts):
  out=[Vector((0,0,0))for _ in neutral]
  for name,weight in parts:
   for i,d in enumerate(target(name)):out[i]+=d*weight
  return out
 definitions={'BlinkLeft':[('eye-left-closure',1)],'BlinkRight':[('eye-right-closure',1)],'BrowSoft':[('eyebrows-left-up',.65),('eyebrows-right-up',.65),('eyebrows-left-inner-up',.25),('eyebrows-right-inner-up',.25)],'MouthSoft':[('mouth-corner-puller',1)]}
 deltas={};report={}
 for name,parts in definitions.items():
  delta=combine(parts);deltas[name]=delta;key=body.shape_key_add(name=name)
  for i,v in enumerate(key.data):v.co=neutral[i]+delta[i]
  moved=[i for i,d in enumerate(delta)if d.length>1e-7];assert moved and all(neutral[i].z>1.40 for i in moved),'Facial shape affects non-face skin'
  assert max(d.length for d in delta)<.04,'Reject exaggerated or wrongly scaled face target'
  report[name]={'vertices':len(moved),'max_displacement_m':max(d.length for d in delta)}
 # Follow the skin under the separate eyebrow hair cards.
 tree=BVHTree.FromPolygons(neutral,[tuple(p.vertices)for p in body.data.polygons]);brows.shape_key_add(name='Basis');key=brows.shape_key_add(name='BrowSoft')
 for i,v in enumerate(brows.data.vertices):
  hit,normal,poly,distance=tree.find_nearest(v.co);indices=list(body.data.polygons[poly].vertices)[:3];a,b,c=[neutral[j]for j in indices];da,db,dc=[deltas['BrowSoft'][j]for j in indices];key.data[i].co=v.co+barycentric_transform(hit,a,b,c,da,db,dc)
 # Rotate each eyeball about its own centre; no head or body deformation.
 eyes.shape_key_add(name='Basis');eye_neutral=[v.co.copy()for v in eyes.data.vertices];centers={sign:sum((v for v in eye_neutral if v.x*sign>0),Vector())/sum(1 for v in eye_neutral if v.x*sign>0)for sign in [-1,1]}
 for name,axis,angle in [('LookRight',(0,0,1),.18),('LookLeft',(0,0,1),-.18),('LookUp',(1,0,0),-.14),('LookDown',(1,0,0),.14)]:
  key=eyes.shape_key_add(name=name);q=Quaternion(Vector(axis),angle)
  for i,v in enumerate(eye_neutral):center=centers[1 if v.x>0 else -1];key.data[i].co=center+q@(v-center)
 report['eye_centers']={str(k):list(v)for k,v in centers.items()};report['sources']=sources
 (R/'review/facial-shape-audit.json').write_text(json.dumps(report,indent=2));print('FACIAL_SHAPES_READY',report['BlinkLeft'],report['BlinkRight'],flush=True)
 return report
