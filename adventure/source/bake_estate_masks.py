"""Bake the north-valley mask using upstream FastNoise2's C API."""
import argparse
import ctypes as C
import hashlib
import json
import math
from pathlib import Path
import struct
import zlib

parser = argparse.ArgumentParser()
parser.add_argument("library", type=Path, help="FastNoise2 v1.1.1 strict-FP shared library")
parser.add_argument("project", type=Path)
parser.add_argument("--verify", action="store_true")
args = parser.parse_args()
lib = C.CDLL(str(args.library.resolve()))
graph_path = Path(__file__).with_name("estate_mask_graph.json")
graph = json.loads(graph_path.read_text())
region = next(c for c in json.loads((args.project / "assets/terrain/chunks.json").read_text())["chunks"] if c["id"] == graph["region"])
x0, z0 = region["origin"]
nx, nz = region["cells"]
assert region["spacing"] == 1
output = args.project / "assets/terrain"
fptr = C.POINTER(C.c_float)

def bind(name, result, *arguments):
    fn = getattr(lib, name)
    fn.restype, fn.argtypes = result, arguments
    return fn

count = bind("fnGetMetadataCount", C.c_int)
name = bind("fnGetMetadataName", C.c_char_p, C.c_int)
make = bind("fnNewFromMetadata", C.c_void_p, C.c_int, C.c_uint)
release = bind("fnDeleteNodeRef", None, C.c_void_p)
var_count = bind("fnGetMetadataVariableCount", C.c_int, C.c_int)
var_name = bind("fnGetMetadataVariableName", C.c_char_p, C.c_int, C.c_int)
set_float = bind("fnSetVariableFloat", C.c_bool, C.c_void_p, C.c_int, C.c_float)
sample = bind("fnGenUniformGrid2D", None, C.c_void_p, fptr, C.c_float, C.c_float, C.c_int, C.c_int, C.c_float, C.c_float, C.c_int, fptr)
node_ids = {name(i).decode(): i for i in range(count())}

def noise(layer, ox, oz, width, height):
    node_id = node_ids[layer["node"]]
    handle = make(node_id, 0xffffffff)
    assert handle
    try:
        param = next(i for i in range(var_count(node_id)) if var_name(node_id, i) == b"Feature Scale")
        assert set_float(handle, param, layer["metres"])
        result = (C.c_float * (width * height))()
        sample(handle, result, ox, oz, width, height, 1, 1, graph["seed"] + layer["seed_offset"], None)
        return result
    finally:
        release(handle)

def unit(x):
    return min(1., max(0., x))

def tile(ox, oz, w, h):
    soil, fine, damp = [noise(layer, ox, oz, w, h) for layer in graph["layers"]]
    rows = []
    for j in range(h):
        row = bytearray()
        for i in range(w):
            k = i + j * w
            x, z = ox + i, oz + j
            surface = region["surfaceIds"][x - x0 + (z - z0) * (nx + 1)]
            iron = unit(.53 + soil[k] * .31 + fine[k] * .14)
            moisture = unit(.31 + damp[k] * .37 - soil[k] * .08)
            cover = unit(.39 + (1. - iron) * .25 + damp[k] * .24 + fine[k] * .16)
            # Terrain author's painted IDs override noise for lane/pad and wet ditch.
            if surface == 1:
                iron, moisture, cover = .66, .18, 0.
            elif surface == 2:
                iron, moisture, cover = .32, .88, 0.
            elif surface != 0:
                raise ValueError(f"Unknown surface ID {surface}")
            # Reserve the grate and embankment apron along the culvert span.
            e = region["exclusions"]
            if abs(z - e["culvertZ"]) <= 2:
                for (xa, za), (xb, zb) in zip(region["road"], region["road"][1:]):
                    if za <= z <= zb:
                        lane_x = xa + (xb - xa) * (z - za) / (zb - za)
                        if abs(x - lane_x - e["ditchOffset"]) <= 2:
                            cover = 0.
                        break
            for reserve in graph["habitat_exclusions"]:
                if math.hypot(x - reserve["x"], z - reserve["z"]) <= reserve["radius"]:
                    cover = 0.
            row.extend(round(v * 255) for v in (iron, moisture, cover))
        rows.append(bytes(row))
    return rows

def png(rows):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", nx+1, nz+1, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(b"".join(b"\0" + row for row in rows), 9)) + chunk(b"IEND", b""))

mx, mz = nx // 2, nz // 2
rows = []
seams = 0
for start_z, cells_z in [(z0, mz), (z0 + mz, nz - mz)]:
    left = tile(x0, start_z, mx+1, cells_z+1)
    right = tile(x0+mx, start_z, nx-mx+1, cells_z+1)
    for a, b in zip(left, right):
        assert a[-3:] == b[:3], "Independent east/west borders disagree"
        seams += 1
    band = [a+b[3:] for a,b in zip(left,right)]
    if rows:
        assert rows[-1] == band[0], "Independent north/south borders disagree"
        seams += nx+1
        band = band[1:]
    rows.extend(band)
assert rows == tile(x0, z0, nx+1, nz+1), "Monolithic bake disagrees with independent tiles"
asset = png(rows)
target = output / "estate_masks.png"
if args.verify:
    assert target.read_bytes() == asset, "Stored mask is stale"
else:
    target.write_bytes(asset)
print(json.dumps({"graph":graph["version"],"seed":graph["seed"],"size":[nx+1,nz+1],"sharedSamples":seams,
                  "source":graph["upstream"],"sha256":hashlib.sha256(asset).hexdigest(),"verification":args.verify}))
