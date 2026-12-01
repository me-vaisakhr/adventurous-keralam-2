import bpy,sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from contact_activities import authored_activities
label=sys.argv[sys.argv.index('--clip')+1];rig,body,shirt,clips,height,scene,cam=prepare_actor();standing=next(c for c in clips if c['label']=='Standing')['frames'][0];new=authored_activities(rig,body,standing,only=label);path=ROOT/'source/activity-clips.json';existing=json.loads(path.read_text());existing=[c for c in existing if c['label']!=label]+new;temporary=path.with_suffix('.tmp');temporary.write_text(json.dumps(existing,separators=(',',':')));temporary.replace(path);print('ACTIVITY_REBUILT',label,flush=True)
