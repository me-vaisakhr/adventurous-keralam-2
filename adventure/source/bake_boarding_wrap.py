"""Resumable exact-pose garment bake; never installs game assets.

Default: prepare bases, fit four unique profiles, assemble all six. For
parallel workers use --prepare-only; disjoint --fit-profile/--frames ranges;
then --finalize-only. Native coverage and contour acceptance are separate.
"""
import argparse
import hashlib
import inspect
import json
from pathlib import Path
import sys
import time
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import wrap_route as route
import boarding_surface as surface_fit
from mathutils.bvhtree import BVHTree
baker = route.baker
UNIQUE = ('enter_driver', 'driver', 'enter_passenger', 'passenger')


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write(path, data):
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_bytes(data)
    temp.replace(path)


def write_json(path, data):
    write(path, (json.dumps(data, indent=2) + '\n').encode())


def source_input(path):
    path = Path(path)
    data = json.loads(path.read_text())
    data['_sha256'] = sha(path.read_bytes())
    return path.parent, data


def base_key(manifest, reference):
    text = ''.join(inspect.getsource(v) for v in (route.hem_depths, route.smooth_free_hem,
        route.support_lap, route.share_field, route.settle_lap_lift, prepare,
        route.torso_weights, route.StableWaistBinding, route.BoardingWrap,
        baker.SectionEnvelopeGuide, baker.SkinSurfaceBinding, baker.guided_boundary))
    data = text.encode() + manifest['_sha256'].encode()
    for name in ('metadata.json', 'standing-cloth.f32', 'standing-skin.f32'):
        data += (Path(reference) / name).read_bytes()
    return sha(data)


def solver_key():
    return sha(Path(route.__file__).read_bytes() + Path(baker.__file__).read_bytes() + Path(surface_fit.__file__).read_bytes() + inspect.getsource(fit_profile).encode())


def prepare(path, reference, output):
    directory, manifest = source_input(path)
    output = Path(output); output.mkdir(parents=True, exist_ok=True)
    identity = base_key(manifest, reference)
    marker = output / 'prepared.json'
    if marker.exists():
        old = json.loads(marker.read_text())
        complete = old.get('base_sha256') == identity and len(old.get('profiles', {})) == 4
        if complete and all((output / old['profiles'][n]['base']).exists() and
            (output / old['profiles'][n]['base']).stat().st_size ==
            old['profiles'][n]['frames'] * manifest['vertex_count'] * 12 for n in UNIQUE):
            print('WRAP_BASE_REUSED', identity, flush=True); return old
    n, sn = manifest['vertex_count'], manifest['skin_vertex_count']
    skin_tri = np.fromfile(directory / manifest['skin_indices'], dtype='<i4').reshape(-1, 3)
    depths = np.fromfile(directory / manifest['binding_depths'], dtype='<f4')
    anchors = np.fromfile(directory / manifest['waist_anchor_indices'], dtype='<i4').reshape(-1, 3)
    tri = np.fromfile(directory / manifest['cloth_indices'], dtype='<i4').reshape(-1, 3)
    guide = route.BoardingWrap(reference, skin_tri, depths, anchors)
    spine = np.fromfile(directory / manifest['skin_spine_weights'], dtype='<f4')
    weights = guide.waist_binding.waist_weights(spine, depths)
    for row in range(49):
        weights[4753 + row * 13] = weights[row * 97 + 64]
        weights[4753 + row * 13 + 12] = weights[row * 97]
    write(output / 'waist-weights.f32', weights.tobytes())
    meta = {'version': 2, 'vertex_count': n, 'base_sha256': identity,
        'input_manifest_sha256': manifest['_sha256'],
        'reference': str(Path(reference).resolve()), 'geometry_sources': manifest['geometry_sources'], 'profiles': {}}
    thigh_mask = np.isin(guide.labels[skin_tri], ['thigh_l', 'thigh_r']).any(axis=1)
    thigh_faces = skin_tri[thigh_mask, ::-1].tolist()
    for name in UNIQUE:
        p = next(p for p in manifest['profiles'] if p['id'] == name); count = p['frames']
        skin = np.memmap(directory / p['skin'], mode='r', dtype='<f4', shape=(count, sn, 3))
        seeds = np.memmap(directory / p['seed'], mode='r', dtype='<f4', shape=(count, n, 3))
        roots = np.fromfile(directory / p['roots'], dtype='<f4').reshape(count, 12)
        bones = np.fromfile(directory / p['guide_bones'], dtype='<f4').reshape(count, 5, 12)
        positions = np.empty((count, n, 3), dtype='<f4')
        normals = np.zeros_like(positions)
        for frame in range(count):
            source = baker.person_local(seeds[frame], roots[frame])
            if name.startswith('enter_') and frame == 0:
                positions[frame] = source
            else:
                points, normals[frame], _ = guide.build(baker.person_local(skin[frame], roots[frame]), bones[frame])
                positions[frame] = baker.guided_boundary(source, points, name, frame / max(1, count - 1))
        if name.startswith('enter_'):
            positions = route.smooth_free_hem(positions, depths)
        lifts = np.zeros((count, n), dtype=float)
        for frame, root in enumerate(roots):
            basis = baker.root_basis(root)
            world = positions[frame] @ basis.T + root[9:12]
            thigh = BVHTree.FromPolygons(skin[frame].tolist(), thigh_faces, all_triangles=True)
            fitted = route.support_lap(world, tri, normals[frame] @ basis.T, depths, thigh)
            lifts[frame] = fitted[:, 1] - world[:, 1]
        if name.startswith('enter_'):
            lifts = route.settle_lap_lift(lifts)
            phase = np.linspace(0., 1., count)
            lifts *= baker.SectionEnvelopeGuide.smooth(0., .04, phase)[:, None]
        for frame, root in enumerate(roots):
            positions[frame] += (lifts[frame, :, None]
                * np.linalg.solve(baker.root_basis(root), np.array([0., 1., 0.])))
        filename = name + '.base.f32'; raw = positions.tobytes()
        write(output / filename, raw)
        meta['profiles'][name] = {'frames': count, 'base': filename,
            'base_file_sha256': sha(raw), 'waist_ref': p['waist_ref']}
        write_json(marker, meta)
        print('WRAP_BASE_READY', name, count, flush=True)
    return meta


def fit_profile(path, output, name, start=0, end=None):
    directory, manifest = source_input(path); output = Path(output)
    prepared = json.loads((output / 'prepared.json').read_text())
    if prepared['input_manifest_sha256'] != manifest['_sha256']:
        raise ValueError('Prepared cloth belongs to different body poses')
    p = next(p for p in manifest['profiles'] if p['id'] == name)
    count, n, sn = p['frames'], manifest['vertex_count'], manifest['skin_vertex_count']
    end = count if end is None else min(count, end)
    if not 0 <= start < end <= count: raise ValueError('Invalid frame range')
    base_info = prepared['profiles'][name]
    base = np.memmap(output / base_info['base'], mode='r', dtype='<f4', shape=(count, n, 3))
    if sha(base.tobytes()) != base_info['base_file_sha256']: raise ValueError('Changed base positions')
    skin = np.memmap(directory / p['skin'], mode='r', dtype='<f4', shape=(count, sn, 3))
    roots = np.fromfile(directory / p['roots'], dtype='<f4').reshape(count, 12)
    tri = np.fromfile(directory / manifest['cloth_indices'], dtype='<i4').reshape(-1, 3)
    skin_tri = np.fromfile(directory / manifest['skin_indices'], dtype='<i4').reshape(-1, 3)
    depths = np.fromfile(directory / manifest['binding_depths'], dtype='<f4')
    labels = np.asarray(json.loads((Path(prepared['reference']) / 'metadata.json').read_text())['skin_labels'])
    body_faces = skin_tri[np.isin(labels[skin_tri], ['thigh_l', 'thigh_r', 'pelvis']).any(axis=1), ::-1].tolist()
    bones = np.fromfile(directory / p['guide_bones'], dtype='<f4').reshape(count, 5, 12)
    wheel = baker.SteeringCollider(manifest['steering'])
    identity = sha((prepared['base_sha256'] + base_info['base_file_sha256'] + solver_key()).encode())
    destination = output / 'frames' / name; destination.mkdir(parents=True, exist_ok=True)
    for frame in range(start, end):
        filename = destination / f'{frame:03d}.f32'; marker = filename.with_suffix('.json')
        if filename.exists() and marker.exists():
            previous = json.loads(marker.read_text())
            if previous.get('fit_sha256') == identity and previous.get('positions_sha256') == sha(filename.read_bytes()):
                print('WRAP_FRAME_REUSED', name, frame, flush=True); continue
        began = time.monotonic()
        world = base[frame] @ baker.root_basis(roots[frame]).T + roots[frame, 9:12]
        body = BVHTree.FromPolygons(skin[frame].tolist(), body_faces, all_triangles=True)
        fitted = surface_fit.near_surface(world, tri, depths, body)
        joints = bones[frame, :, 9:12] @ baker.root_basis(roots[frame]).T + roots[frame, 9:12]
        markers, directions = surface_fit.covered_samples(skin[frame], skin_tri, labels, joints)
        fitted = surface_fit.cover_skin(fitted, tri, markers, directions)
        if name.startswith('enter_') and frame == 0:
            fitted = world + baker.limit_vectors(fitted - world, .008)
        fitted, report = route.fit_wheel_region(fitted, tri, skin[frame], skin_tri, wheel)
        local = baker.person_local(fitted, roots[frame]).astype('<f4')
        raw = local.astype('<f4').tobytes(); write(filename, raw)
        write_json(marker, {'frame': frame, 'profile': name, 'fit_sha256': identity,
            'positions_sha256': sha(raw), 'elapsed_seconds': time.monotonic() - began, 'contacts': report})
        print('WRAP_FRAME_READY', name, frame, round(time.monotonic() - began, 2), flush=True)


def soften_standing_clearance(frames, directory, manifest, prepared, profile):
    """Settle slack present in the source standing hem during the first step."""
    from mathutils import Vector
    count, vertices = profile['frames'], manifest['vertex_count']
    depths = np.fromfile(directory / manifest['binding_depths'], dtype='<f4')
    triangles = np.fromfile(directory / manifest['skin_indices'], dtype='<i4').reshape(-1, 3)
    labels = np.asarray(json.loads((Path(prepared['reference']) / 'metadata.json').read_text())['skin_labels'])
    faces = triangles[np.isin(labels[triangles], ['pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r']).any(axis=1)].tolist()
    skin = np.memmap(directory / profile['skin'], dtype='<f4', mode='r',
        shape=(count, manifest['skin_vertex_count'], 3))
    roots = np.fromfile(directory / profile['roots'], dtype='<f4').reshape(count, 12)
    material = baker.SectionEnvelopeGuide.smooth(.035, .055, depths) * (1. - baker.SectionEnvelopeGuide.smooth(.30, .32, depths))
    for i in range(min(9, count)):
        phase = 1. - baker.SectionEnvelopeGuide.smooth(3., 8., i)
        points = np.frombuffer(frames[i], dtype='<f4').reshape(vertices, 3).copy()
        local_skin = baker.person_local(skin[i], roots[i])
        surface = BVHTree.FromPolygons(local_skin.tolist(), faces, all_triangles=True)
        for k in np.flatnonzero(material):
            hit, _, _, distance = surface.find_nearest(Vector(points[k]))
            if distance > .105:
                shift = min(.015, distance - .105) * phase * material[k]
                points[k] += (np.asarray(hit) - points[k]) * (shift / distance)
        surface_fit.close_seams(points)
        frames[i] = points.tobytes()


def condition_contact_motion(frames, base, roots, wheel):
    """Carry sustained contact across neighbouring poses while rejecting one-frame spikes."""
    fitted = np.stack([np.frombuffer(raw, dtype='<f4').reshape(-1, 3) for raw in frames])
    displacement = fitted - base
    padded = np.pad(displacement, ((3, 3), (0, 0), (0, 0)), mode='edge')
    windows = np.lib.stride_tricks.sliding_window_view(padded, 7, axis=0)
    supported = np.median(windows, axis=-1)
    # A moving thigh can carry the supported fold up, then release it gradually.
    # Constrain the loss along the preceding support direction in both time directions.
    for indices in (range(len(frames)), reversed(range(len(frames)))):
        previous = None
        for i in indices:
            if previous is not None:
                length = np.linalg.norm(previous, axis=1)
                direction = previous / np.maximum(length[:, None], 1e-7)
                fall = length - np.einsum('ij,ij->i', supported[i], direction)
                supported[i] += direction * np.maximum(fall - .007, 0.)[:, None]
            previous = supported[i].copy()
    result = base + supported
    # Preserve exact ground/seat handoffs.
    for k in range(min(7, len(frames) // 2)):
        blend = baker.SectionEnvelopeGuide.smooth(0., 7., k)
        for i in (k, len(frames) - k - 1):
            result[i] = fitted[i] * (1. - blend) + result[i] * blend
    drop = np.zeros(result.shape[:2])
    for i, root in enumerate(roots):
        basis = baker.root_basis(root)
        current = result[i] @ basis.T + root[9:12]
        original = fitted[i] @ basis.T + root[9:12]
        near, _ = wheel.signed_distances(current)
        contact, _ = wheel.signed_distances(original)
        supported = 1. - baker.SectionEnvelopeGuide.smooth(.014, .055, np.minimum(near, contact))
        drop[i] = np.maximum(current[:, 1] - original[:, 1], 0.) * supported
    # Maintain the underside route before and after contact. Keeping an
    # isolated raw pose here reintroduces a sharp change at the steering rim.
    for i in range(1, len(drop)):
        drop[i] = np.maximum(drop[i], drop[i-1] - .009)
    for i in range(len(drop)-2, -1, -1):
        drop[i] = np.maximum(drop[i], drop[i+1] - .009)
    if drop.any():
        for i, root in enumerate(roots):
            down = np.linalg.solve(baker.root_basis(root), np.array([0., -1., 0.]))
            result[i] += drop[i, :, None] * down
        for i in range(len(frames)-9, len(frames)):
            blend = baker.SectionEnvelopeGuide.smooth(len(frames)-9, len(frames)-1, i)
            result[i] = result[i] * (1. - blend) + fitted[i] * blend
    # A triangle spanning the underside of the rim can touch between its
    # vertices. Ease the supported fold down 5 mm at maximum, only in the
    # last part of the driver transfer where the thigh passes under the rim.
    for i, root in enumerate(roots):
        phase = i / (len(frames) - 1)
        blend = baker.SectionEnvelopeGuide.smooth(.84, .91, phase) * (1. - baker.SectionEnvelopeGuide.smooth(.965, 1., phase))
        if blend > 0:
            basis = baker.root_basis(root)
            distance, _ = wheel.signed_distances(result[i] @ basis.T + root[9:12])
            weight = 1. - baker.SectionEnvelopeGuide.smooth(.012, .045, distance)
            result[i] += (weight * blend)[:, None] * np.linalg.solve(basis, [0., -.005, 0.])
    return [pose.astype('<f4').tobytes() for pose in result]


def settle_inner_tuck(frames, profile, roots, wheel):
    """Carry the returned cloth over the leading thigh as weight moves onto the seat.

    Anchors are mesh material indices in the folded 49-row sheet. Offsets
    are metres in character space. The return ply and the outer hem have
    independent influence, so lifting an inner fold cannot inflate the skirt.
    """
    if profile == 'enter_driver':
        folds = [(3719, (.004, .055, -.005)), (2754, (-.021, -.024, -.024)),
                 (2367, (.007, .036, .006))]
        keys = [(130, (0, 0, 0)), (139, (1.4, 1.3, 0)), (140, (1.4, 1.3, .07)),
                (141, (1.4, 1.3, .16)),
                (142, (1.4, 1.45, .55)), (143, (1.4, 1.45, .85)),
                (144, (1.4, .95, 1.)), (145, (1.4, .45, 1.)),
                (146, (1.4, .15, 1.15)), (149, (1.4, 0, 1.15)), (160, (0, 0, 0))]
    else:
        folds = [(4735, (.002, -.045, -.004)), (2841, (-.007, .039, .001)),
                 (2333, (.023, -.019, -.027)), (2645, (.006, .012, -.009))]
        keys = [(130, (0, 0, 0, 0)), (139, (1, .65, 1, 0)), (143, (1, .65, 1, 1)),
                (145, (1, .65, 1, .6)), (157, (0, 0, 0, 0))]
    rows = np.r_[np.repeat(np.arange(49), 97), np.repeat(np.arange(49), 13)]
    phases = np.array([frame / 180. for frame, _ in keys])
    weights = np.array([value for _, value in keys])
    for i, frame in enumerate(frames):
        phase = i / (len(frames) - 1)
        if not phases[0] < phase < phases[-1]:
            continue
        points = np.frombuffer(frame, dtype='<f4').reshape(-1, 3)
        fitted = points.copy()
        for j, (anchor, offset) in enumerate(folds):
            # Use both spatial and material distance to keep nearby layers independent.
            distance = np.linalg.norm(points - points[anchor], axis=1) / .067
            row_distance = (rows - rows[anchor]) / 5.
            influence = np.exp(-.5 * (distance**2 + row_distance**2))
            movement = np.interp(phase, phases, weights[:, j]) * np.asarray(offset)
            if profile == 'enter_driver' and anchor == 2367:
                # The hem turns diagonally over the knee before it releases.
                turn = baker.SectionEnvelopeGuide.smooth(141/180, 143/180, phase)
                turn *= 1. - baker.SectionEnvelopeGuide.smooth(144/180, 146/180, phase)
                movement += turn * np.array([.005915, .004755, .006511])
            fitted += influence[:, None] * movement
        if profile == 'enter_driver':
            basis = baker.root_basis(roots[i])
            origin = roots[i, 9:12]
            start, _ = wheel.signed_distances(points @ basis.T + origin)
            end, _ = wheel.signed_distances(fitted @ basis.T + origin)
            free = baker.SectionEnvelopeGuide.smooth(.02, .065, np.minimum(start, end))
            fitted = (points + (fitted - points) * free[:, None]).astype('<f4')
            # The opposite lip slides under the turned hem as the leg pivots.
            slip = baker.SectionEnvelopeGuide.smooth(138/180, 142/180, phase)
            slip *= 1. - baker.SectionEnvelopeGuide.smooth(145/180, 149/180, phase)
            if slip > 0.:
                anchor = 2387
                distance = np.linalg.norm(points - points[anchor], axis=1) / .067
                along = (rows - rows[anchor]) / 5.
                weight = np.exp(-.5 * (distance**2 + along**2))
                fitted += slip * weight[:, None] * np.array([-.012, .0024, -.0084])
        surface_fit.close_seams(fitted)
        frames[i] = fitted.tobytes()


def support_seated_knee(frames, roots, wheel):
    """Support the inner lap where the second knee swings under the steering rim."""
    for i, (frame, root) in enumerate(zip(frames, roots)):
        phase = i / (len(frames) - 1)
        lift = baker.SectionEnvelopeGuide.smooth(151/180, 157/180, phase)
        lift *= 1. - baker.SectionEnvelopeGuide.smooth(161/180, 173/180, phase)
        if lift <= 0:
            continue
        points = np.frombuffer(frame, dtype='<f4').reshape(-1, 3).copy()
        basis = baker.root_basis(root)
        world = points @ basis.T + root[9:12]
        distance = np.linalg.norm(world - world[20*97 + 6], axis=1)
        rim_distance, _ = wheel.signed_distances(world)
        free = baker.SectionEnvelopeGuide.smooth(.0018, .011, rim_distance)
        contact = np.exp(-.5 * (distance / .068)**2) * free * lift
        points += contact[:, None] * np.linalg.solve(basis, [0., .0055, 0.])
        frames[i] = points.tobytes()


def finalize(path, output):
    directory, manifest = source_input(path); output = Path(output)
    prepared = json.loads((output / 'prepared.json').read_text())
    if prepared['input_manifest_sha256'] != manifest['_sha256']: raise ValueError('Changed body input')
    result = {'version': 2, 'vertex_count': manifest['vertex_count'], 'space': 'person_local',
        'waist_weights': 'waist-weights.f32', 'profiles': {}, 'diagnostics': {},
        'input_manifest_sha256': manifest['_sha256'], 'geometry_sources': manifest['geometry_sources'],
        'base_sha256': prepared['base_sha256'], 'solver_sha256': solver_key(),
        'assembly_sha256': sha((inspect.getsource(soften_standing_clearance)
            + inspect.getsource(condition_contact_motion) + inspect.getsource(settle_inner_tuck) + inspect.getsource(support_seated_knee) + inspect.getsource(finalize)).encode()),
        'body_geometry_edited': False, 'native_acceptance': 'pending'}
    specs = {p['id']: p for p in manifest['profiles']}
    for name in UNIQUE:
        p = specs[name]; base_info = prepared['profiles'][name]
        identity = sha((prepared['base_sha256'] + base_info['base_file_sha256'] + solver_key()).encode())
        frames, reports = [], []
        for frame in range(p['frames']):
            filename = output / 'frames' / name / f'{frame:03d}.f32'
            raw = filename.read_bytes(); report = json.loads(filename.with_suffix('.json').read_text())
            if report['fit_sha256'] != identity or report['positions_sha256'] != sha(raw):
                raise ValueError(f'{name}/{frame} has stale fitted data')
            if len(raw) != manifest['vertex_count'] * 12: raise ValueError('Incomplete positions')
            frames.append(raw); reports.append(report['contacts'])
        if name.startswith('enter_'):
            soften_standing_clearance(frames, directory, manifest, prepared, p)
            base = np.fromfile(output / base_info['base'], dtype='<f4').reshape(p['frames'], manifest['vertex_count'], 3)
            roots = np.fromfile(directory / p['roots'], dtype='<f4').reshape(p['frames'], 12)
            wheel = baker.SteeringCollider(manifest['steering'])
            frames = condition_contact_motion(frames, base, roots, wheel)
            settle_inner_tuck(frames, name, roots, wheel)
            if name == 'enter_driver':
                support_seated_knee(frames, roots, wheel)
        else:
            # At neutral pedals, keep exactly the last fold that settled on
            # the seat. As the driver presses the pedal its separate fit
            # gradually takes over.
            stride = manifest['vertex_count'] * 12
            with (output / ('enter_' + name + '.positions.f32')).open('rb') as entry:
                entry.seek(-stride, 2)
                seated = entry.read(stride)
            first = np.frombuffer(frames[0], dtype='<f4')
            offset = np.frombuffer(seated, dtype='<f4') - first
            if len(frames) > 1:
                frames[1] = (np.frombuffer(frames[1], dtype='<f4') + .5 * offset).tobytes()
            frames[0] = seated
        write(output / (name + '.positions.f32'), b''.join(frames))
        write(output / p['waist_ref'], (directory / p['waist_ref']).read_bytes())
        result['profiles'][name] = {'frames': p['frames'], 'file': name + '.positions.f32', 'waist_ref': p['waist_ref']}
        result['diagnostics'][name] = reports
        if name.startswith('enter_'):
            reverse = 'exit_' + name[6:]
            if not baker.reversed_profile_streams_match(directory, p, specs[reverse],
                ('skin', 'roots', 'guide_bones', 'waist_ref')):
                raise ValueError(f'{reverse} does not exactly reverse {name}')
            write(output / (reverse + '.positions.f32'), b''.join(reversed(frames)))
            ref = specs[reverse]['waist_ref']; write(output / ref, (directory / ref).read_bytes())
            result['profiles'][reverse] = {'frames': p['frames'], 'file': reverse + '.positions.f32', 'waist_ref': ref}
            result['diagnostics'][reverse] = {'exact_reverse_of': name}
    write_json(output / 'manifest.json', result)
    print('WRAP_ALL_PROFILES_ASSEMBLED', str(output), flush=True)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', required=True); parser.add_argument('--reference', required=True)
    parser.add_argument('--output', required=True); parser.add_argument('--prepare-only', action='store_true')
    parser.add_argument('--fit-profile', choices=UNIQUE); parser.add_argument('--frames', help='START:END')
    parser.add_argument('--finalize-only', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    if args.finalize_only: finalize(args.manifest, args.output)
    elif args.fit_profile:
        start, end = map(int, args.frames.split(':')) if args.frames else (0, None)
        fit_profile(args.manifest, args.output, args.fit_profile, start, end)
    else:
        prepare(args.manifest, args.reference, args.output)
        if not args.prepare_only:
            for name in UNIQUE: fit_profile(args.manifest, args.output, name)
            finalize(args.manifest, args.output)
