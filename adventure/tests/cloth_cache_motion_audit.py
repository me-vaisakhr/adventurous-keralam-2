#!/usr/bin/env python3
"""Independent cache continuity witness using actual exported body triangles.

Standard library only. This imports no baker, envelope, or collision cage.
The native cloth_candidate_audit checks that these exported body vertices
match the current rendered rig before these measurements are used.
"""
from array import array
import argparse
import json
import math
from pathlib import Path


def load(path, kind="f"):
    values = array(kind)
    values.frombytes(Path(path).read_bytes())
    return values


def add(a, b):
    return tuple(a[i] + b[i] for i in range(3))


def sub(a, b):
    return tuple(a[i] - b[i] for i in range(3))


def mul(a, scale):
    return tuple(value * scale for value in a)


def dot(a, b):
    return sum(a[i] * b[i] for i in range(3))


def point(values, index):
    return tuple(values[index * 3:index * 3 + 3])


def transform(roots, frame, local):
    root = roots[frame * 12:frame * 12 + 12]
    return tuple(root[9 + axis] + sum(root[col * 3 + axis] * local[col]
                 for col in range(3)) for axis in range(3))


def closest_triangle(p, a, b, c):
    """Exact closest point and barycentric weights (including face interiors)."""
    ab, ac, ap = sub(b, a), sub(c, a), sub(p, a)
    d1, d2 = dot(ab, ap), dot(ac, ap)
    if d1 <= 0 and d2 <= 0:
        return a, (1, 0, 0)
    bp = sub(p, b)
    d3, d4 = dot(ab, bp), dot(ac, bp)
    if d3 >= 0 and d4 <= d3:
        return b, (0, 1, 0)
    vc = d1 * d4 - d3 * d2
    if vc <= 0 and d1 >= 0 and d3 <= 0:
        v = d1 / (d1 - d3)
        return add(a, mul(ab, v)), (1 - v, v, 0)
    cp = sub(p, c)
    d5, d6 = dot(ab, cp), dot(ac, cp)
    if d6 >= 0 and d5 <= d6:
        return c, (0, 0, 1)
    vb = d5 * d2 - d1 * d6
    if vb <= 0 and d2 >= 0 and d6 <= 0:
        w = d2 / (d2 - d6)
        return add(a, mul(ac, w)), (1 - w, 0, w)
    va = d3 * d6 - d5 * d4
    if va <= 0 and d4 - d3 >= 0 and d5 - d6 >= 0:
        w = (d4 - d3) / ((d4 - d3) + (d5 - d6))
        return add(b, mul(sub(c, b), w)), (0, 1 - w, w)
    denominator = va + vb + vc
    if abs(denominator) < 1e-30:
        distances = [(dot(sub(p, value), sub(p, value)), value, weights)
                     for value, weights in ((a, (1, 0, 0)), (b, (0, 1, 0)), (c, (0, 0, 1)))]
        _, value, weights = min(distances)
        return value, weights
    v, w = vb / denominator, vc / denominator
    return add(a, add(mul(ab, v), mul(ac, w))), (1 - v - w, v, w)


def nearest_body(p, skin, indices, frame, vertex_count):
    best = math.inf
    result = None
    offset = frame * vertex_count
    for tri in range(0, len(indices), 3):
        ids = indices[tri:tri + 3]
        vertices = [point(skin, offset + index) for index in ids]
        # Exact AABB lower bound skips distant faces without body proxies.
        bound = sum(max(min(vertex[axis] for vertex in vertices) - p[axis], 0,
                        p[axis] - max(vertex[axis] for vertex in vertices)) ** 2
                    for axis in range(3))
        if bound >= best:
            continue
        closest, weights = closest_triangle(p, *vertices)
        delta = sub(p, closest)
        distance = dot(delta, delta)
        if distance < best:
            best = distance
            result = {"skin_vertex_ids": list(ids), "barycentric": weights,
                      "skin_point": closest, "skin_gap_m": math.sqrt(distance)}
    return result


def inspect(directory, source, profile, metadata, candidate, threshold):
    count = int(metadata["vertex_count"])
    specification = next(p for p in metadata["profiles"] if p["id"] == profile)
    filename = candidate.get("profiles", {}).get(profile, {}).get("file", profile + ".positions.f32")
    positions = load(directory / filename)
    frames = len(positions) // (count * 3)
    if any(not math.isfinite(value) for value in positions):
        return {"profile": profile, "frames": frames, "temporal_checked": False,
                "invalid": True, "reason": "non-finite candidate positions"}
    if frames != int(specification["frames"]):
        return {"profile": profile, "frames": frames, "temporal_checked": False,
                "reason": "full source-aligned cache required"}
    peak = (0.0, 0, 0)
    seam_peak = (0.0, 0, ())
    stride = count * 3
    for frame in range(frames):
        for row in range(49):
            for pair in ((row * 97 + 64, 49 * 97 + row * 13),
                         (row * 97, 49 * 97 + row * 13 + 12)):
                a = point(positions, frame * count + pair[0])
                b = point(positions, frame * count + pair[1])
                distance = math.dist(a, b)
                if distance > seam_peak[0]:
                    seam_peak = (distance, frame, pair)
    for frame in range(1, frames):
        a, b = (frame - 1) * stride, frame * stride
        for vertex in range(count):
            k = vertex * 3
            delta = [positions[b + k + axis] - positions[a + k + axis] for axis in range(3)]
            distance_squared = sum(value * value for value in delta)
            if distance_squared > peak[0]:
                peak = (distance_squared, frame, vertex)
    squared, frame, vertex = peak
    result = {"profile": profile, "frames": frames, "temporal_checked": frames > 1,
              "maximum_local_step_m": math.sqrt(squared), "to_frame": frame, "vertex": vertex,
              "maximum_wrapped_seam_gap_m": seam_peak[0], "seam_to_frame": seam_peak[1],
              "seam_pair": seam_peak[2], "seam_exceeds_limit": seam_peak[0] > .00001}
    if frames < 2:
        return result
    roots = load(source / specification["roots"])
    skin = load(source / specification["skin"])
    indices = load(source / metadata["skin_indices"], "i")
    uv = load(source / metadata["uv"])
    depths = load(source / metadata["binding_depths"])
    previous = transform(roots, frame - 1, point(positions, (frame - 1) * count + vertex))
    current = transform(roots, frame, point(positions, frame * count + vertex))
    support = nearest_body(previous, skin, indices, frame - 1, int(metadata["skin_vertex_count"]))
    advanced = (0, 0, 0)
    for index, weight in zip(support["skin_vertex_ids"], support["barycentric"]):
        advanced = add(advanced, mul(point(skin, frame * int(metadata["skin_vertex_count"]) + index), weight))
    support_motion = sub(advanced, support["skin_point"])
    residual = sub(sub(current, previous), support_motion)
    result.update({"uv": list(uv[vertex * 2:vertex * 2 + 2]), "binding_depth_m": depths[vertex],
                   "world_previous": previous, "world_current": current,
                   "previous_actual_body_support": support,
                   "transported_actual_body_support": advanced,
                   "actual_body_support_step_m": math.sqrt(dot(support_motion, support_motion)),
                   "body_relative_residual_m": math.sqrt(dot(residual, residual)),
                   "residual_limit_m": threshold,
                   "residual_exceeds_limit": dot(residual, residual) > threshold * threshold})
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("--input", type=Path, default=Path("/tmp/monsoon-natural-cloth-input"))
    parser.add_argument("--profile", default="enter_driver,exit_driver,enter_passenger,exit_passenger")
    parser.add_argument("--max-residual", type=float, default=.025)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    metadata = json.loads((args.input / "manifest.json").read_text())
    manifest_path = args.candidate / "manifest.json"
    candidate = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    rows = [inspect(args.candidate, args.input, profile, metadata, candidate, args.max_residual)
            for profile in args.profile.split(",")]
    result = {"candidate": str(args.candidate), "input": str(args.input),
              "note": "Each witness is the exact globally largest local cache step; the body-relative residual transports its nearest actual skin triangle. This is a lower bound on the worst body-relative residual, sufficient to reject a pop, not a dense upper bound.",
              "profiles": rows}
    encoded = json.dumps(result, indent=2)
    print(encoded)
    if args.output:
        args.output.write_text(encoded + "\n")
    if any(row.get("residual_exceeds_limit") or row.get("seam_exceeds_limit") or row.get("invalid") for row in rows):
        raise SystemExit(1)
    raise SystemExit(0 if all(row.get("temporal_checked") for row in rows) else 2)


if __name__ == "__main__":
    main()
