extends RefCounted
# Body-local fixture coordinates measured from the imported jeep (metres).
const IDS=['driver','passenger','rear-left','rear-right']
static func seat(id:String)->Dictionary:
 var rear=id.begins_with('rear-');var side=-1.0 if id in ['passenger','rear-left']else 1.0
 return {'id':id,'label':{'driver':'Driver','passenger':'Front passenger','rear-left':'Rear left bench','rear-right':'Rear right bench'}.get(id,'Seat'),
  'rear':rear,'side':side,'hip':Vector3(side*(.54 if rear else .37),1.136 if rear else .988 if id=='passenger'else .985,1.10 if rear else .270),
  'yaw':(-side*PI/2.0)if rear else PI,'entry':Vector3(side*.24,0,2.23)if rear else Vector3(side*1.23,0,.18),
  'door':'tailgate'if rear else 'door-right'if side>0 else 'door-left',
  'feet':{'l':Vector3(side*.075,.708717,1.21 if side>0 else .99),'r':Vector3(side*.075,.708717,.99 if side>0 else 1.21)}if rear else {'l':Vector3(.19,.718015,-.038561)if side>0 else Vector3(-.48,.708714,-.14),'r':Vector3(.50,.718015,-.030868)if side>0 else Vector3(-.26,.708714,-.14)}}
static func action_seat(action:String)->String:
 return {'enter':'driver','enter-passenger':'passenger','enter-rear-left':'rear-left','enter-rear-right':'rear-right'}.get(action,'')
static func root_transform(id:String)->Transform3D:
 var data=seat(id);return Transform3D(Basis(Vector3.UP,float(data.yaw)),Vector3(data.hip)-Vector3(0,.975,0))
