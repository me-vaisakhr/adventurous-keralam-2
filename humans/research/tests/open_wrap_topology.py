"""The seated physics candidate must be one open rectangular sheet."""
import json,sys
from pathlib import Path
r=Path(__file__).resolve().parents[1];folder='projected-pilots'if '--projected'in sys.argv else 'tailored-pilots'if '--tailored'in sys.argv else 'wardrobe';c=json.loads((r/'assets'/folder/'Floor-long.json').read_text());assert c.get('inner_columns',0)==0,'Closed tube plus disconnected overlap is not a single open cloth sheet';assert c['construction']=='open-rectangular-wrap';assert abs(c['total_mass_kg']-.45)<.001
print('OPEN_WRAP_TOPOLOGY_PASS')
