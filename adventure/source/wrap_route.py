"""Bounded material adjustments for the integration's folded mundu.

The body and vehicle are inputs only. The lower hem can release length when
the thighs bend; the waist follows its immutable anatomical skin anchors.
Wheel routing changes world height only, avoiding radial inflation.
"""
import importlib.util
from pathlib import Path
import sys

import numpy as np

_spec = importlib.util.spec_from_file_location('boarding_cloth_baker',
    Path(__file__).with_name('bake_supported_cloth.py'))
baker = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = baker
_spec.loader.exec_module(baker)


def hem_depths(depths, thigh_axis_y, extension=.060):
    depth = np.asarray(depths, dtype=float)
    bend = baker.SectionEnvelopeGuide.smooth(.15, .65, 1. + thigh_axis_y)
    release = baker.SectionEnvelopeGuide.smooth(.13, .32, depth)
    return depth + extension * bend * release


def torso_weights(depths):
    # The return edge is also waist material. Mixing the femur chart into
    # this band causes a visible pop when the two leg outlines change owner.
    return 1. - baker.SectionEnvelopeGuide.smooth(.065, .115, depths)


def smooth_free_hem(points, binding_depths):
    """Condition only free lower fabric, with a12mm displacement ceiling.

    Waist material and exact standing/seated endpoints remain unchanged.
    Contact fitting runs after this step against each actual body pose.
    """
    source = np.asarray(points)
    if len(source) < 3:
        return source.copy()
    values = source.astype(float)
    padded = np.pad(values, ((2, 2), (0, 0), (0, 0)), mode='edge')
    blurred = sum(padded[i:i+len(values)] * weight
                  for i, weight in enumerate((1., 4., 6., 4., 1.))) / 16.
    free = baker.SectionEnvelopeGuide.smooth(.18, .28, np.asarray(binding_depths))
    phase = np.linspace(0., 1., len(values))
    boundary = (baker.SectionEnvelopeGuide.smooth(0., .08, phase)
                * baker.SectionEnvelopeGuide.smooth(0., .08, 1. - phase))
    delta = baker.limit_vectors(blurred - values, .012)
    result = values + delta * free[None, :, None] * boundary[:, None, None]
    result[0], result[-1] = values[0], values[-1]
    return result.astype(source.dtype)


def settle_lap_lift(lifts, release_per_frame=.008):
    """Keep local support as weight transfers between legs in the 181-pose bake."""
    values = np.asarray(lifts)
    if len(values) < 3:
        return values.copy()
    padded = np.pad(values, ((2, 2), (0, 0)), mode='edge')
    windows = np.lib.stride_tricks.sliding_window_view(padded, 5, axis=0)
    result = np.median(windows, axis=-1)
    for i in range(1, len(result)):
        result[i] = np.maximum(result[i], result[i-1] - release_per_frame)
    for i in range(len(result)-2, -1, -1):
        result[i] = np.maximum(result[i], result[i+1] - release_per_frame)
    return result


class StableWaistBinding(baker.SkinSurfaceBinding):
    """Actual skin anchors with offset orientation in an anatomical frame.

    A skinned hip triangle can flatten/invert while its barycentric anchor
    moves only millimetres. Rebuilding its normal then flips a loose 9cm tuck
    offset by 18cm. The pelvis supplies an independent continuous orientation;
    barycentrics still follow the complete real skin deformation.
    """
    def __init__(self, rest_cloth, rest_skin, indices, mask, reference_basis,
                 **kwargs):
        super().__init__(rest_cloth, rest_skin, indices, mask, **kwargs)
        self.current_basis = np.asarray(reference_basis, dtype=float).copy()
        triangle = np.asarray(rest_skin)[self.triangle_vertices]
        first = baker.SectionEnvelopeGuide.normalize(triangle[:, 1] - triangle[:, 0])
        normal = baker.SectionEnvelopeGuide.normalize(np.cross(
            triangle[:, 1] - triangle[:, 0], triangle[:, 2] - triangle[:, 0]))
        second = np.cross(normal, first)
        vector = (first * self.offsets[:, 0, None] + second * self.offsets[:, 1, None]
                  + normal * self.offsets[:, 2, None])
        self.local_offsets = vector @ np.linalg.inv(self.current_basis).T

    def apply(self, skin, fallback):
        result = np.asarray(fallback, dtype=float).copy()
        triangle = np.asarray(skin)[self.triangle_vertices]
        anchor = np.einsum('mi,mij->mj', self.barycentrics, triangle)
        result[self.bound] = anchor + self.local_offsets @ self.current_basis.T
        return result


class BoardingWrap(baker.SectionEnvelopeGuide):
    def __init__(self, reference, skin_indices, depths, anchors):
        super().__init__(reference, skin_indices, depths, anchors)
        self.original_material_depths = self.material_depths.copy()
        reference_basis = np.asarray(self.reference['standing_bones']['pelvis'][:9]).reshape(3, 3).T
        self.waist_binding = StableWaistBinding(self.standing,
            self.standing_skin, self.skin_indices, self.depths < .115,
            reference_basis=reference_basis, clearance=.012,
            anchor_indices=anchors, prefit_skin=False)
        self.waist_weight = torso_weights(self.depths)

    def build(self, skin, guide_bones, upper_band=False):
        _, _, _, axis = self.femur_frames(guide_bones)
        self.waist_binding.current_basis = np.asarray(guide_bones)[0, :9].reshape(3, 3).T
        self.material_depths = hem_depths(self.original_material_depths, axis[1])
        return super().build(skin, guide_bones, upper_band)


def share_field(values):
    """One gravity displacement for both folded plies and UV seam copies."""
    result = np.asarray(values, dtype=float).copy()
    if len(result) != 5390:
        return result
    regular = result[:4753].reshape(49, 97)
    closure = result[4753:].reshape(49, 13)
    for row in range(24):
        shared = np.maximum(regular[row], regular[48 - row])
        regular[row] = regular[48 - row] = shared
        shared = np.maximum(closure[row], closure[48 - row])
        closure[row] = closure[48 - row] = shared
    for row in range(49):
        a = max(regular[row, 64], closure[row, 0])
        b = max(regular[row, 0], closure[row, 12])
        regular[row, 64] = closure[row, 0] = a
        regular[row, 0] = closure[row, 12] = b
    return result


def support_lap(points, triangles, material_normals, depths, thigh_surface):
    """Lift the lap over the posed thigh, including contacts inside a face.

    Work in world space so the ray follows gravity. Only the upward-facing
    lap participates. The folded plies and split UV seams share the lift.
    """
    from mathutils import Vector
    seed = np.asarray(points)
    triangles = np.asarray(triangles)
    up = np.asarray(material_normals)[:, 1]
    depths = np.asarray(depths)
    lap = (up > .4) & (depths < .18)
    faces = triangles[lap[triangles].any(axis=1)]
    if not len(faces):
        return seed.copy()
    samples = baker.surface_samples(seed, faces, .005)
    facing = np.einsum('mi,mi->m', up[samples.indices], samples.barycentric)
    depth = np.einsum('mi,mi->m', depths[samples.indices], samples.barycentric)
    active = np.flatnonzero((facing > .15) & (depth < .18))
    origins = samples.points(seed)
    origins[:, 1] += .15
    downward = Vector((0., -1., 0.))
    lift = np.zeros(len(seed))
    for index in active:
        hit, normal, _, distance = thigh_surface.ray_cast(Vector(origins[index]), downward, .16)
        if hit is None or normal.y <= .10:
            continue
        required = .15 - distance + .003 / max(.25, normal.y)
        if required > 0.:
            corners = samples.indices[index, samples.barycentric[index] > 0.]
            lift[corners] = np.maximum(lift[corners], required)
    result = seed.copy()
    result[:, 1] += share_field(lift)
    return result


def spread_field(field, edges, lengths, slope=.65):
    result = share_field(field)
    for _ in range(48):
        before = result.copy()
        a, b = edges.T
        np.maximum.at(result, a, before[b] - slope * lengths)
        np.maximum.at(result, b, before[a] - slope * lengths)
        result = share_field(result)
        if np.max(result - before) < 1e-7:
            break
    return result


def below_wheel(seed, triangles, wheel, clearance=.0058,
                maximum=.065, spacing=.004, iterations=10):
    """Cover triangle interiors using a shared, bounded downward field.

    A contact gives a lower bound to ALL its material corners. Averaging
    contact offsets leaves the middle of a long face inside the rim even
    though the corners look clear. A maximum field preserves that bound.
    """
    seed = np.asarray(seed, dtype=float)
    triangles = np.asarray(triangles, dtype=np.int32).reshape(-1, 3)
    local = (seed - wheel.origin) @ wheel.inverse.T
    # A face outside this expanded box cannot reach any wheel part under the
    # entire allowed descent. Test face bounds, never just its corner distance.
    extent = np.array([wheel.radius + .020, .060, wheel.radius + .020])
    extent += maximum + clearance
    face = local[triangles]
    relevant = (face.min(1) <= extent).all(1) & (face.max(1) >= -extent).all(1)
    if not relevant.any():
        return seed.copy(), np.zeros(len(seed)), {'clear': True, 'iterations': 0,
            'max_down_m': 0., 'contact_samples': 0, 'minimum_wheel_m': None,
            'horizontal_displacement_m': 0., 'broadphase': 'expanded face bounds'}
    samples = baker.surface_samples(seed, triangles[relevant], spacing)
    edges = baker.mesh_edges(triangles)
    lengths = np.linalg.norm(seed[edges[:, 1]] - seed[edges[:, 0]], axis=1)
    field = np.zeros(len(seed))
    output = seed.copy()
    contacts = 0
    for iteration in range(iterations):
        points = samples.points(output)
        distances, _ = wheel.signed_distances(points)
        active = distances < clearance - .00001
        if not active.any():
            return output, field, {'clear': True, 'iterations': iteration + 1,
                'max_down_m': float(field.max()), 'contact_samples': contacts,
                'minimum_wheel_m': float(distances.min()),
                'horizontal_displacement_m': 0.}
        contacts = max(contacts, int(active.sum()))
        selected = points[active]
        low = np.zeros(len(selected))
        high = np.full(len(selected), .004)

        def clear(amount):
            point = selected.copy()
            point[:, 1] -= amount
            distance, _ = wheel.signed_distances(point)
            local = (point - wheel.origin) @ wheel.inverse.T
            return (distance >= clearance + .00015) & (local[:, 1] <= 0.)

        for _ in range(8):
            missing = ~clear(high)
            if not missing.any():
                break
            high[missing] *= 2.
        if not clear(high).all():
            raise ValueError('No downward steering route exists')
        for _ in range(15):
            middle = (low + high) * .5
            safe = clear(middle)
            high = np.where(safe, middle, high)
            low = np.where(safe, low, middle)
        # The sample's current field is barycentrically interpolated. Add its
        # required extra descent to that value, then enforce it at each corner.
        old = np.einsum('mi,mi->m', samples.barycentric[active],
                        field[samples.indices[active]])
        required = old + high
        for corner in range(3):
            np.maximum.at(field, samples.indices[active, corner], required)
        field = spread_field(field, edges, lengths)
        if field.max() > maximum:
            raise ValueError(f'Wheel route exceeds bounded {maximum:.3f}m descent')
        output = seed.copy()
        output[:, 1] -= field
    distance, _ = wheel.signed_distances(samples.points(output))
    raise ValueError(f'Wheel route remains intersecting: {distance.min():.6f}m')


def fit_contacts(seed, triangles, skin, wheel, body_clearance=.0018,
                 wheel_clearance=.0032, spacing=.008, iterations=96,
                 binding_depths=None, body_face_mask=None, support_directions=None):
    """Fit the narrow lap gap with simultaneous actual-surface halfspaces.

    The nearest measured thigh/rim gap is 5.56mm. A 1.8mm skin margin and
    3.2mm wheel margin fit it; demanding two 5mm margins cannot. Corrections
    remain local: clear material has a25mm sideways bound. Originally embedded
    material may reach the measured skin surface plus8mm of tangential ease,
    bounded by110mm for a deeply embedded source fold; this repairs the
    measured penetration without inflating material that already clears skin.
    Original buried tuck contacts are preserved rather than inflated outward.
    """
    seed = np.asarray(seed, dtype=float)
    triangles = np.asarray(triangles, dtype=np.int32).reshape(-1, 3)
    local = (seed - wheel.origin) @ wheel.inverse.T
    extent = np.array([wheel.radius + .11, .15, wheel.radius + .11])
    face = local[triangles]
    relevant = (face.min(1) <= extent).all(1) & (face.max(1) >= -extent).all(1)
    outer = np.ones(len(seed), dtype=bool)
    main_outer = outer.copy()
    if len(seed) == 5390:
        outer = np.r_[np.repeat(np.arange(49) <= 24, 97),
                      np.repeat(np.arange(49) <= 24, 13)]
        main_outer = np.r_[
            np.repeat(np.arange(49) <= 24, 97) & np.tile(np.arange(97) <= 64, 49),
            np.repeat(np.arange(49) <= 24, 13)]
    # Original waist contacts also matter. Preserving a pre-existing negative
    # skin distance incorrectly reports "clear" while the outer sheet cuts
    # through the side of the thigh. Deep RETURNED tuck contacts stay free.
    body_faces = outer[triangles].all(1)
    # Include the hem's face interiors too: a temporally conditioned vertex
    # can be clear while the face spanning a bent knee still intersects skin.
    samples = baker.surface_samples(seed, triangles[relevant | body_faces], spacing)
    strict = outer[samples.indices].all(1)
    visible_tube = main_outer[samples.indices].all(1)
    uv = np.zeros((len(seed), 2))
    topology = baker.CorrectionTopology(seed, triangles, uv)
    original = samples.points(seed)
    original_distance, body_normal = skin.signed_distances(original)
    material_direction = None
    directed_family = np.zeros(len(original), dtype=bool)
    initial_route = np.maximum(-original_distance[:len(seed)] + body_clearance, 0.)
    vertex_hidden = (original_distance[:len(seed)] < -.030) & ~main_outer
    initial_route[vertex_hidden] = 0.
    if support_directions is not None:
        support = np.asarray(support_directions, dtype=float)
        if support.shape != seed.shape or not np.isfinite(support).all():
            raise ValueError('Material directions must match the finite cloth vertices')
        support = baker.SectionEnvelopeGuide.normalize(support)
        material_direction = baker.SectionEnvelopeGuide.normalize(
            np.einsum('mi,mij->mj', samples.barycentric, support[samples.indices]))
        directed_family = ((original_distance < -.035)
            & (np.einsum('ij,ij->i', body_normal, material_direction) < .25)
            & visible_tube & (np.linalg.norm(material_direction, axis=1) > .5))
        embedded = ((original_distance[:len(seed)] < -.035) & main_outer
            & (np.einsum('ij,ij->i', body_normal[:len(seed)], support) < .25)
            & (np.linalg.norm(support, axis=1) > .5))
        if embedded.any():
            directed = skin.correction_from_distances(seed[embedded], body_clearance,
                original_distance[:len(seed)][embedded], body_normal[:len(seed)][embedded],
                support[embedded], strict_directions=True)
            initial_route[embedded] = np.maximum(initial_route[embedded], np.linalg.norm(directed, axis=1))
    lateral_limit = share_field(np.clip(
        initial_route + .008, .025, .180))
    vertical_limit = share_field(np.clip(
        initial_route + .008, .040, .180))
    # The closed outer circumference must cover the body at any depth.
    # Only returned/overlapping fold material can be an internal tuck.
    hidden_tuck = (original_distance < -.030) & ~visible_tube
    target = np.minimum(body_clearance, original_distance)
    target[hidden_tuck] = -1.
    target[strict & ~hidden_tuck] = body_clearance
    if body_face_mask is not None:
        from mathutils import Vector
        for index in np.flatnonzero(strict):
            _, _, face, _ = skin.tree.find_nearest(Vector(original[index]))
            if not body_face_mask[face]:target[index] = min(target[index], original_distance[index])
    queried = original.copy()
    body_distance = original_distance.copy()
    points = seed.copy()
    if material_direction is not None and directed_family.any():
        # Start a coherently embedded sheet on its chosen skin surface.
        # Iterating tiny mixed nearest-side steps first can overshoot an
        # already supported neighbour. Requery face interiors in the loop.
        embedded = visible_tube[:len(seed)] & (original_distance[:len(seed)] < 0.)
        embedded &= np.linalg.norm(support, axis=1) > .5
        if binding_depths is not None:
            embedded &= np.asarray(binding_depths) < .14
        projected = skin.correction_from_distances(seed[embedded], body_clearance,
            body_distance[:len(seed)][embedded], body_normal[:len(seed)][embedded],
            support[embedded], strict_directions=True)
        points[embedded] += projected
        points = topology.weld(points)
    maximum_contact = 0
    for iteration in range(iterations):
        actual = samples.points(points)
        # Query precision must be finer than the40um convergence tolerance.
        dirty = np.max(np.abs(actual - queried), axis=1) > .00001
        if dirty.any():
            body_distance[dirty], body_normal[dirty] = skin.signed_distances(actual[dirty])
            queried[dirty] = actual[dirty]
        distance, normal = wheel.signed_distances(actual)
        body_offset = target - body_distance
        wheel_offset = wheel_clearance - distance
        active = (body_offset > .00004) | (wheel_offset > .00004)
        if not active.any():
            delta = points - seed
            protected = body_distance[(original_distance >= body_clearance) | (strict & ~hidden_tuck)]
            return points, {'clear': True, 'iterations': iteration + 1,
                'contact_samples': maximum_contact,
                'max_horizontal_m': float(np.linalg.norm(delta[:, [0, 2]], axis=1).max()),
                'max_vertical_m': float(np.abs(delta[:, 1]).max()),
                'minimum_wheel_m': float(distance.min()),
                'minimum_protected_body_m': float(protected.min()) if len(protected) else None}
        maximum_contact = max(maximum_contact, int(active.sum()))
        wheel_active = wheel_offset > .00004
        if wheel_active.any():
            selected = actual[wheel_active]
            lo = np.zeros(len(selected))
            hi = np.full(len(selected), .004)

            def below(amount):
                p = selected.copy(); p[:, 1] -= amount
                d, _ = wheel.signed_distances(p)
                q = (p - wheel.origin) @ wheel.inverse.T
                return (d >= wheel_clearance + .0002) & (q[:, 1] <= 0.)

            for _ in range(8):
                missing = ~below(hi)
                if not missing.any(): break
                hi[missing] *= 2.
            for _ in range(13):
                middle = (lo + hi) * .5
                clear = below(middle)
                hi = np.where(clear, middle, hi); lo = np.where(clear, lo, middle)
            normal[wheel_active] = [0., -1., 0.]
            wheel_offset[wheel_active] = hi
        correction = np.zeros_like(actual)
        constraint_normal = body_normal.copy()
        constraint_offset = body_offset.copy()
        if material_direction is not None:
            # Retain the source material side only for the original deep,
            # opposite-side ambiguity. A shallow hem contact must not acquire
            # a new route through an entire leg as its neighbours move.
            directed = active & directed_family & (target > 0.) & (body_distance < 0.)
            if directed.any():
                delta = skin.correction_from_distances(actual[directed], body_clearance,
                    body_distance[directed], body_normal[directed], material_direction[directed],
                    strict_directions=True)
                length = np.linalg.norm(delta, axis=1)
                constraint_normal[directed] = delta / np.maximum(length, 1e-12)[:, None]
                constraint_offset[directed] = length
        correction[active] = baker.two_plane_correction(constraint_normal[active],
            constraint_offset[active], normal[active], wheel_offset[active])
        update = topology.distribute_ordered(samples, correction, active)
        update = topology.smooth(update, .12)
        if len(seed) == 5390:
            # Share the vector from the more constrained ply, not opposite
            # signed coordinate-wise maxima which can twist the fold.
            regular = update[:4753].reshape(49, 97, 3)
            for row in range(24):
                a, b = regular[row], regular[48 - row]
                shared = np.where((np.linalg.norm(a, axis=1) >= np.linalg.norm(b, axis=1))[:, None], a, b)
                regular[row] = regular[48 - row] = shared
        points += baker.limit_vectors(update, .004)
        delta = points - seed
        horizontal = baker.limit_vectors(delta[:, [0, 2]], lateral_limit)
        delta[:, 0], delta[:, 2] = horizontal[:, 0], horizontal[:, 1]
        delta[:, 1] = np.maximum(-np.maximum(.080, vertical_limit),
                                  np.minimum(delta[:, 1], vertical_limit))
        points = topology.weld(seed + delta)
    worst = int(np.argmax(body_offset))
    ids = samples.indices[worst]
    diagnostic = {'body_residual_m': float(body_offset[worst]),
        'wheel_residual_m': float(wheel_offset.max()), 'material_vertices': ids.tolist(),
        'original_body_distance_m': float(original_distance[worst]),
        'target_body_distance_m': float(target[worst]),
        'current_body_distance_m': float(body_distance[worst]),
        'deltas': (points[ids] - seed[ids]).tolist()}
    raise ValueError(f'Joint fit residual: {diagnostic}')


def fit_wheel_region(seed, triangles, skin_vertices, skin_indices, wheel):
    """Fit only material near the rim, with the actual thigh as its lower stop."""
    local = (seed - wheel.origin) @ wheel.inverse.T
    extent = np.array([wheel.radius + .03, .05, wheel.radius + .03])
    face = local[triangles]
    relevant = (face.min(1) <= extent).all(1) & (face.max(1) >= -extent).all(1)
    if not relevant.any():
        return seed, {'wheel_contacts': 0}
    samples = baker.surface_samples(seed, triangles[relevant], .005)
    initial, _ = wheel.signed_distances(samples.points(seed))
    near = initial < .025
    if not near.any() or initial.min() >= .0032:
        return seed, {'wheel_contacts': 0, 'wheel_min_m': float(initial.min())}
    samples = baker.SurfaceSamples(samples.indices[near], samples.barycentric[near])
    topology = baker.CorrectionTopology(seed, triangles, np.zeros((len(seed), 2)))
    skin = baker.SkinCollider(skin_vertices, skin_indices)
    points = seed.copy()
    original_skin, _ = skin.signed_distances(samples.points(seed))
    # Preserve pre-existing buried return folds. Material already in the thin
    # thigh-to-rim gap keeps its clearance throughout the correction.
    target = np.minimum(original_skin, .0018)
    last = samples.points(seed)
    bd, bn = skin.signed_distances(last)
    for _ in range(120):
        actual = samples.points(points)
        wd, wn = wheel.signed_distances(actual)
        dirty = np.max(np.abs(actual - last), axis=1) > .00001
        if dirty.any():
            bd[dirty], bn[dirty] = skin.signed_distances(actual[dirty])
            last[dirty] = actual[dirty]
        bo, wo = target - bd, .0032 - wd
        active = (bo > .00006) | (wo > .00006)
        if not active.any():
            return points, {'wheel_contacts': int((initial < .0032).sum()),
                'wheel_min_m': float(wd.min())}
        wheel_active = wo > .00006
        if wheel_active.any():
            contact = actual[wheel_active]
            low = np.zeros(len(contact))
            high = np.full(len(contact), .004)
            def clears(drop):
                probe = contact.copy()
                probe[:, 1] -= drop
                distances, _ = wheel.signed_distances(probe)
                return (distances >= .0034) & (((probe - wheel.origin) @ wheel.inverse.T)[:, 1] <= 0)
            for attempt in range(8):
                missing = ~clears(high)
                if not missing.any():
                    break
                high[missing] *= 2.
            for attempt in range(13):
                mid = (low + high) * .5
                clear = clears(mid)
                high = np.where(clear, mid, high)
                low = np.where(clear, low, mid)
            wn[wheel_active] = [0., -1., 0.]
            wo[wheel_active] = high
        delta = np.zeros_like(actual)
        delta[active] = baker.two_plane_correction(bn[active], bo[active], wn[active], wo[active])
        update = topology.distribute_ordered(samples, delta, active)
        points += baker.limit_vectors(topology.smooth(update, .12), .003)
        points = topology.weld(points)
    raise ValueError(f'Wheel fit remains unresolved: wheel {wd.min():.5f}m, skin loss {bo.max():.5f}m')
