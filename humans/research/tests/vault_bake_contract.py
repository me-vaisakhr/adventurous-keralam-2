"""Reject incomplete caches, mismatched motion and the old per-vertex mass error."""
import json,hashlib,sys
from pathlib import Path
r=Path(__file__).resolve().parents[1];clip=json.loads((r/'assets/contact-vault-motion.json').read_text());digest=hashlib.sha256(json.dumps(clip['frames'],separators=(',',':')).encode()).hexdigest()
folder=sys.argv[sys.argv.index('--folder')+1]if '--folder'in sys.argv else 'vault-bound'
for mode in ['long','folded']:
 c=json.loads((r/'assets'/folder/('Vault-'+mode+'.json')).read_text());assert c.get('completed_frames')==c['frames']==len(clip['frames']),'Incomplete cloth trial';assert c.get('motion_digest')==digest,'Cloth belongs to another body motion';assert .15<c.get('total_mass_kg',0)<.8,'Implausible total cloth mass';assert abs(c['cols']*c['rows']*c['vertex_mass_kg']-c['total_mass_kg'])<1e-6,'Vertex mass must divide total mass';assert not c['pressure_enabled'],'Pressure can inflate the mundu'
print('VAULT_BAKE_CONTRACT_PASS')
