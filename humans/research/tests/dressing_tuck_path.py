from pathlib import Path
import array,json,math
R=Path(__file__).resolve().parents[1]/'assets';d=json.loads((R/'dressing-guides/Fold.json').read_text());a=array.array('f');a.frombytes((R/d['file']).read_bytes());n=d['cols']*d['rows'];i=(n-1)*3
point=lambda frame:a[frame*n*3+i:frame*n*3+i+3]
start=point(156);lift=point(170);insert=point(180);end=point(d['frames']-1)
assert lift[1]>start[1]+.012,'The tuck phase needs a real lift, not a stationary hold'
assert end[1]<start[1]-.005,'The raised end must be pressed down into the fastening'
assert math.hypot(insert[0]-.012,insert[2]-.012)<math.hypot(lift[0]-.012,lift[2]-.012)-.008,'No inward press during the tuck'
assert abs(end[0]-.012)<.025,'Do not shift the final kara to the side'
print('DRESSING_TUCK_PATH_PASS')
