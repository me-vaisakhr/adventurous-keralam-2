"""Contact fitting for a folded mundu over an intact seated or boarding body."""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import wrap_route as route

baker = route.baker


def close_seams(points):
    primary = points[:4753].reshape(49, 97, 3)
    closure = points[4753:].reshape(49, 13, 3)
    closure[:, 0] = primary[:, 64]
    closure[:, -1] = primary[:, 0]


def near_surface(points, faces, depths, surface):
    """Resolve shallow folds using the local skin tangent at vertices and face centres."""
    faces = faces[(depths[faces] < .185).any(axis=1)]
    probes = np.concatenate((points, points[faces].mean(axis=1)))
    corrections = np.zeros_like(probes)
    for i, point in enumerate(probes):
        origin = Vector(point)
        hit, normal, _, distance = surface.find_nearest(origin, .029)
        if hit is None:
            continue
        signed = (origin - hit).dot(normal)
        if signed < .003:
            ease = 1. - baker.SectionEnvelopeGuide.smooth(.019, .029, distance)
            corrections[i] = np.asarray(normal) * ((.003 - signed) * ease)
    count = len(points)
    delta = corrections[:count].copy()
    face_delta = corrections[count:]
    order = np.argsort(np.linalg.norm(face_delta, axis=1), kind='stable')
    for corner in faces.T:
        candidate = np.zeros_like(delta)
        candidate[corner[order]] = face_delta[order]
        replace = np.linalg.norm(candidate, axis=1) > np.linalg.norm(delta, axis=1)
        delta[replace] = candidate[replace]
    fitted = points + delta
    close_seams(fitted)
    return fitted


def covered_samples(skin, skin_faces, labels, joints):
    """Sample exposed-facing skin over the pelvis and proximal two-thirds of each thigh."""
    samples, directions = [], []
    face_labels = labels[skin_faces]
    for name, hip, knee in [('thigh_l', 1, 3), ('thigh_r', 2, 4), ('pelvis', 0, None)]:
        selected = (face_labels == name).any(axis=1)
        if knee is None:
            selected &= ~np.isin(face_labels, ['thigh_l', 'thigh_r', 'calf_l', 'calf_r']).any(axis=1)
        xyz = skin[skin_faces[selected]]
        normals = baker.SectionEnvelopeGuide.normalize(
            np.cross(xyz[:, 2] - xyz[:, 0], xyz[:, 1] - xyz[:, 0]))
        for t in range(5):
            for u in range(5 - t):
                weights = np.array([t, u, 4-t-u]) * .25
                points = np.einsum('ijk,j->ik', xyz, weights)
                radial = points - joints[hip]
                if knee is None:
                    keep = radial[:, 1] < .038
                else:
                    axis = joints[knee] - joints[hip]
                    along = radial @ axis / (axis @ axis)
                    keep = (along > -.045) & (along < .695)
                    radial -= along[:, None] * axis
                samples.extend(points[keep])
                directions.extend(baker.SectionEnvelopeGuide.normalize(
                    baker.SectionEnvelopeGuide.normalize(radial[keep]) + normals[keep]))
    return np.asarray(samples), np.asarray(directions)


def cover_skin(points, faces, skin_points, directions):
    """Find missing wrap from the skin side and move the supporting cloth triangles."""
    fitted = points.copy()
    origins = [Vector(p) for p in skin_points + .003 * directions]
    rays = [Vector(d) for d in directions]
    reverse_rays = [-d for d in rays]
    face_list = faces.tolist()
    for _ in range(6):
        tree = BVHTree.FromPolygons(fitted.tolist(), face_list, all_triangles=True)
        delta = np.zeros_like(fitted)
        maximum = np.zeros(len(fitted))
        for j, origin in enumerate(origins):
            if tree.ray_cast(origin, rays[j], .15)[0] is not None:
                continue
            hit, _, face, distance = tree.ray_cast(origin, reverse_rays[j], .048)
            if hit is None:
                continue
            for k in faces[face]:
                if distance > maximum[k]:
                    maximum[k] = distance
                    delta[k] = (distance + .003) * directions[j]
        if not maximum.any():
            break
        fitted += baker.limit_vectors(delta, .012)
        close_seams(fitted)
    return fitted
