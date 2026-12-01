"""Sparse actual sole samples for heel/toe ground contact, including body targets."""
import json,numpy as np

def export_contacts(body,path):
 basis=body.data.shape_keys.key_blocks['Basis'];xyz=np.array([tuple(p.co)for p in basis.data]);height=float(xyz[:,2].max());markers=[]
 for sign in [-1,1]:
  ids=[i for i,p in enumerate(xyz)if p[0]*sign>0 and p[2]<height*.012]
  chosen=set()
  for axis in [0,1]:
   chosen.add(min(ids,key=lambda i:xyz[i,axis]));chosen.add(max(ids,key=lambda i:xyz[i,axis]))
  chosen.add(min(ids,key=lambda i:xyz[i,2]))
  for i in sorted(chosen):
   weights={body.vertex_groups[g.group].name:float(g.weight)for g in body.data.vertices[i].groups if body.vertex_groups[g.group].name in ['foot_l','ball_l','calf_l','foot_r','ball_r','calf_r'] and g.weight>.001}
   total=sum(weights.values());weights={k:v/total for k,v in weights.items()}
   def point(key):
    p=key.data[i].co;return [round(float(p.x),6),round(float(p.z),6),round(float(-p.y),6)]
   markers.append({'point':point(basis),'weights':weights,'morphs':{k.name:point(k)for k in body.data.shape_keys.key_blocks if k.name!='Basis'}})
 data=json.loads(path.read_text());data['sole_contacts']=markers;path.write_text(json.dumps(data,separators=(',',':')))
 print('SOLE_CONTACTS',len(markers),flush=True)
