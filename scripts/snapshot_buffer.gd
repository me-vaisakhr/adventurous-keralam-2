extends RefCounted
const MAX_MESSAGE=262144
const MAX_QUEUE=4194304
const HISTORY=12
var pending=''
var rejected=false
func clear()->void:pending='';rejected=false
func feed(bytes:PackedByteArray)->Array:
 var result:Array=[]
 pending+=bytes.get_string_from_utf8()
 if pending.length()>MAX_QUEUE:rejected=true;pending='';return result
 var lines=pending.split('\n',true);pending=String(lines[-1]);lines.remove_at(lines.size()-1)
 if pending.length()>MAX_MESSAGE:rejected=true;pending='';return result
 for index in range(lines.size()):
  var line=String(lines[index])
  if line.length()>MAX_MESSAGE:rejected=true;pending='';return []
  # A render/asset stall can queue many valid messages. Decode only the
  # bounded newest history, rather than treating their combined size as one.
  if index<lines.size()-HISTORY or line.is_empty():continue
  var frame:Variant=JSON.parse_string(line)
  if frame is Dictionary and frame.get('version')==1:result.append(frame)
 return result
