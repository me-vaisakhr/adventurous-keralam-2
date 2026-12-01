#!/usr/bin/env python3
"""Fit the frozen mundu seed to exact exported poses, without changing the body.

Run with Blender (its BVH and bundled NumPy are the only dependencies)::

    Blender --background --factory-startup --threads 1 --python \
        bake_supported_cloth.py -- --manifest /tmp/input/manifest.json \
        --output /tmp/supported-cloth

The v1 manifest contains world-space f32 seed/skin/root arrays. Output RGB f32
arrays are person-local positions, in the original vertex order. This is a
reference-specific collision correction bake, not a replacement cloth simulator.
Only the displacement field is smoothed, so the supplied folds remain intact.
Godot's clockwise skin triangles are reversed when constructing the Blender BVH.
"""
from __future__ import annotations

import argparse
from dataclasses import asdict, dataclass, replace
import hashlib
import json
from pathlib import Path
import sys
import time

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

BAKER_VERSION = 5


@dataclass
class Parameters:
    clearance: float = .0055
    minimum_clearance: float = .0035
    wheel_clearance: float = .005
    iterations: int = 12
    surface_iterations: int = 24
    sample_spacing: float = .012
    validation_spacing: float = .006
    max_correction: float = .22
    max_step: float = .012
    smoothing: float = .28
    surface_smoothing: float = .075
    temporal_smoothing: float = .0
    stretch_limit: float = 1.18
    stretch_relaxation: float = .06
    tolerance: float = .00004


@dataclass
class GuidedGuardParameters:
    body_iterations: int = 16
    body_max_displacement: float = .035
    body_clearance: float = .0055
    body_sample_spacing: float = .012
    wheel_iterations: int = 64
    wheel_max_displacement: float = .035
    wheel_clearance: float = .0058
    wheel_sample_spacing: float = .004
    material_rate_m_per_frame: float = .003


def limit_vectors(vectors, maximum):
    length = np.linalg.norm(vectors, axis=-1)
    return vectors * np.minimum(1., maximum / np.maximum(length, 1e-12))[..., None]


def waist_pin_weights(binding_depths):
    """The actual waist lies above the bind hip, not at depth zero."""
    blend = np.clip((np.asarray(binding_depths) + .045) / .04, 0., 1.)
    return 1. - blend * blend * (3. - 2. * blend)


def waist_overlay_fade(binding_depths):
    """Keep the actual waist on the torso; release the next ten centimetres."""
    blend = np.clip((np.asarray(binding_depths, dtype=float) + .005) / .1, 0., 1.)
    return np.maximum(0., 1. - blend * blend * (3. - 2. * blend))


class SkinCollider:
    """Signed closest points on the actual closed, posed skin mesh."""

    def __init__(self, vertices, godot_indices):
        vertices = np.asarray(vertices, dtype=np.float64)
        self.bounds = [vertices.min(axis=0).tolist(), vertices.max(axis=0).tolist()]
        indices = np.asarray(godot_indices, dtype=np.int32).reshape(-1, 3)[:, ::-1]
        self.tree = BVHTree.FromPolygons(vertices.tolist(), indices.tolist(),
                                        all_triangles=True, epsilon=0.)
        t = vertices[indices]
        self.triangles = t
        self.volume = float(np.einsum("ij,ij->i", t[:, 0],
                            np.cross(t[:, 1], t[:, 2])).sum() / 6.)

    def contains(self, point):
        # Oriented crossing count gives a union for overlapping closed pieces;
        # plain odd/even parity would incorrectly empty their overlap.
        if any(point[axis] < self.bounds[0][axis] or point[axis] > self.bounds[1][axis]
               for axis in range(3)):
            return False
        direction = Vector((.8192319, .3711357, .4361273)).normalized()
        origin = Vector(point)
        winding = 0
        for _ in range(96):
            hit, normal, _, _ = self.tree.ray_cast(origin, direction, 4.)
            if hit is None:
                inside = winding>0
                location,outward,_,distance = self.tree.find_nearest(Vector(point))
                nearest_inside = (Vector(point)-location).dot(outward)<0.
                if distance>1e-5 and inside!=nearest_inside:
                    alternate = Vector((-.431329,.791137,.436127)).normalized()
                    probe = Vector(point)
                    second_winding = 0
                    for _ in range(96):
                        second_hit,second_normal,_,_ = self.tree.ray_cast(probe,alternate,4.)
                        if second_hit is None:
                            break
                        facing = second_normal.dot(alternate)
                        if abs(facing)>1e-6:
                            second_winding += 1 if facing>0. else -1
                        probe = second_hit+alternate*.00001
                    if (second_winding>0)==inside:
                        return inside
                    # A ten-micrometre ray advance can skip a grazing entry
                    # immediately after another overlapping piece's exit.
                    # Solid angle winding resolves that rare disagreement.
                    relative = self.triangles-np.asarray(point)
                    a,b,c = relative[:,0],relative[:,1],relative[:,2]
                    la,lb,lc = (np.linalg.norm(value,axis=1) for value in (a,b,c))
                    determinant = np.einsum('ij,ij->i',a,np.cross(b,c))
                    denominator = (la*lb*lc+np.einsum('ij,ij->i',a,b)*lc
                        +np.einsum('ij,ij->i',b,c)*la+np.einsum('ij,ij->i',c,a)*lb)
                    return float(np.arctan2(determinant,denominator).sum()/(2*np.pi))>.5
                return inside
            facing = normal.dot(direction)
            if abs(facing) > 1e-6:
                winding += 1 if facing > 0 else -1
            origin = hit + direction * .00001
        raise ValueError("Skin ray exceeded 96 crossings; check exported closed skin")

    def nearest_exterior(self, point, location, normal, magnitude):
        # At self contact the nearest triangle can be an internal skin sheet.
        # A tiny probe on its outward side distinguishes that sheet from the
        # actual exterior of the closed body. Only interior queries need this.
        if not self.contains(location + normal * .00002):
            return location, normal, magnitude
        radius = max(.003, magnitude * 1.5)
        for _ in range(11):
            candidates = self.tree.find_nearest_range(point, radius)
            candidates.sort(key=lambda hit: hit[3])
            for candidate, outward, _, distance in candidates:
                if outward.length_squared > .5 and not self.contains(candidate + outward * .00002):
                    return candidate, outward, distance
            radius *= 2.
        raise ValueError("No exterior body surface found from an interior skin query")

    def signed_distances(self, points):
        points = np.asarray(points, dtype=np.float64)
        distance = np.empty(len(points), dtype=np.float64)
        outward = np.empty_like(points)
        for i, p in enumerate(points):
            point = Vector(p)
            location, normal, _, magnitude = self.tree.find_nearest(point)
            if location is None:
                raise ValueError("The skin BVH has no triangles")
            inside = self.contains(point)
            if inside:
                location, normal, magnitude = self.nearest_exterior(point, location, normal, magnitude)
            difference = point - location
            sign = -1. if inside else 1.
            distance[i] = sign * magnitude
            outward[i] = difference * (sign / max(difference.length, 1e-12)) if magnitude > 1e-5 else normal
        return distance, outward

    def corrections(self, points, clearance, directions=None):
        distance, outward = self.signed_distances(points)
        return self.correction_from_distances(points, clearance, distance, outward, directions), distance

    def correction_from_distances(self, points, clearance, distance, outward, directions=None,
                                  strict_directions=False):
        correction = outward * np.maximum(clearance - distance, 0.)[:, None]
        if directions is not None:
            directions = np.asarray(directions)
            # Deeply embedded points may be on either side of a medial plane.
            # A supplied coherent garment direction resolves that ambiguity.
            selected = ((distance < -.035) & ((outward * directions).sum(axis=1) < .25)
                        & (np.linalg.norm(directions, axis=1) > .5))
            if strict_directions:
                selected = (distance < 0.) & (np.linalg.norm(directions, axis=1) > .5)
            for i in np.flatnonzero(selected):
                direction = Vector(directions[i]).normalized()
                origin = Vector(points[i])
                travelled = 0.
                for _ in range(32):
                    hit, normal, _, length = self.tree.ray_cast(origin, direction, .45-travelled)
                    if hit is None:
                        break
                    candidate = hit + direction*(clearance/max(.25,normal.dot(direction)))
                    if normal.dot(direction)>.05 and not self.contains(candidate):
                        correction[i] = np.asarray(candidate)-points[i]
                        break
                    travelled += length+.00002
                    if travelled>=.45:
                        break
                    origin = hit+direction*.00002
        return correction


class SteeringCollider:
    """Actual rim sweep, calibrated swept spokes, and the separate horn hub.

    The wheel plane is local XZ, axle Y. A complete spoke sweep prevents fabric
    passing between spokes as steering turns, without filling the rounded rim's
    corners with an unnecessarily thick cylinder.
    """

    def __init__(self, description):
        self.origin = np.asarray(description["origin"], dtype=np.float64)
        self.basis = np.asarray(description["basis"], dtype=np.float64).T
        self.inverse = np.linalg.inv(self.basis)
        self.major_radius = float(description['radius'])
        self.tube = float(description['tube'])
        self.radius = self.major_radius+self.tube
        scale = self.major_radius/.2039
        self.half_height = float(description.get('disk_half_height',.0080002*scale))
        self.disk_radius = float(description.get('disk_radius',.194096*scale))
        self.disk_bevel = float(description.get('disk_bevel',.002*scale))
        self.hub_radius = float(description.get('hub_radius',.0250056*scale))
        self.hub_center = float(description.get('hub_center',.019*scale))
        self.hub_half_height = float(description.get('hub_half_height',.0060002*scale))
        self.hub_bevel = float(description.get('hub_bevel',.002*scale))
        outer = np.linspace(-np.pi/2,np.pi/2,7)
        inner = np.linspace(np.pi/2,3*np.pi/2,7)
        # Exact full-steering sweep of the authored 64 x 12 torus mesh. Inner
        # major facets reach farther into the hole than the nominal smooth torus.
        self.rim_profile = np.concatenate([
            np.column_stack([self.major_radius+self.tube*np.cos(outer),self.tube*np.sin(outer)]),
            np.column_stack([(self.major_radius+self.tube*np.cos(inner))*np.cos(np.pi/64),self.tube*np.sin(inner)])])

    @staticmethod
    def _profile_distance(points, polygon):
        best = np.full(len(points),np.inf)
        closest = np.zeros_like(points)
        fallback = np.zeros_like(points)
        inside = np.zeros(len(points),dtype=bool)
        for a,c in zip(polygon,np.roll(polygon,-1,axis=0)):
            edge = c-a
            t = np.clip(((points-a)*edge).sum(1)/max(float(edge@edge),1e-20),0.,1.)
            q = a+t[:,None]*edge
            distance = ((points-q)**2).sum(1)
            selected = distance<best
            best[selected] = distance[selected]
            closest[selected] = q[selected]
            normal = np.array([edge[1],-edge[0]])/max(np.linalg.norm(edge),1e-12)
            fallback[selected] = normal
            divisor = edge[1] if abs(edge[1])>1e-12 else 1.
            inside ^= (((a[1]>points[:,1])!=(c[1]>points[:,1]))
                       & (points[:,0]<a[0]+edge[0]*(points[:,1]-a[1])/divisor))
        distance = np.sqrt(best)
        sign = np.where(inside,-1.,1.)
        normal = (points-closest)*sign[:,None]/np.maximum(distance,1e-12)[:,None]
        normal[distance<1e-10] = fallback[distance<1e-10]
        return distance*sign,normal

    @staticmethod
    def _rounded_disk(radial,axial,radius,half_height,bevel):
        q = np.column_stack([radial-(radius-bevel),np.abs(axial)-(half_height-bevel)])
        positive = np.maximum(q,0.)
        distance = np.linalg.norm(positive,axis=1)+np.minimum(q.max(1),0.)-bevel
        normal = np.zeros_like(q)
        outside = (q>0.).any(1)
        normal[outside] = positive[outside]/np.maximum(np.linalg.norm(positive[outside],axis=1),1e-12)[:,None]
        rows = np.flatnonzero(~outside)
        normal[rows,np.argmax(q[rows],axis=1)] = 1.
        normal[:,1] *= np.where(axial>=0.,1.,-1.)
        return distance,normal

    def signed_distances(self, points):
        local = (np.asarray(points) - self.origin) @ self.inverse.T
        radial = np.linalg.norm(local[:, [0, 2]], axis=1)
        distance,direction2 = self._profile_distance(np.column_stack([radial,local[:,1]]),self.rim_profile)
        distance -= .00001  # Measured GLB quantisation is below ten micrometres.
        for value,normal2 in [self._rounded_disk(radial,local[:,1],self.disk_radius,self.half_height,self.disk_bevel),
                              self._rounded_disk(radial,local[:,1]-self.hub_center,self.hub_radius,self.hub_half_height,self.hub_bevel)]:
            selected = value<distance
            distance[selected] = value[selected]
            direction2[selected] = normal2[selected]
        normal = np.zeros_like(local)
        normal[:, 0] = direction2[:, 0] * local[:, 0] / np.maximum(radial, 1e-12)
        normal[:, 2] = direction2[:, 0] * local[:, 2] / np.maximum(radial, 1e-12)
        normal[:, 1] = direction2[:, 1]
        normal = normal @ self.basis.T
        normal /= np.maximum(np.linalg.norm(normal, axis=1)[:, None], 1e-12)
        return distance, normal

    def constraints(self, points, clearance, sides=None):
        distance, normal = self.signed_distances(points)
        if sides is not None:
            local = (np.asarray(points) - self.origin) @ self.inverse.T
            radial = np.linalg.norm(local[:, [0, 2]], axis=1)
            sides = np.where(np.asarray(sides) > 0., 1., -1.)
            crossed = ((distance < clearance) & (radial < self.radius)
                       & (sides * local[:, 1] < 0.))
            distance[crossed] = sides[crossed] * local[crossed, 1] - self.half_height
            normal[crossed] = sides[crossed, None] * self.basis[:, 1]
        return distance, normal

    def corrections(self, points, clearance, sides=None):
        distance, normal = self.constraints(points, clearance, sides)
        return normal * np.maximum(clearance - distance, 0.)[:, None], distance

    def sides(self, points):
        local = (np.asarray(points) - self.origin) @ self.inverse.T
        return np.where(local[:, 1] > 0., 1., -1.)


class SkinSurfaceBinding:
    """Carry selected cloth points on the same actual skin triangles per pose.

    This binds the physical waist to rendered pelvis/spine deformation instead
    of guessing that a hip translation or bone rotation describes its surface.
    Tangential ease and outward distance are retained in a local triangle frame.
    """

    def __init__(self, rest_cloth, rest_skin, godot_indices, mask, clearance=.006,
                 anchor_indices=None, prefit_skin=True):
        from mathutils.geometry import barycentric_transform
        self.vertex_count = len(rest_cloth)
        self.bound = np.flatnonzero(mask)
        collider = SkinCollider(rest_skin, godot_indices)
        triangles = np.asarray(godot_indices if anchor_indices is None else anchor_indices).reshape(-1, 3)[:, ::-1]
        anchor_tree = (collider.tree if anchor_indices is None else BVHTree.FromPolygons(
            np.asarray(rest_skin).tolist(), triangles.tolist(), all_triangles=True))
        points = np.asarray(rest_cloth, dtype=float)[self.bound].copy()
        if prefit_skin:
            correction, _ = collider.corrections(points, clearance)
            points += correction
        triangle_vertices, barycentrics, offsets = [], [], []
        for point in points:
            hit, normal, face, _ = anchor_tree.find_nearest(Vector(point))
            ids = triangles[face]
            a, b, c = [Vector(rest_skin[i]) for i in ids]
            weights = np.asarray(barycentric_transform(hit, a, b, c,
                Vector((1,0,0)), Vector((0,1,0)), Vector((0,0,1))))
            weights = np.maximum(weights, 0.)
            weights /= weights.sum()
            first = (b - a).normalized()
            second = normal.cross(first).normalized()
            difference = Vector(point) - hit
            triangle_vertices.append(ids)
            barycentrics.append(weights)
            offsets.append([difference.dot(first), difference.dot(second),
                            max(clearance, difference.dot(normal))])
        self.triangle_vertices = np.asarray(triangle_vertices, dtype=np.int32).reshape(-1, 3)
        self.barycentrics = np.asarray(barycentrics).reshape(-1, 3)
        self.offsets = np.asarray(offsets).reshape(-1, 3)

    def waist_weights(self, skin_spine_weights, binding_depths):
        """Return cloth weights for a runtime Spine02 delta, in cloth order.

        Bone influence is interpolated at the actual torso triangle anchor.
        Material depth, including the folded return edge, controls its fade.
        Unbound points remain free of the upper-body gesture overlay.
        """
        depths = np.asarray(binding_depths)
        if depths.shape != (self.vertex_count,):
            raise ValueError('Binding depths must contain one value per cloth vertex')
        spine = np.asarray(skin_spine_weights)
        influence = np.einsum('bi,bi->b', self.barycentrics,
                              spine[self.triangle_vertices])
        result = np.zeros(self.vertex_count, dtype='<f4')
        result[self.bound] = (np.clip(influence, 0., 1.)
                              * waist_overlay_fade(depths[self.bound]))
        return result

    def apply(self, posed_skin, fallback):
        result = np.asarray(fallback, dtype=float).copy()
        triangle = np.asarray(posed_skin)[self.triangle_vertices]
        first = triangle[:, 1] - triangle[:, 0]
        first /= np.maximum(np.linalg.norm(first, axis=1)[:, None], 1e-12)
        normal = np.cross(triangle[:, 1]-triangle[:, 0], triangle[:, 2]-triangle[:, 0])
        normal /= np.maximum(np.linalg.norm(normal, axis=1)[:, None], 1e-12)
        second = np.cross(normal, first)
        anchor = np.einsum('mi,mij->mj', self.barycentrics, triangle)
        result[self.bound] = (anchor + first*self.offsets[:, 0, None]
                              + second*self.offsets[:, 1, None]
                              + normal*self.offsets[:, 2, None])
        return result


class SectionEnvelopeGuide:
    """Reference-specific folded wrap supported by actual per-femur sections.

    The immutable Standing angular chart keeps every material column on the
    same side of the body. Each leg supplies its own two-dimensional section;
    the unsupported front gap sags instead of filling a whole-body convex hull.
    """

    @staticmethod
    def smooth(a,b,value):
        t = np.clip((np.asarray(value)-a)/(b-a),0.,1.)
        return t*t*(3.-2.*t)

    @staticmethod
    def normalize(vectors):
        return vectors/np.maximum(np.linalg.norm(vectors,axis=-1,keepdims=True),1e-12)

    @staticmethod
    def convex_hull(points):
        values = sorted(set(map(tuple,np.asarray(points))))
        if len(values)<3:
            return np.asarray(values)
        def cross(o,a,c):
            return (a[0]-o[0])*(c[1]-o[1])-(a[1]-o[1])*(c[0]-o[0])
        lower,upper = [],[]
        for point in values:
            while len(lower)>=2 and cross(lower[-2],lower[-1],point)<=0.:
                lower.pop()
            lower.append(point)
        for point in values[::-1]:
            while len(upper)>=2 and cross(upper[-2],upper[-1],point)<=0.:
                upper.pop()
            upper.append(point)
        return np.asarray(lower[:-1]+upper[:-1])

    @classmethod
    def offset_hull(cls,points,clearance=.010):
        angles = np.linspace(0.,2*np.pi,97)[:-1]
        normals = np.column_stack([np.cos(angles),np.sin(angles)])
        heights = np.max(np.asarray(points)@normals.T,axis=0)+clearance
        matrices = np.stack([normals,np.roll(normals,-1,axis=0)],axis=1)
        corners = np.linalg.solve(matrices,np.stack([heights,np.roll(heights,-1)],axis=1)[...,None])[...,0]
        return cls.convex_hull(corners)

    @staticmethod
    def range_at(polygon,x):
        a = np.asarray(polygon)
        c = np.roll(a,-1,axis=0)
        span = c[:,0]-a[:,0]
        x = np.asarray(x).reshape(-1)
        good = ((np.abs(span)[None,:]>1e-10)
                & (x[:,None]>=np.minimum(a[:,0],c[:,0])[None,:]-1e-9)
                & (x[:,None]<=np.maximum(a[:,0],c[:,0])[None,:]+1e-9))
        y = (a[:,1][None,:]+(x[:,None]-a[:,0][None,:])
             *(c[:,1]-a[:,1])[None,:]/np.where(np.abs(span)>1e-10,span,1.)[None,:])
        return np.min(np.where(good,y,np.inf),axis=1),np.max(np.where(good,y,-np.inf),axis=1)

    @staticmethod
    def plane_points(vertices,triangles,origin,axis,distance):
        points = np.asarray(vertices)[triangles]
        signed = (points-origin)@axis-distance
        active = (signed.min(1)<=0.)&(signed.max(1)>=0.)
        points,signed = points[active],signed[active]
        result = []
        for a,c in [(0,1),(1,2),(2,0)]:
            good = ((signed[:,a]*signed[:,c]<=0.)
                    & (np.abs(signed[:,c]-signed[:,a])>1e-9))
            t = -signed[good,a]/(signed[good,c]-signed[good,a])
            result.append(points[good,a]+(points[good,c]-points[good,a])*t[:,None])
        return np.concatenate(result)

    @classmethod
    def section_ring(cls,polygons,angles,q,sag=.14):
        left,right = sorted(polygons,key=lambda p:p[:,0].mean())
        outline = cls.convex_hull(np.concatenate([left,right]))
        xmin,xmax = outline[:,0].min(),outline[:,0].max()
        inner_left,inner_right = left[np.argmax(left[:,0])],right[np.argmin(right[:,0])]
        gap = max(0.,inner_right[0]-inner_left[0])
        mid = (inner_right[0]+inner_left[0])*.5
        sag_weight = float(cls.smooth(.24,.66,q))
        valley = min(inner_left[1],inner_right[1])-sag*sag_weight
        sine = np.sin(angles)
        x = np.where(sine>=0.,xmax,-xmin)*sine
        _,left_upper = cls.range_at(left,x)
        _,right_upper = cls.range_at(right,x)
        hull_lower,hull_upper = cls.range_at(outline,x)
        upper = np.maximum(left_upper,right_upper)
        unsupported = ~np.isfinite(upper)
        in_gap = unsupported&(gap>1e-6)&(x>=inner_left[0])&(x<=inner_right[0])
        edge = np.where((x<mid)[:,None],inner_left,inner_right)
        f = np.clip(np.abs(x-mid)/np.maximum(np.abs(edge[:,0]-mid),1e-7),0.,1.)
        upper[in_gap] = (valley+(edge[:,1]-valley)*f**3)[in_gap]
        upper[unsupported&~in_gap] = hull_upper[unsupported&~in_gap]
        center_factor = np.exp(-((x-mid)/max(gap*.36,.055))**2)
        lower = np.minimum(hull_lower,valley-.020*sag_weight*center_factor)
        return np.column_stack([x,np.where(np.cos(angles)>=0.,upper,lower)])

    @staticmethod
    def regularize_upper_band(points,eligible,passes=5):
        """Smooth a scalar radial DELTA, retaining the original 3D lap chart."""
        result = np.asarray(points).copy()
        eligible = np.asarray(eligible,dtype=bool).reshape(49,97)
        coordinates = result[:4753][:,[0,2]].reshape(49,97,2)
        radius = np.linalg.norm(coordinates,axis=2)
        direction = coordinates/np.maximum(radius,1e-12)[:,:,None]
        original = radius.copy()
        for _ in range(passes):
            average = radius.copy()
            average[:,1:96] = (radius[:,:95]+radius[:,2:])*.5
            average[:,0] = (radius[:,1]+radius[:,63])*.5
            average[:,64] = average[:,0]
            average[1:48] = (average[:47]+average[2:])*.5
            radius = np.where(eligible,np.maximum(original,.55*radius+.45*average),radius)
        delta = (radius-original)*eligible
        result[:4753,0] += direction[:,:,0].ravel()*delta.ravel()
        result[:4753,2] += direction[:,:,1].ravel()*delta.ravel()
        return result

    @classmethod
    def femur_frames(cls,guide_bones):
        bones = np.asarray(guide_bones,dtype=float)
        hips = bones[[1,2],9:12]
        knees = bones[[3,4],9:12]
        vectors = knees-hips
        lengths = np.linalg.norm(vectors,axis=1)
        axes = vectors/np.maximum(lengths,1e-12)[:,None]
        return hips,axes,lengths,cls.normalize(axes.mean(0))

    @staticmethod
    def lift_to_leg_plane(xy,center,axis,right,top,leg_center,leg_axis):
        xy = np.asarray(xy)
        denominator = float(leg_axis@axis)
        if abs(denominator)<.1:
            raise ValueError('Opposed femurs do not define a stable shared garment chart')
        along = ((leg_axis@(leg_center-center))-(leg_axis@right)*xy[:,0]
                 -(leg_axis@top)*xy[:,1])/denominator
        return center+right*xy[:,0,None]+top*xy[:,1,None]+axis*along[:,None]

    @classmethod
    def bundle_leg_sections(cls,polygons,centers,axes,center,axis,right,top,angles,q):
        # One ordered outline supplies material continuity. Taking per-x maxima
        # of two disconnected skin contours creates half-metre jumps when one
        # leg is high and the other remains outside the cabin.
        all_points = np.concatenate(polygons)
        owners = np.concatenate([np.full(len(poly),i,dtype=int) for i,poly in enumerate(polygons)])
        lookup = {tuple(point):i for i,point in enumerate(all_points)}
        outline = cls.convex_hull(all_points)
        owner = np.asarray([owners[lookup[tuple(point)]] for point in outline])
        outline_world = np.zeros((len(outline),3))
        for leg in range(2):
            selected = owner==leg
            outline_world[selected] = cls.lift_to_leg_plane(outline[selected],center,axis,right,top,centers[leg],axes[leg])
        a,c = outline,np.roll(outline,-1,axis=0)
        span = c[:,0]-a[:,0]
        sine = np.sin(angles)
        x = np.where(sine>=0.,outline[:,0].max(),-outline[:,0].min())*sine
        valid = ((np.abs(span)[None,:]>1e-10)
                 & (x[:,None]>=np.minimum(a[:,0],c[:,0])[None,:]-1e-9)
                 & (x[:,None]<=np.maximum(a[:,0],c[:,0])[None,:]+1e-9))
        fraction = (x[:,None]-a[:,0][None,:])/np.where(np.abs(span)>1e-10,span,1.)[None,:]
        y = a[:,1][None,:]+fraction*(c[:,1]-a[:,1])[None,:]
        front = np.cos(angles)>=0.
        upper_edge = np.argmax(np.where(valid,y,-np.inf),axis=1)
        lower_edge = np.argmin(np.where(valid,y,np.inf),axis=1)
        edge = np.where(front,upper_edge,lower_edge)
        following = (edge+1)%len(outline)
        t = np.clip(fraction[np.arange(len(angles)),edge],0.,1.)
        first,second = outline_world[edge],outline_world[following]
        result = first*(1-t[:,None])+second*t[:,None]
        free = owner[edge]!=owner[following]
        bridge_length = np.linalg.norm(second-first,axis=1)
        amplitude = np.minimum(np.where(front,.14,.020),bridge_length*.25)
        # A flat attachment avoids cutting into either thigh immediately after
        # leaving its supported outline, while retaining the central free sag.
        sag = amplitude*float(cls.smooth(.24,.66,q))*np.sin(np.pi*t)**4
        result[free,1] -= sag[free]  # Person-local Y is actual world-up for these yaw-only roots.
        return result

    def __init__(self,reference_directory,skin_indices,binding_depths,waist_anchor_indices,
                 section_count=81,angle_count=512,clearance=.010,waist_clearance=.012):
        directory = Path(reference_directory)
        self.reference = json.loads((directory/'metadata.json').read_text())
        self.standing = np.fromfile(directory/'standing-cloth.f32',dtype='<f4').reshape(-1,3).astype(float)
        self.standing_skin = np.fromfile(directory/'standing-skin.f32',dtype='<f4').reshape(-1,3).astype(float)
        self.vertex_count = len(self.standing)
        self.rows,self.columns,self.regular = 49,97,49*97
        if self.vertex_count!=5390:
            raise ValueError('The supported wrap reference must contain its 49 x 97 grid and 49 x 13 closure strip')
        self.skin_indices = np.asarray(skin_indices).reshape(-1,3)
        self.waist_anchor_indices = np.asarray(waist_anchor_indices).reshape(-1,3)
        self.depths = np.asarray(binding_depths)
        self.labels = np.asarray(self.reference['skin_labels'])
        self.leg_triangles = [self.skin_indices[np.any(self.labels[self.skin_indices]=='thigh_'+side,axis=1)]
                              for side in ['l','r']]
        self.clearance = clearance
        self.q_samples = np.linspace(0.,1.12,section_count)
        self.angles = np.linspace(0.,2*np.pi,angle_count+1)[:-1]
        self.reference_columns = self.standing[:self.regular].reshape(49,97,3)[6:23].mean(0)
        theta = np.zeros(97)
        theta[:65] = np.maximum.accumulate(np.unwrap(np.arctan2(self.reference_columns[:65,0],self.reference_columns[:65,2])))
        theta[65:] = np.unwrap(np.arctan2(self.reference_columns[65:,0],self.reference_columns[65:,2]))+2*np.pi
        self.theta = theta-theta[0]
        source_rows = np.minimum(np.arange(49),48-np.arange(49))
        source = self.standing[:self.regular].reshape(49,97,3)[source_rows].reshape(-1,3)
        self.material_depths = float(self.reference['standing_bones']['pelvis'][10])-source[:,1]
        wrinkle = []
        for row in range(49):
            for col in range(97):
                previous = self.reference_columns[(col-2)%65] if col<=64 else self.reference_columns[max(65,col-2)]
                following = self.reference_columns[(col+2)%65] if col<=64 else self.reference_columns[min(96,col+2)]
                radius = np.linalg.norm(source[row*97+col,[0,2]])
                average = .5*(np.linalg.norm(previous[[0,2]])+np.linalg.norm(following[[0,2]]))
                detail = np.clip((radius-average)*.35,-.003,.003)
                layer = -.002*float(self.smooth(24.,27.,row)) if row>24 else 0.
                wrinkle.append(detail+layer+(.0015 if col>=65 else 0.))
        self.detail = np.asarray(wrinkle)
        self.waist_binding = SkinSurfaceBinding(self.standing,self.standing_skin,self.skin_indices,
            self.depths<.115,clearance=waist_clearance,anchor_indices=waist_anchor_indices,prefit_skin=False)
        self.waist_weight = 1.-self.smooth(.005,.115,self.depths)

    def bounded_upper_band(self,skin,points,guide_bones):
        """Follow actual horizontal skin-union intervals with bounded shared lift.

        Horizontal ray directions come from the existing posed material points.
        The femur chart's angular coordinates cannot be reused in horizontal XZ:
        its cross-section frame is tilted and its origin advances along the legs.
        """
        points = np.asarray(points).copy()
        body_tri = np.asarray(skin)[self.skin_indices[:,::-1]]
        body_normal = self.normalize(np.cross(body_tri[:,1]-body_tri[:,0],body_tri[:,2]-body_tri[:,0]))
        plane_cache,interval_cache,required_cache = {},{},{}
        def cross2(a,c):
            return a[...,0]*c[...,1]-a[...,1]*c[...,0]
        def horizontal_segments(y):
            key = round(float(y)/.004)*.004
            if key in plane_cache:
                return plane_cache[key]
            relative = body_tri[:,:,1]-key
            active = (relative.min(1)<=0.)&(relative.max(1)>=0.)
            triangle,value = body_tri[active],relative[active]
            normal = body_normal[active][:,[0,2]]
            intersections,valids = [],[]
            for a,c in [(0,1),(1,2),(2,0)]:
                span = value[:,c]-value[:,a]
                valid = (value[:,a]*value[:,c]<=0.)&(np.abs(span)>1e-9)
                fraction = -value[:,a]/np.where(np.abs(span)>1e-9,span,1.)
                intersections.append((triangle[:,a]+(triangle[:,c]-triangle[:,a])*fraction[:,None])[:,[0,2]])
                valids.append(valid)
            valid = np.stack(valids,axis=1)
            coordinates = np.stack(intersections,axis=1)
            keep = valid.sum(1)>=2
            valid,coordinates,normal = valid[keep],coordinates[keep],normal[keep]
            row = np.arange(len(coordinates))
            first = np.argmax(valid,axis=1)
            valid[row,first] = False
            second = np.argmax(valid,axis=1)
            answer = (coordinates[row,first],coordinates[row,second],self.normalize(normal))
            plane_cache[key] = answer
            return answer
        def intervals(y,direction,padding):
            key = (round(float(y)/.004)*.004,round(float(direction[0]),9),
                   round(float(direction[1]),9),round(float(padding),9))
            if key in interval_cache:
                return interval_cache[key]
            a,c,normal = horizontal_segments(y)
            edge = c-a
            denominator = cross2(direction,edge)
            good = np.abs(denominator)>1e-10
            radius,along = np.zeros(len(a)),np.zeros(len(a))
            radius[good] = cross2(a[good],edge[good])/denominator[good]
            along[good] = cross2(a[good],direction)/denominator[good]
            good &= (radius>=0.)&(along>=-1e-7)&(along<=1.+1e-7)
            radius,normal = radius[good],normal[good]@direction
            order = np.argsort(radius)
            unique = []
            for rr,nn in zip(radius[order],normal[order]):
                if abs(nn)<1e-6 or (unique and abs(rr-unique[-1][0])<.00001):
                    continue
                unique.append((rr,nn))
            winding = sum(1 if nn>0. else -1 for _,nn in unique)
            begin,begin_normal,result = 0.,1.,[]
            for rr,nn in unique:
                previous = winding
                winding -= 1 if nn>0. else -1
                if previous<=0 and winding>0:
                    begin,begin_normal = rr,abs(nn)
                if previous>0 and winding<=0:
                    result.append((max(0.,begin-padding/max(.7,begin_normal)),rr+padding/max(.7,abs(nn))))
            interval_cache[key] = result
            return result
        def required_radius(y,direction,radius):
            key = (round(float(y)/.004)*.004,round(float(direction[0]),9),round(float(direction[1]),9))
            merged = required_cache.get(key)
            if merged is None:
                regions = []
                for dy in [-.012,0.,.012]:
                    regions.extend(intervals(y+dy,direction,np.sqrt(max(0.,.018**2-dy**2))))
                regions.sort()
                merged = []
                for lo,hi in regions:
                    if merged and lo<=merged[-1][1]:
                        merged[-1] = (merged[-1][0],max(merged[-1][1],hi))
                    else:
                        merged.append((lo,hi))
                required_cache[key] = merged
            for lo,hi in merged:
                if lo<=radius<=hi:
                    return hi+.0005
            return radius
        anatomical_points = self.plane_points(self.standing_skin,self.waist_anchor_indices,np.zeros(3),
            np.array([0.,1.,0.]),float(self.reference['standing_bones']['pelvis'][10])+.075)
        anatomical = self.offset_hull(anatomical_points[:,[0,2]],.012)
        def waist_radius(direction):
            a,c = anatomical,np.roll(anatomical,-1,axis=0)
            edge = c-a
            denominator = cross2(direction,edge)
            good = np.abs(denominator)>1e-9
            radius,along = np.full(len(a),np.inf),np.zeros(len(a))
            radius[good] = cross2(a[good],edge[good])/denominator[good]
            along[good] = cross2(a[good],direction)/denominator[good]
            good &= (radius>0.)&(along>=0.)&(along<=1.)
            return max(.11,float(radius[good].min())) if good.any() else .15
        primary = points.copy()
        heights = np.zeros((49,97))
        directions = np.zeros((49,97,2))
        eligible = self.depths[:4753].reshape(49,97)<.095
        waist_ycap = float(guide_bones[0,10]+.160)
        for row,col in np.argwhere(eligible):
            index = row*97+col
            point = primary[index]
            radius = np.linalg.norm(point[[0,2]])
            direction = point[[0,2]]/max(radius,1e-9)
            directions[row,col] = direction
            limit = min(.08,max(0.,waist_ycap-point[1]))
            for lift in np.arange(0.,limit+.002,.002):
                required = required_radius(point[1]+lift,direction,radius)
                if (required<=radius+.00001 or required<=waist_radius(direction)+.035
                        or direction[1]<-.2 or lift>=limit-.001):
                    heights[row,col] = lift
                    break
        for _ in range(4):
            average = heights.copy()
            average[:,1:64] = (heights[:,:63]+heights[:,2:65])*.5
            average[:,0] = (heights[:,1]+heights[:,63])*.5
            average[:,64] = average[:,0]
            average[:,66:96] = (heights[:,65:95]+heights[:,67:97])*.5
            average[1:48] = (average[:47]+average[2:])*.5
            cap = np.minimum(.08,np.maximum(0.,waist_ycap-primary[:4753,1].reshape(49,97)))
            heights = np.where(eligible,np.minimum(np.maximum(heights,average),cap),0.)
        for row,col in np.argwhere(eligible):
            index = row*97+col
            point,direction = primary[index],directions[row,col]
            radius,lift = np.linalg.norm(point[[0,2]]),heights[row,col]
            limit = min(.08,max(0.,waist_ycap-point[1]))
            for _ in range(32):
                required = required_radius(point[1]+lift,direction,radius)
                if (required<=radius+.00001 or required<=waist_radius(direction)+.035
                        or direction[1]<-.2 or lift>=limit-.001):
                    break
                lift = min(lift+.002,limit)
            points[index] = [direction[0]*required,point[1]+lift,direction[1]*required]
        points = self.regularize_upper_band(points,eligible)
        return points,{'max_lift_m':float(heights.max()),'lifted_vertices':int((heights>0.).sum()),
                       'waist_ycap_local':waist_ycap,'horizontal_planes':len(plane_cache)}

    def build(self,skin,guide_bones,upper_band=False):
        started = time.monotonic()
        skin,guide_bones = np.asarray(skin),np.asarray(guide_bones)
        hips,leg_axes,leg_lengths,axis = self.femur_frames(guide_bones)
        length = float(leg_lengths.mean())
        right = self.normalize(np.array([1.,0.,0.])-axis*axis[0])
        top = self.normalize(np.cross(axis,right))
        sections,last = [],[None,None]
        fallbacks = 0
        for q in self.q_samples:
            distance = q*length
            centers = hips+leg_axes*distance
            center = centers.mean(0)
            polygons = []
            for leg in range(2):
                points = self.plane_points(skin,self.leg_triangles[leg],hips[leg],leg_axes[leg],distance)
                projected_center = np.array([(centers[leg]-center)@right,(centers[leg]-center)@top])
                if len(points)>=6:
                    polygon = self.offset_hull(np.column_stack([(points-center)@right,(points-center)@top]),self.clearance)
                    last[leg] = polygon-projected_center
                elif last[leg] is not None:
                    polygon = last[leg]+projected_center
                    fallbacks += 1
                else:
                    angles = np.linspace(0.,2*np.pi,97)[:-1]
                    polygon = projected_center+.085*np.column_stack([np.cos(angles),np.sin(angles)])
                    fallbacks += 1
                polygons.append(polygon)
            sections.append(self.bundle_leg_sections(polygons,centers,leg_axes,center,axis,right,top,self.angles,q))
        sections = np.asarray(sections)
        def envelope(q,theta):
            coordinate = ((np.clip(q,self.q_samples[0],self.q_samples[-1])-self.q_samples[0])
                          /(self.q_samples[-1]-self.q_samples[0])*(len(self.q_samples)-1))
            index = np.minimum(coordinate.astype(int),len(self.q_samples)-2)
            weight = coordinate-index
            angle = np.mod(theta,2*np.pi)/(2*np.pi)*len(self.angles)
            left = angle.astype(int)%len(self.angles)
            right_index = (left+1)%len(self.angles)
            fraction = angle-np.floor(angle)
            a = sections[index,left]*(1-fraction[:,None])+sections[index,right_index]*fraction[:,None]
            c = sections[index+1,left]*(1-fraction[:,None])+sections[index+1,right_index]*fraction[:,None]
            point = a*(1-weight[:,None])+c*weight[:,None]
            return point
        q = self.material_depths/max(length,1e-12)
        theta = np.tile(self.theta,49)
        primary = envelope(q,theta)
        tangent = envelope(q,theta+.0005)-envelope(q,theta-.0005)
        along = envelope(q+.0005,theta)-envelope(q-.0005,theta)
        normals = self.normalize(np.cross(along,tangent))
        test = right*np.sin(theta)[:,None]+top*np.cos(theta)[:,None]
        flip = (np.einsum('ij,ij->i',normals,test)<0.)&(np.abs(np.sin(theta))>.9)
        normals[flip] *= -1.
        points = np.empty_like(self.standing)
        points[:self.regular] = primary+normals*self.detail[:,None]
        points[self.regular:] = 0.
        waist = self.waist_binding.apply(skin,self.standing)
        points = points*(1-self.waist_weight[:,None])+waist*self.waist_weight[:,None]
        band_info = {}
        if upper_band:
            points,band_info = self.bounded_upper_band(skin,points,guide_bones)
        result_normals = np.zeros_like(points)
        result_normals[:self.regular] = normals
        for row in range(49):
            a,c = row*97+64,row*97
            for col in range(13):
                index = self.regular+row*13+col
                weight = col/12.
                points[index] = points[a]*(1-weight)+points[c]*weight
                result_normals[index] = self.normalize(normals[a]*(1-weight)+normals[c]*weight)
        return points,result_normals,{'section_count':len(self.q_samples),'angles_per_section':len(self.angles),
            'fallback_sections':fallbacks,'mean_thigh_length_m':length,'upper_band':band_info,
            'individual_thigh_lengths_m':leg_lengths.tolist(),
            'mean_endpoint_distance_m':float(np.linalg.norm((hips+leg_axes*leg_lengths[:,None]).mean(0)-hips.mean(0))),
            'elapsed_seconds':time.monotonic()-started}


@dataclass
class SurfaceSamples:
    indices: np.ndarray
    barycentric: np.ndarray

    def points(self, vertices):
        return np.einsum("mi,mij->mj", self.barycentric, vertices[self.indices])


def mesh_edges(triangles):
    triangles = np.asarray(triangles, dtype=np.int32).reshape(-1, 3)
    return np.unique(np.sort(np.concatenate([triangles[:, [0, 1]],
        triangles[:, [1, 2]], triangles[:, [2, 0]]]), axis=1), axis=0)


def surface_samples(vertices, triangles, spacing=.012):
    """Cover vertices, unique edge interiors and every triangle's interior."""
    vertices = np.asarray(vertices)
    triangles = np.asarray(triangles, dtype=np.int32).reshape(-1, 3)
    ids = [[i, i, i] for i in range(len(vertices))]
    bary = [[1., 0., 0.] for _ in vertices]
    edges = mesh_edges(triangles)
    length = np.linalg.norm(vertices[edges[:, 1]] - vertices[edges[:, 0]], axis=1)
    for (a, b), size in zip(edges, length):
        divisions = max(1, int(np.ceil(size / spacing)))
        for j in range(1, divisions):
            t = j / divisions
            ids.append([a, b, b]); bary.append([1. - t, t, 0.])
    t = vertices[triangles]
    length = np.max(np.stack([np.linalg.norm(t[:, 1] - t[:, 0], axis=1),
        np.linalg.norm(t[:, 2] - t[:, 1], axis=1),
        np.linalg.norm(t[:, 0] - t[:, 2], axis=1)]), axis=0)
    for triangle, size in zip(triangles, length):
        divisions = max(3, int(np.ceil(size / spacing)))
        for a in range(1, divisions - 1):
            for b in range(1, divisions - a):
                c = divisions - a - b
                ids.append(triangle.tolist())
                bary.append([a / divisions, b / divisions, c / divisions])
    return SurfaceSamples(np.asarray(ids, dtype=np.int32), np.asarray(bary))


class CorrectionTopology:
    def __init__(self, seed, triangles, uv, binding_depths=None):
        self.edges = mesh_edges(triangles)
        self.vertex_count = len(seed)
        self.degree = np.bincount(self.edges.ravel(), minlength=len(seed))
        self.rest_length = np.linalg.norm(seed[self.edges[:, 1]] - seed[self.edges[:, 0]], axis=1)
        # This asset folds down to the hem at v=.5, then returns to the waist.
        # Physical source height preserves the lower front pouch on that return
        # layer; UV distance to either boundary is only a soft fallback.
        if binding_depths is None:
            y = np.asarray(uv)[:, 1]
            depth = np.minimum(y, 1. - y)
            blend = np.clip((depth - .015) / .06, 0., 1.)
        else:
            blend = 1. - waist_pin_weights(binding_depths)
        self.mobility = .18 + .82 * blend
        # Exported wrap strips duplicate both endpoint columns to retain their
        # UVs. They are one physical vertex even though the GPU mesh is split.
        all_edges = np.sort(np.concatenate([triangles[:, [0, 1]],
            triangles[:, [1, 2]], triangles[:, [2, 0]]]), axis=1)
        unique, count = np.unique(all_edges, axis=0, return_counts=True)
        boundary = np.unique(unique[count == 1])
        buckets = {}
        for vertex in boundary:
            key = tuple(np.rint(seed[vertex] * 1e6).astype(np.int64))
            buckets.setdefault(key, []).append(vertex)
        self.weld_groups = [np.asarray(group, dtype=np.int32) for group in buckets.values() if len(group) > 1]
        self.canonical = np.arange(len(seed), dtype=np.int32)
        for group in self.weld_groups:
            self.canonical[group] = group[0]

    def weld(self, vertices):
        for group in self.weld_groups:
            vertices[group] = vertices[group].mean(axis=0)
        return vertices

    def weld_gap(self, vertices):
        return max((float(np.linalg.norm(vertices[group] - vertices[group[0]], axis=1).max())
                    for group in self.weld_groups), default=0.)

    def smooth(self, correction, amount):
        if amount <= 0:
            return correction
        summed = np.zeros_like(correction)
        np.add.at(summed, self.edges[:, 0], correction[self.edges[:, 1]])
        np.add.at(summed, self.edges[:, 1], correction[self.edges[:, 0]])
        mean = summed / np.maximum(self.degree, 1)[:, None]
        return correction + (amount * self.mobility)[:, None] * (mean - correction)

    def relax_stretch(self, vertices, parameters):
        edges = self.edges
        difference = vertices[edges[:, 1]] - vertices[edges[:, 0]]
        length = np.linalg.norm(difference, axis=1)
        excess = np.maximum(length - self.rest_length * parameters.stretch_limit, 0.)
        correction = difference * (excess / np.maximum(length, 1e-12))[:, None]
        correction *= parameters.stretch_relaxation
        weights = self.mobility[edges]
        weights /= np.maximum(weights.sum(axis=1)[:, None], 1e-12)
        result = np.zeros_like(vertices)
        np.add.at(result, edges[:, 0], correction * weights[:, 0, None])
        np.add.at(result, edges[:, 1], -correction * weights[:, 1, None])
        return vertices + result / np.maximum(self.degree, 1)[:, None]

    def distribute(self, samples, delta, active):
        ids = samples.indices[active]
        b = samples.barycentric[active]
        mass = self.mobility[ids]
        weight = b * mass / np.maximum((b * b * mass).sum(axis=1)[:, None], 1e-12)
        result = np.zeros((self.vertex_count, 3), dtype=np.float64)
        count = np.zeros(self.vertex_count, dtype=np.float64)
        for corner in range(3):
            np.add.at(result, ids[:, corner], delta[active] * weight[:, corner, None])
            np.add.at(count, ids[:, corner], (b[:, corner] > 1e-10).astype(float))
        return result / np.maximum(count, 1.)[:, None]

    def distribute_ordered(self, samples, delta, active):
        # Independent contacts cannot cancel one another at a shared vertex.
        # Requery after moving a maximal set, then solve the next worst set.
        candidates = np.flatnonzero(active)
        candidates = candidates[np.argsort(-np.linalg.norm(delta[candidates], axis=1))]
        used = np.zeros(self.vertex_count, dtype=bool)
        selected = np.zeros(len(active), dtype=bool)
        for sample in candidates:
            ids = samples.indices[sample][samples.barycentric[sample] > 1e-10]
            physical = self.canonical[ids]
            if used[physical].any():
                continue
            used[physical] = True
            selected[sample] = True
        result = self.distribute(samples, delta, selected)
        for group in self.weld_groups:
            result[group] = result[group].sum(axis=0)
        return result


def two_plane_correction(normal_a, offset_a, normal_b, offset_b):
    """Minimum movement satisfying two local exterior halfspaces together."""
    delta = normal_a * np.maximum(offset_a, 0.)[:, None]
    violates = np.einsum('ij,ij->i', delta, normal_b) < offset_b - 1e-10
    wheel_only = normal_b * np.maximum(offset_b, 0.)[:, None]
    single = violates & (np.einsum('ij,ij->i', wheel_only, normal_a) >= offset_a - 1e-10)
    delta[single] = wheel_only[single]
    both = violates & ~single
    dot = np.einsum('ij,ij->i', normal_a[both], normal_b[both])
    determinant = np.maximum(1. - dot * dot, 1e-7)
    a = (offset_a[both] - dot * offset_b[both]) / determinant
    b = (offset_b[both] - dot * offset_a[both]) / determinant
    delta[both] = a[:, None] * normal_a[both] + b[:, None] * normal_b[both]
    return delta


def point_corrections(points, skin, steering, parameters, directions=None, wheel_sides=None,
                      strict_directions=False):
    skin_distance, skin_normal = skin.signed_distances(points)
    delta = skin.correction_from_distances(points, parameters.clearance,
                                           skin_distance, skin_normal, directions,strict_directions)
    if steering is None:
        return delta, skin_distance
    distance, normal = steering.constraints(points, parameters.wheel_clearance, wheel_sides)
    body_offset = parameters.clearance - skin_distance
    directed_length = np.linalg.norm(delta, axis=1)
    directed = directed_length > np.maximum(body_offset, 0.) + .0001
    skin_normal[directed] = delta[directed] / directed_length[directed, None]
    body_offset[directed] = directed_length[directed]
    return two_plane_correction(skin_normal, body_offset, normal,
                                parameters.wheel_clearance - distance), skin_distance


def support_standoff(vertex_distance, seed_distance):
    supported = vertex_distance[seed_distance < .0035]
    quantiles = ["min", "median", "p95", "max"]
    return {name: float(value) for name, value in zip(quantiles,
        np.percentile(supported, [0, 50, 95, 100]))} if len(supported) else None


def frame_diagnostics(vertices, seed, triangles, skin, steering, parameters, uv=None):
    samples = surface_samples(vertices, triangles, parameters.validation_spacing)
    points = samples.points(vertices)
    distance, _ = skin.signed_distances(points)
    vertex_distance, _ = skin.signed_distances(vertices)
    unresolved_skin = distance < parameters.minimum_clearance - 1e-7
    unresolved_wheel = np.zeros(len(points), dtype=bool)
    wheel_min = None
    if steering is not None:
        wheel_distance, _ = steering.signed_distances(points)
        unresolved_wheel = wheel_distance < parameters.wheel_clearance - .0005
        wheel_min = float(wheel_distance.min())
    displacement = np.linalg.norm(vertices - seed, axis=1)
    edges = mesh_edges(triangles)
    rest = np.linalg.norm(seed[edges[:, 1]] - seed[edges[:, 0]], axis=1)
    length = np.linalg.norm(vertices[edges[:, 1]] - vertices[edges[:, 0]], axis=1)
    ratio = length[rest > .001] / rest[rest > .001]
    seed_distance, _ = skin.signed_distances(seed)
    clear_seed = seed_distance >= parameters.minimum_clearance
    if steering is not None:
        seed_wheel_distance, _ = steering.signed_distances(seed)
        clear_seed &= seed_wheel_distance >= parameters.wheel_clearance
    regions = []
    if uv is not None:
        uv = np.asarray(uv)
        for low, high in [(0., .25), (.25, .5), (.5, .75), (.75, 1.001)]:
            for left, right, label in [(0., 2./3., "main"), (2./3., 1.001, "overlap")]:
                region = (uv[:, 0] >= left) & (uv[:, 0] < right) & (uv[:, 1] >= low) & (uv[:, 1] < high)
                selected = region & (displacement > .1)
                if selected.any():
                    regions.append({"panel": label, "v_range": [low, min(high, 1.)],
                                    "vertices": int(selected.sum()),
                                    "max_m": float(displacement[selected].max())})
    seam = CorrectionTopology(seed, triangles, uv) if uv is not None else None
    return {"skin_surface_min_m": float(distance.min()),
            "seam_max_gap_m": seam.weld_gap(vertices) if seam is not None else 0.,
            "weld_groups": len(seam.weld_groups) if seam is not None else 0,
            "skin_vertex_min_m": float(vertex_distance.min()),
            "wheel_surface_min_m": wheel_min,
            "skin_unresolved_samples": int(unresolved_skin.sum()),
            "wheel_unresolved_samples": int(unresolved_wheel.sum()),
            "unresolved_samples": int((unresolved_skin | unresolved_wheel).sum()),
            "surface_samples": len(points),
            "max_correction_m": float(displacement.max()),
            "seed_skin_min_m": float(seed_distance.min()),
            "supported_seed_standoff_m": support_standoff(vertex_distance, seed_distance),
            "surface_skin_distance_quantiles_m": np.percentile(distance, [0, 1, 50, 95, 100]).tolist(),
            "clear_seed_max_correction_m": float(displacement[clear_seed].max()) if clear_seed.any() else 0.,
            "correction_over_100mm_regions": regions,
            "final_bounds_world": [vertices.min(axis=0).tolist(), vertices.max(axis=0).tolist()],
            "body_bounds_world": skin.bounds,
            "p95_correction_m": float(np.percentile(displacement, 95)),
            "mean_correction_m": float(displacement.mean()),
            "correction_limit_vertices": int((displacement >= parameters.max_correction - 1e-5).sum()),
            "max_edge_stretch": float(ratio.max()) if len(ratio) else 1.,
            "p99_edge_stretch": float(np.percentile(ratio, 99)) if len(ratio) else 1.,
            "skin_oriented_volume_m3": skin.volume}


def solve_frame(seed, triangles, uv, skin, steering=None, parameters=None,
                initial_correction=None, diagnose=True, previous_world=None, ordered_contacts=False,
                binding_depths=None, support_directions=None):
    parameters = parameters or Parameters()
    seed = np.asarray(seed, dtype=np.float64)
    triangles = np.asarray(triangles, dtype=np.int32).reshape(-1, 3)
    topology = CorrectionTopology(seed, triangles, uv, binding_depths)
    correction = np.zeros_like(seed) if initial_correction is None else np.array(initial_correction)
    prior_length = np.linalg.norm(correction, axis=1)
    prior_direction = correction / np.maximum(prior_length, 1e-12)[:, None]
    prior_direction[prior_length < .015] = 0.
    if support_directions is not None:
        prior_direction = np.asarray(support_directions,dtype=float).copy()
        if prior_direction.shape != seed.shape:
            raise ValueError('Support directions must contain one vector per cloth vertex')
        length = np.linalg.norm(prior_direction,axis=1)
        prior_direction /= np.maximum(length,1e-12)[:,None]
    vertices = topology.weld(seed + limit_vectors(correction, parameters.max_correction))
    wheel_sides = steering.sides(vertices if previous_world is None else previous_world) if steering is not None else None
    for _ in range(parameters.iterations):
        delta, _ = point_corrections(vertices, skin, steering, parameters, prior_direction, wheel_sides,
                                    support_directions is not None)
        vertices += limit_vectors(delta, parameters.max_step)
        vertices = topology.weld(vertices)
        correction = topology.smooth(vertices - seed, parameters.smoothing)
        vertices = seed + limit_vectors(correction, parameters.max_correction)
        vertices = topology.weld(topology.relax_stretch(vertices, parameters))
        if np.linalg.norm(delta, axis=1).max() < parameters.tolerance:
            break
    samples = surface_samples(vertices, triangles, parameters.sample_spacing)
    sample_directions = samples.points(prior_direction)
    direction_length = np.linalg.norm(sample_directions, axis=1)
    sample_directions /= np.maximum(direction_length, 1e-12)[:, None]
    sample_directions[direction_length < .4] = 0.
    sample_wheel_sides = steering.sides(samples.points(
        vertices if previous_world is None else previous_world)) if steering is not None else None
    queried_points = np.full((len(samples.indices), 3), np.inf)
    delta = np.zeros_like(queried_points)
    for iteration in range(parameters.surface_iterations):
        points = samples.points(vertices)
        # The body is static within this pose. Requery only samples whose
        # positions have changed by a micrometre since their last exact query.
        dirty = np.max(np.abs(points - queried_points), axis=1) > .000001
        if dirty.any():
            delta[dirty], _ = point_corrections(points[dirty], skin, steering, parameters,
                sample_directions[dirty], sample_wheel_sides[dirty] if sample_wheel_sides is not None else None,
                support_directions is not None)
            queried_points[dirty] = points[dirty]
        active = np.linalg.norm(delta, axis=1) > parameters.tolerance
        if not active.any():
            break
        update = (topology.distribute_ordered(samples, delta, active) if ordered_contacts
                  else topology.distribute(samples, delta, active))
        vertices += limit_vectors(update, parameters.max_step)
        vertices = topology.weld(vertices)
        # Fade regularisation to zero: the final operation is exact collision.
        amount = parameters.surface_smoothing * max(0., 1. - iteration / max(1, parameters.surface_iterations * .65))
        correction = topology.smooth(vertices - seed, amount)
        vertices = topology.weld(seed + limit_vectors(correction, parameters.max_correction))
    diagnostic = frame_diagnostics(vertices, seed, triangles, skin, steering, parameters, uv) if diagnose else {}
    return vertices, diagnostic


def guided_boundary(source,guide,profile,phase):
    """Introduce the actual-pose cage before the first peg lift, without a cut."""
    if profile.startswith('enter_'):
        progress = phase
    elif profile.startswith('exit_'):
        progress = 1.-phase
    else:
        return np.asarray(guide).copy()
    blend = float(SectionEnvelopeGuide.smooth(0.,.08,progress))
    if blend<=0.:
        return np.asarray(source).copy()
    if blend>=1.:
        return np.asarray(guide).copy()
    return np.asarray(source)*(1-blend)+np.asarray(guide)*blend


def bounded_surface_guard(seed,triangles,uv,skin,body_face_mask=None,binding_depths=None,
                          max_displacement=.035,iterations=8,clearance=.0055,spacing=.012):
    """Repair shallow required contacts, retaining deep tucked folds for audit.

    Both face interiors and edges contribute a smooth material displacement.
    This deliberately does not turn hidden layer contacts into a universal body
    projection. The outer correction is shared with the returned material layer.
    """
    seed = np.asarray(seed,dtype=float)
    vertices = seed.copy()
    topology = CorrectionTopology(seed,triangles,uv,binding_depths)
    samples = surface_samples(seed,triangles,spacing)
    sample_allowed = np.ones(len(samples.indices),dtype=bool)
    if len(seed)==5390:
        vertex_allowed = np.r_[np.repeat(np.arange(49)<=24,97),np.repeat(np.arange(49)<=24,13)]
        sample_allowed = vertex_allowed[samples.indices].all(1)
    queried = np.full((len(samples.indices),3),np.inf)
    distance = np.ones(len(samples.indices))
    normal = np.zeros_like(queried)
    semantic = np.ones(len(samples.indices),dtype=bool)
    contacts = 0
    for iteration in range(iterations):
        points = samples.points(vertices)
        dirty = (np.max(np.abs(points-queried),axis=1)>1e-6)&sample_allowed
        if dirty.any():
            distance[dirty],normal[dirty] = skin.signed_distances(points[dirty])
            queried[dirty] = points[dirty]
        # Fade this guard smoothly before deep, often hidden tucked material.
        weight = 1.-SectionEnvelopeGuide.smooth(.018,.045,np.maximum(-distance,0.))
        candidate = sample_allowed&(distance<clearance)&(weight>1e-5)
        if body_face_mask is not None:
            for index in np.flatnonzero(candidate&dirty):
                location = points[index]-normal[index]*distance[index]
                _,_,face,_ = skin.tree.find_nearest(Vector(location))
                semantic[index] = bool(body_face_mask[face])
            candidate &= semantic
        delta = normal*np.maximum(clearance-distance,0.)[:,None]*weight[:,None]
        active = candidate&(np.linalg.norm(delta,axis=1)>1e-5)
        if not active.any():
            break
        contacts = max(contacts,int(active.sum()))
        update = topology.smooth(topology.distribute(samples,delta,active),.6)
        if len(seed)==5390 and binding_depths is not None:
            depths = np.asarray(binding_depths)[:4753].reshape(49,97)
            outer = update[:25*97].reshape(25,97,3)
            for col in range(97):
                order = np.argsort(depths[:25,col])
                for component in range(3):
                    update[25*97+col:4753:97,component] = np.interp(
                        depths[25:,col],depths[:25,col][order],outer[:,col,component][order])
        vertices += limit_vectors(update,.006)
        vertices = topology.weld(seed+limit_vectors(vertices-seed,max_displacement))
    return vertices,{'max_correction_m':float(np.linalg.norm(vertices-seed,axis=1).max()),
        'active_surface_samples':contacts,'iterations':iteration+1,'body_contacts':'deep tucked contacts remain diagnostic'}


def anticipate_material_down_field(required,rate_m_per_frame=.003):
    """Start a local under-wheel material route before its first contact."""
    result = np.maximum(np.asarray(required,dtype=float),0.).copy()
    if rate_m_per_frame<=0.:
        raise ValueError('Anticipation rate must be positive')
    for frame in range(len(result)-2,-1,-1):
        result[frame] = np.maximum(result[frame],result[frame+1]-rate_m_per_frame)
    for frame in range(1,len(result)):
        result[frame] = np.maximum(result[frame],result[frame-1]-rate_m_per_frame)
    return result


def under_wheel_surface_guard(seed,triangles,uv,skin,steering,binding_depths=None,
                              clearance=.0058,body_clearance=.0055,spacing=.004,
                              iterations=32,max_displacement=.065,body_face_mask=None,
                              reference_seed=None,diagnose_body=True):
    """Keep faces and edges on the measured world-down steering route.

    A nearest rim normal can send adjacent material through opposite sides of
    the wheel. Instead bracket the first clear point along gravity, then solve
    that downward constraint together with the actual skin halfspace. The two
    plies retain one shared downward field in their original material chart.
    """
    seed = np.asarray(seed,dtype=float)
    vertices = seed.copy()
    topology = CorrectionTopology(seed,triangles,uv,binding_depths)
    samples = surface_samples(seed,triangles,spacing)
    down = np.array([0.,-1.,0.])
    original = samples.points(seed if reference_seed is None else np.asarray(reference_seed))
    original_body = np.full(len(original),np.inf)
    body_distance = np.zeros(len(original))
    body_normal = np.zeros_like(original)
    body_semantic = np.ones(len(original),dtype=bool)
    ignore_body = body_face_mask is not None and not np.asarray(body_face_mask).any()
    if ignore_body:
        body_semantic[:] = False
    queried = np.full_like(original,np.inf)
    contacts = 0
    for iteration in range(iterations):
        points = samples.points(vertices)
        distance,wheel_normal = steering.signed_distances(points)
        wheel_active = distance<clearance-.00001
        moved = np.linalg.norm(points-original,axis=1)>1e-6
        needed = np.zeros(len(points),dtype=bool) if ignore_body else wheel_active|moved
        missing = needed&np.isinf(original_body)
        if missing.any():
            original_body[missing],_ = skin.signed_distances(original[missing])
        dirty = needed&(np.max(np.abs(points-queried),axis=1)>1e-6)
        if dirty.any():
            body_distance[dirty],body_normal[dirty] = skin.signed_distances(points[dirty])
            queried[dirty] = points[dirty]
            if body_face_mask is not None:
                for index in np.flatnonzero(dirty):
                    location = points[index]-body_normal[index]*body_distance[index]
                    _,_,face,_ = skin.tree.find_nearest(Vector(location))
                    body_semantic[index] = bool(body_face_mask[face])
        body_target = np.minimum(body_clearance,original_body)
        body_active = moved&(original_body>=0.)&body_semantic&(body_distance<body_target-.00003)
        active = wheel_active|body_active
        if not active.any():
            break
        contacts = max(contacts,int(active.sum()))
        selected = points[wheel_active]
        low = np.zeros(len(selected))
        high = np.maximum(.001,(clearance-distance[wheel_active])*1.6)
        def clear(amount):
            value = selected+down*amount[:,None]
            d,_ = steering.signed_distances(value)
            local = (value-steering.origin)@steering.inverse.T
            return (d>=clearance)&(local[:,1]<=0.)
        for _ in range(9):
            missing = ~clear(high)
            if not missing.any():
                break
            high[missing] *= 2.
        if not clear(high).all():
            raise ValueError('No bounded downward steering route for cloth contact')
        for _ in range(13):
            middle = (low+high)*.5
            safe = clear(middle)
            high = np.where(safe,middle,high)
            low = np.where(safe,low,middle)
        wheel_offset = clearance-distance
        wheel_offset[wheel_active] = high
        wheel_normal[wheel_active] = down
        body_offset = np.where(body_semantic,body_target-body_distance,-1.)
        correction = two_plane_correction(body_normal[active],body_offset[active],
            wheel_normal[active],wheel_offset[active])
        delta = np.zeros_like(points)
        delta[active] = correction
        update = topology.smooth(topology.distribute(samples,delta,active),.35)
        if len(seed)==5390:
            regular = update[:4753].reshape(49,97,3)
            for row in range(24):
                paired = 48-row
                first = np.linalg.norm(regular[row],axis=1)>=np.linalg.norm(regular[paired],axis=1)
                shared = np.where(first[:,None],regular[row],regular[paired])
                regular[row] = regular[paired] = shared
            closure = update[4753:].reshape(49,13,3)
            for row in range(24):
                paired = 48-row
                first = np.linalg.norm(closure[row],axis=1)>=np.linalg.norm(closure[paired],axis=1)
                shared = np.where(first[:,None],closure[row],closure[paired])
                closure[row] = closure[paired] = shared
        vertices += limit_vectors(update,.008)
        vertices = topology.weld(seed+limit_vectors(vertices-seed,max_displacement))
    distance,_ = steering.signed_distances(samples.points(vertices))
    moved = np.linalg.norm(samples.points(vertices)-samples.points(seed),axis=1)>1e-6
    body_min = (float(skin.signed_distances(samples.points(vertices)[moved])[0].min())
        if moved.any() and diagnose_body else None)
    protected = moved&(original_body>=.0035)&np.isfinite(original_body)&body_semantic
    protected_min = (float(skin.signed_distances(samples.points(vertices)[protected])[0].min())
        if protected.any() and diagnose_body else None)
    return vertices,{'max_correction_m':float(np.linalg.norm(vertices-seed,axis=1).max()),
        'active_surface_samples':contacts,'iterations':iteration+1,'clearance_m':clearance,
        'sample_spacing_m':spacing,'wheel_surface_min_m':float(distance.min()),
        'moved_body_surface_min_m':body_min,'protected_body_surface_min_m':protected_min,
        'route':'actual world down; shared returned ply'}


def root_basis(root):
    root = np.asarray(root)
    return root[:9].reshape(3, 3).T


def person_local(world, root):
    return (np.asarray(world) - np.asarray(root)[9:12]) @ np.linalg.inv(root_basis(root)).T


def build_blender_cloth_scene(rest_world, cloth_indices, skin_frames, skin_indices,
                              pin_world_targets, pin_weights, roots, steering=None,
                              quality=10, self_collision=False, fps=60,
                              static_cabin_path=None, seat_compression=.035):
    """Build the actual fabric solver in an isolated background Blender scene.

    Rest edges never inherit the thigh-blended seed. Only the narrow physical
    waist band follows its targets; free input vertices stay fixed in person
    space while the object follows the animated root. This distinction matters
    for the cloth solver's reference motion and inertia.
    """
    import bpy
    from mathutils import Matrix

    def z_up(points):
        return np.column_stack([points[:, 0], -points[:, 2], points[:, 1]]).astype(np.float32)

    def mesh_object(name, vertices, faces):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(vertices.tolist(), [], faces.tolist())
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj

    def linear_action(action):
        curves = list(getattr(action, "fcurves", []))
        for layer in getattr(action, "layers", []):
            for strip in layer.strips:
                for bag in getattr(strip, "channelbags", []):
                    curves.extend(bag.fcurves)
        for curve in curves:
            for key in curve.keyframe_points:
                key.interpolation = 'LINEAR'

    def morphs(obj, arrays):
        obj.shape_key_add(name="Basis")
        for frame in range(1, len(arrays)):
            key = obj.shape_key_add(name=f"pose_{frame:03d}")
            key.data.foreach_set("co", z_up(arrays[frame]).ravel())
            for time, value in [(frame, 0.), (frame+1, 1.), (frame+2, 0.)]:
                key.value = value
                key.keyframe_insert(data_path="value", frame=time)
        linear_action(obj.data.shape_keys.animation_data.action)

    def collider(obj):
        obj.modifiers.new("Exact collision surface", 'COLLISION')
        obj.collision.thickness_outer = .0015
        obj.collision.thickness_inner = .001
        obj.collision.cloth_friction = 8.
        obj.collision.damping = .3

    rest_world = np.asarray(rest_world)
    skin_frames = np.asarray(skin_frames)
    cloth_indices = np.asarray(cloth_indices)
    skin_indices = np.asarray(skin_indices)
    frames = len(skin_frames)
    pin_ids = np.flatnonzero(np.asarray(pin_weights) > .001)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    scene.frame_set(1)
    scene.frame_start, scene.frame_end = 1, frames
    scene.render.fps = fps
    scene.gravity = (0, 0, -9.81)
    body = mesh_object("Actual animated closed skin", z_up(skin_frames[0]), skin_indices[:, ::-1])
    morphs(body, skin_frames)
    collider(body)
    if steering is not None:
        basis = np.asarray(steering['basis']).T
        origin = np.asarray(steering['origin'])
        radius = steering['radius'] + steering['tube']
        count = 96
        vertices = []
        for height in [-steering['tube'], steering['tube']]:
            for i in range(count):
                angle = 2*np.pi*i/count
                vertices.append(origin + basis @ np.array([radius*np.cos(angle), height, radius*np.sin(angle)]))
        faces = [[i, count+i, count+(i+1)%count, (i+1)%count] for i in range(count)]
        # Triangulated caps keep a single mesh representation for all faces.
        triangles = []
        for a, b, c, d in faces:
            triangles.extend([[a, b, c], [a, c, d]])
        for i in range(1, count-1):
            triangles.extend([[0, i, i+1], [count, count+i+1, count+i]])
        wheel = mesh_object("Steering rim and spoke disk", z_up(np.asarray(vertices)), np.asarray(triangles))
        collider(wheel)
    local_rest = person_local(rest_world, roots[0])
    local_targets = np.repeat(local_rest[None], frames, axis=0)
    for frame in range(frames):
        local_targets[frame, pin_ids] = person_local(np.asarray(pin_world_targets)[frame, pin_ids], roots[frame])
    cloth = mesh_object("Supported folded cotton", z_up(local_rest), cloth_indices[:, ::-1])
    morphs(cloth, local_targets)
    cloth.rotation_mode = 'QUATERNION'
    conversion = np.array([[1,0,0,0], [0,0,-1,0], [0,1,0,0], [0,0,0,1]], dtype=float)
    for frame, root in enumerate(roots):
        matrix = np.eye(4)
        matrix[:3, :3], matrix[:3, 3] = root_basis(root), root[9:12]
        location, rotation, scale = Matrix(conversion @ matrix @ conversion.T).decompose()
        cloth.location, cloth.rotation_quaternion, cloth.scale = location, rotation, scale
        for path in ['location', 'rotation_quaternion', 'scale']:
            cloth.keyframe_insert(data_path=path, frame=frame+1)
    linear_action(cloth.animation_data.action)
    pins = cloth.vertex_groups.new(name="Physical waist edges")
    for vertex in pin_ids:
        pins.add([int(vertex)], float(pin_weights[vertex]), 'REPLACE')
    modifier = cloth.modifiers.new("Cotton rest fabric", 'CLOTH')
    settings = modifier.settings
    settings.quality, settings.mass = quality, .18
    settings.tension_stiffness, settings.compression_stiffness = 35., 35.
    settings.shear_stiffness, settings.bending_stiffness = 20., .25
    settings.tension_damping, settings.compression_damping = 10., 10.
    settings.shear_damping, settings.bending_damping, settings.air_damping = 10., .5, 3.
    settings.vertex_group_mass, settings.pin_stiffness = pins.name, 1.
    settings.use_dynamic_mesh = False
    collision = modifier.collision_settings
    collision.use_collision, collision.collision_quality = True, 6
    collision.distance_min = .004
    collision.use_self_collision = self_collision
    collision.self_distance_min, collision.self_friction = .0015, 5.
    modifier.point_cache.frame_start, modifier.point_cache.frame_end = 1, frames
    cabin = add_jeep_cabin_colliders(static_cabin_path, seat_compression) if static_cabin_path else {}
    return {"scene": scene, "cloth": cloth, "body": body, "frames": frames, "cabin": cabin}


def evaluate_blender_cloth(simulation, frame):
    import bpy
    simulation['scene'].frame_set(frame + 1)
    evaluated = simulation['cloth'].evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    coordinates = np.empty((len(mesh.vertices), 3), dtype=np.float32)
    mesh.vertices.foreach_get('co', coordinates.ravel())
    matrix = np.asarray(evaluated.matrix_world)
    evaluated.to_mesh_clear()
    world = coordinates @ matrix[:3, :3].T + matrix[:3, 3]
    return np.column_stack([world[:, 0], world[:, 2], -world[:, 1]])


def add_jeep_cabin_colliders(asset_path, seat_compression=.035):
    """Create selected static collision proxies from the unmodified GLB.

    The importer already rotates glTF Y-up into Blender Z-up. Bounds are taken
    from actual transformed mesh vertices, which differ from named node pivots.
    Cushion compression is applied only to the temporary collision proxy.
    """
    import bpy
    import contextlib
    import io
    from mathutils import Matrix
    previous = set(bpy.data.objects)
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        bpy.ops.import_scene.gltf(filepath=str(asset_path))
    imported = set(bpy.data.objects) - previous
    prefixes = ('tub_floor', 'transmission_tunnel', 'seat_cushion_', 'seat_back_',
                'entry_sill_', 'shaped_rear_quarter_')
    proxies = {}
    for obj in sorted(imported, key=lambda item: item.name):
        name = obj.name.split('.')[0]
        if obj.type != 'MESH' or not name.startswith(prefixes):
            continue
        obj.data.calc_loop_triangles()
        vertices = np.asarray([tuple(obj.matrix_world @ v.co) for v in obj.data.vertices])
        triangles = [tuple(triangle.vertices) for triangle in obj.data.loop_triangles]
        source_min, source_max = vertices.min(axis=0), vertices.max(axis=0)
        if name.startswith('seat_cushion_') and seat_compression > 0.:
            height = source_max[2] - source_min[2]
            compression = min(seat_compression, height * .75)
            vertices[:, 2] = source_min[2] + (vertices[:, 2] - source_min[2]) * (1. - compression / height)
        mesh = bpy.data.meshes.new('Collision ' + name)
        mesh.from_pydata(vertices.tolist(), [], triangles)
        mesh.update()
        proxy = bpy.data.objects.new('Collision ' + name, mesh)
        bpy.context.collection.objects.link(proxy)
        proxy.matrix_world = Matrix.Identity(4)
        proxy.modifiers.new('Static cabin collision', 'COLLISION')
        proxy.collision.thickness_outer = .0015
        proxy.collision.thickness_inner = .001
        proxy.collision.cloth_friction = 5.
        minimum, maximum = vertices.min(axis=0), vertices.max(axis=0)
        proxies[name] = {"object": proxy, "source_min": source_min.tolist(),
                         "source_max": source_max.tolist(), "min": minimum.tolist(),
                         "max": maximum.tolist(), "center": ((minimum + maximum) * .5).tolist()}
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)
    if 'tub_floor' not in proxies or 'seat_cushion_driver' not in proxies:
        raise ValueError('The selected GLB did not contain the expected Jeep cabin meshes')
    return proxies


def solve_sequence(seeds, triangles, uv, colliders, roots, steering=None, parameters=None,
                   initial_local_positions=None, progress=None, binding_depths=None):
    """Continue each solved exterior surface through a small exact-pose change.

    Transporting the correction in person space avoids reselecting opposite
    pelvis exits independently at neighboring poses. It also preserves the
    root motion from the export rather than adding any simulated body motion.
    """
    parameters = parameters or Parameters()
    solved = np.empty_like(seeds, dtype=np.float64)
    diagnostics = []
    correction = np.zeros_like(seeds[0], dtype=np.float64)
    if initial_local_positions is not None:
        correction = initial_local_positions - person_local(seeds[0], roots[0])
    for frame in range(len(seeds)):
        initial = correction @ root_basis(roots[frame]).T
        previous_world = solved[frame-1] if frame else None
        collider = colliders(frame) if callable(colliders) else colliders[frame]
        solved[frame], diagnostic = solve_frame(seeds[frame], triangles, uv,
            collider, steering, parameters, initial, previous_world=previous_world, binding_depths=binding_depths)
        # A coarse solve can leave a short edge or triangle interior in skin.
        # Refine that same exterior branch before passing it to the next pose.
        for _ in range(2):
            if diagnostic["unresolved_samples"] == 0:
                break
            refine = replace(parameters, iterations=3, surface_iterations=32,
                             sample_spacing=min(parameters.sample_spacing, .008),
                             smoothing=.025, surface_smoothing=.015)
            solved[frame], diagnostic = solve_frame(seeds[frame], triangles, uv,
                collider, steering, refine, solved[frame] - seeds[frame], previous_world=previous_world,
                binding_depths=binding_depths)
        correction = person_local(solved[frame], roots[frame]) - person_local(seeds[frame], roots[frame])
        diagnostics.append(diagnostic)
        if progress is not None:
            progress(frame, diagnostic, solved[frame])
    return solved, diagnostics


def load_array(directory, name, dtype, shape):
    path = directory / name
    array = np.fromfile(path, dtype=dtype)
    expected = int(np.prod(shape))
    if array.size != expected:
        raise ValueError(f"{path}: {array.size} values; expected {expected} for {shape}")
    return array.reshape(shape)


def profile_digest(directory, profile, manifest):
    digest = hashlib.sha256()
    digest.update(json.dumps({"id": profile["id"], "frames": profile["frames"],
        "steering": manifest.get("steering"), "vertex_count": manifest["vertex_count"],
        "skin_vertex_count": manifest["skin_vertex_count"],
        "phases":profile.get('phases')}, sort_keys=True).encode())
    filenames = [manifest["cloth_indices"], manifest["skin_indices"], manifest["uv"],
                 profile["seed"], profile["skin"], profile["roots"]]
    if manifest.get("binding_depths"):
        filenames.append(manifest["binding_depths"])
    for field in ('skin_spine_weights', 'waist_anchor_indices'):
        if manifest.get(field):
            filenames.append(manifest[field])
    if profile.get('waist_ref'):
        filenames.append(profile['waist_ref'])
    for field in ('guide_bones','guide_blend'):
        if profile.get(field):
            filenames.append(profile[field])
    for filename in filenames:
        digest.update((directory / filename).read_bytes())
    return digest.hexdigest()


def reversed_profile_streams_match(directory,entry,exit,streams):
    """Reuse a pose only when every frame's source bytes reverse exactly."""
    frames = int(entry['frames'])
    if frames!=int(exit['frames']):
        return False
    for stream in streams:
        if not entry.get(stream) or not exit.get(stream):
            return False
        forward = np.fromfile(Path(directory)/entry[stream],dtype='u1')
        backward = np.fromfile(Path(directory)/exit[stream],dtype='u1')
        if (len(forward)!=len(backward) or len(forward)%frames
                or not np.array_equal(forward.reshape(frames,-1)[::-1],backward.reshape(frames,-1))):
            return False
    return True


def bake(manifest_path, output, parameters=None, selected_profiles=None, resume=False):
    parameters = parameters or Parameters()
    manifest_path, output = Path(manifest_path), Path(output)
    manifest = json.loads(manifest_path.read_text())
    if manifest.get("version") != 1:
        raise ValueError("Only supported-cloth input manifest version 1 is accepted")
    directory = manifest_path.parent
    n, skin_n = int(manifest["vertex_count"]), int(manifest["skin_vertex_count"])
    triangles = np.fromfile(directory / manifest["cloth_indices"], dtype="<i4").reshape(-1, 3)
    skin_indices = np.fromfile(directory / manifest["skin_indices"], dtype="<i4").reshape(-1, 3)
    uv = load_array(directory, manifest["uv"], "<f4", (n, 2))
    binding_depths = load_array(directory, manifest["binding_depths"], "<f4", (n,)) if manifest.get("binding_depths") else None
    steering = SteeringCollider(manifest["steering"]) if manifest.get("steering") else None
    output.mkdir(parents=True, exist_ok=True)
    metadata = {"version": 1, "baker_version": BAKER_VERSION, "vertex_count": n, "space": "person_local",
                "format": "little_endian_float32_rgb", "profiles": {},
                "parameters": asdict(parameters), "diagnostics": {}}
    if resume and (output / "metadata.json").exists():
        previous = json.loads((output / "metadata.json").read_text())
        if (previous.get("vertex_count") == n and previous.get("parameters") == asdict(parameters)
                and previous.get("baker_version") == BAKER_VERSION):
            metadata = previous
    metadata['input_manifest_sha256'] = hashlib.sha256(manifest_path.read_bytes()).hexdigest()
    metadata['geometry_sources'] = manifest.get('geometry_sources',{})
    # A posed seed can already cross a body's medial plane. Build the exterior
    # route from standing first, then share the settled surface at each junction.
    order = {"enter_driver": 0, "driver": 1, "exit_driver": 2,
             "enter_passenger": 3, "passenger": 4, "exit_passenger": 5}
    profiles = sorted(manifest["profiles"], key=lambda p: order.get(p["id"], 10))
    if manifest.get('skin_spine_weights'):
        if binding_depths is None or not manifest.get('waist_anchor_indices'):
            raise ValueError('Waist overlay export needs binding_depths and anatomical waist_anchor_indices')
        rest_profile = next((p for p in profiles if p['id'].startswith('enter_')), profiles[0])
        rest_frames = int(rest_profile['frames'])
        rest_seed = load_array(directory,rest_profile['seed'],'<f4',(rest_frames,n,3))[0]
        rest_skin = load_array(directory,rest_profile['skin'],'<f4',(rest_frames,skin_n,3))[0]
        anchor_indices = np.fromfile(directory/manifest['waist_anchor_indices'],dtype='<i4').reshape(-1,3)
        binding = SkinSurfaceBinding(rest_seed,rest_skin,skin_indices,
            waist_overlay_fade(binding_depths)>1e-7,anchor_indices=anchor_indices)
        spine_weights = load_array(directory,manifest['skin_spine_weights'],'<f4',(skin_n,))
        binding.waist_weights(spine_weights,binding_depths).tofile(output/'waist-weights.f32')
        np.savez(output/'waist-binding.npz',bound=binding.bound,
                 triangle_vertices=binding.triangle_vertices,barycentrics=binding.barycentrics)
        metadata['waist_weights'] = 'waist-weights.f32'
        metadata['waist_binding'] = {'file':'waist-binding.npz',
            'source_profile':rest_profile['id'],'source_frame':0,'fade_depth_m':[-.005,.095],
            'anchor_indices_sha256':hashlib.sha256((directory/manifest['waist_anchor_indices']).read_bytes()).hexdigest()}
    profiles_by_id = {p["id"]: p for p in profiles}
    requested = set(selected_profiles or [p["id"] for p in profiles])
    needed = set(requested)
    if requested & {"driver", "exit_driver"}:
        needed.add("enter_driver")
    if "exit_driver" in requested:
        needed.add("driver")
    if requested & {"passenger", "exit_passenger"}:
        needed.add("enter_passenger")
    if "exit_passenger" in requested:
        needed.add("passenger")
    endpoints = {}
    for profile in profiles:
        identifier, frames = profile["id"], int(profile["frames"])
        if identifier not in needed:
            continue
        started = time.monotonic()
        digest = profile_digest(directory, profile, manifest)
        cached = metadata["profiles"].get(identifier)
        reference_filename = None
        if profile.get('waist_ref'):
            load_array(directory,profile['waist_ref'],'<f4',(frames,12))
            reference_filename = f'{identifier}.waist-ref.f32'
            (output/reference_filename).write_bytes((directory/profile['waist_ref']).read_bytes())
            if cached:
                cached['waist_ref'] = reference_filename
        if (resume and cached and cached.get("input_digest") == digest
                and metadata["diagnostics"][identifier]["unresolved_samples"] == 0
                and (output / cached["file"]).exists()
                and (output / cached["file"]).stat().st_size == frames * n * 12):
            local = np.fromfile(output / cached["file"], dtype="<f4").reshape(frames, n, 3)
            endpoints[identifier] = local[-1].copy()
            if identifier == "driver":
                endpoints["driver_neutral"] = local[0].copy()
            print(f"Reused {identifier}: matching exact-pose input digest", flush=True)
            continue
        seed = load_array(directory, profile["seed"], "<f4", (frames, n, 3))
        skins = load_array(directory, profile["skin"], "<f4", (frames, skin_n, 3))
        roots = load_array(directory, profile["roots"], "<f4", (frames, 12))
        # Boarding profiles and drivers share the actual body/world-frame wheel.
        fixture = steering if "driver" in identifier else None
        colliders = lambda frame: SkinCollider(skins[frame], skin_indices)
        initial = None
        if identifier == "driver":
            initial = endpoints.get("enter_driver")
        elif identifier == "exit_driver":
            initial = endpoints.get("driver_neutral", endpoints.get("enter_driver"))
        elif identifier == "passenger":
            initial = endpoints.get("enter_passenger")
        elif identifier == "exit_passenger":
            initial = endpoints.get("passenger", endpoints.get("enter_passenger"))
        parent_initial = None if initial is None else initial.copy()
        partial = np.empty_like(seed)
        def report(frame, diagnostic, world):
            partial[frame] = person_local(world, roots[frame])
            partial[:frame+1].astype("<f4").tofile(output / f"{identifier}.partial.positions.f32")
            print(f"{identifier} {frame+1}/{frames}: skin={diagnostic['skin_surface_min_m']*1000:.2f}mm "
                  f"wheel={diagnostic['wheel_surface_min_m']} max={diagnostic['max_correction_m']*1000:.1f}mm "
                  f"unresolved={diagnostic['unresolved_samples']}", flush=True)
        reversed_from = None
        reversed_local = None
        entry_id = identifier.replace("exit_", "enter_", 1) if identifier.startswith("exit_") else None
        entry_cache = metadata["profiles"].get(entry_id)
        if (entry_cache and entry_cache["frames"] == frames
                and metadata["diagnostics"][entry_id]["unresolved_samples"] == 0):
            entry = profiles_by_id[entry_id]
            if (entry_cache.get("input_digest") == profile_digest(directory, entry, manifest)
                    and np.array_equal(load_array(directory, entry["skin"], "<f4", skins.shape)[::-1], skins)
                    and np.array_equal(load_array(directory, entry["seed"], "<f4", seed.shape)[::-1], seed)
                    and np.array_equal(load_array(directory, entry["roots"], "<f4", roots.shape)[::-1], roots)):
                local_entry = np.fromfile(output / entry_cache["file"], dtype="<f4").reshape(frames, n, 3)
                reversed_local = local_entry[::-1].copy()
                diagnostics = list(reversed(metadata["diagnostics"][entry_id]["frames"]))
                reversed_from = entry_id
                print(f"{identifier}: reused validated {entry_id} in reverse; skin/seed/root arrays bit-exact", flush=True)
        if reversed_from is None:
            solved, diagnostics = solve_sequence(seed, triangles, uv, colliders, roots,
                fixture, parameters, initial, report, binding_depths)
        if reversed_from is None and frames > 2 and parameters.temporal_smoothing > 0.:
            local_correction = np.stack([person_local(solved[f], roots[f]) - person_local(seed[f], roots[f])
                                         for f in range(frames)])
            smooth = local_correction.copy()
            smooth[1:-1] += parameters.temporal_smoothing * (
                .5 * (local_correction[:-2] + local_correction[2:]) - local_correction[1:-1])
            refine = replace(parameters, iterations=5, surface_iterations=max(12, parameters.surface_iterations // 2),
                             smoothing=.08, surface_smoothing=.025)
            for frame in range(frames):
                initial = smooth[frame] @ root_basis(roots[frame]).T
                solved[frame], diagnostics[frame] = solve_frame(seed[frame], triangles, uv,
                    colliders(frame), fixture, refine, initial, binding_depths=binding_depths)
        local = (reversed_local if reversed_local is not None
                 else np.stack([person_local(solved[f], roots[f]) for f in range(frames)]))
        endpoints[identifier] = local[-1].copy()
        if identifier == "driver":
            endpoints["driver_neutral"] = local[0].copy()
        filename = f"{identifier}.positions.f32"
        local.astype("<f4").tofile(output / filename)
        metadata["profiles"][identifier] = {"frames": frames, "file": filename,
            "input_digest": digest,
            "reversed_from": reversed_from,
            "continuation": True, "settled_parent": "enter_driver" if identifier == "driver" else None,
            "phases": profile.get("phases", np.linspace(0., 1., frames).tolist())}
        if reference_filename:
            metadata['profiles'][identifier]['waist_ref'] = reference_filename
        metadata["diagnostics"][identifier] = {"frames": diagnostics,
            "parent_endpoint_max_motion_m": float(np.linalg.norm(local[0]-parent_initial, axis=1).max()) if parent_initial is not None else None,
            "elapsed_seconds": time.monotonic() - started,
            "unresolved_samples": sum(d["unresolved_samples"] for d in diagnostics),
            "skin_surface_min_m": min(d["skin_surface_min_m"] for d in diagnostics),
            "max_correction_m": max(d["max_correction_m"] for d in diagnostics)}
        (output / "metadata.json").write_text(json.dumps(metadata, indent=2) + "\n")
    if not metadata["profiles"]:
        raise ValueError("No requested profiles were found")
    (output / 'metadata.json').write_text(json.dumps(metadata,indent=2)+'\n')
    print(f"Wrote {output / 'metadata.json'}", flush=True)
    return metadata


def bake_guided(manifest_path,reference_directory,output,selected_profiles=None,preview_frames=None,resume=False,
                guard_parameters=None,material_field_path=None):
    """Bake the actual-pose ordered section guide through the production CLI.

    Native visibility review remains an explicit acceptance step. Hidden folded
    body contacts are reported separately; actual steering clearance is strict.
    """
    manifest_path,output = Path(manifest_path),Path(output)
    guard_parameters = guard_parameters or GuidedGuardParameters()
    directory = manifest_path.parent
    manifest = json.loads(manifest_path.read_text())
    reference_directory = Path(reference_directory)
    n,sn = int(manifest['vertex_count']),int(manifest['skin_vertex_count'])
    indices = np.fromfile(directory/manifest['cloth_indices'],dtype='<i4').reshape(-1,3)
    skin_indices = np.fromfile(directory/manifest['skin_indices'],dtype='<i4').reshape(-1,3)
    uv = load_array(directory,manifest['uv'],'<f4',(n,2))
    depths = load_array(directory,manifest['binding_depths'],'<f4',(n,))
    anchors = np.fromfile(directory/manifest['waist_anchor_indices'],dtype='<i4').reshape(-1,3)
    guide = SectionEnvelopeGuide(reference_directory,skin_indices,depths,anchors)
    steering = SteeringCollider(manifest['steering'])
    body_mask = np.isin(guide.labels[skin_indices],['pelvis','thigh_l','thigh_r']).all(1)
    reference_hash = hashlib.sha256()
    for filename in ('metadata.json','standing-cloth.f32','standing-skin.f32'):
        reference_hash.update((reference_directory/filename).read_bytes())
    reference_hash = reference_hash.hexdigest()
    source_hash = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    material_field = None
    material_hash = None
    if material_field_path is not None:
        material_field_path = Path(material_field_path)
        material_hash = hashlib.sha256(material_field_path.read_bytes()).hexdigest()
        with np.load(material_field_path) as fields:
            material_field = fields['anticipated'].copy()
        entry_frames = int(next(p['frames'] for p in manifest['profiles'] if p['id']=='enter_driver'))
        if material_field.shape!=(entry_frames,n):
            raise ValueError('Anticipatory material field must match all entering driver frames and vertices')
        field_metadata = json.loads(material_field_path.with_suffix('.json').read_text())
        if field_metadata.get('input_manifest_sha256')!=hashlib.sha256(manifest_path.read_bytes()).hexdigest():
            raise ValueError('The material field does not match the exact input manifest')
    output.mkdir(parents=True,exist_ok=True)
    metadata = {'version':1,'baker_version':BAKER_VERSION,'vertex_count':n,'space':'person_local',
        'format':'little_endian_float32_rgb','mode':'ordered_actual_leg_sections',
        'input_manifest_sha256':hashlib.sha256(manifest_path.read_bytes()).hexdigest(),
        'geometry_sources':manifest.get('geometry_sources',{}),'builder_source_sha256':source_hash,
        'guide_reference_sha256':reference_hash,'profiles':{},'diagnostics':{},
        'visibility_review':'WIP: native cabin coverage defects remain; final acceptance is pending',
        'guard_parameters':asdict(guard_parameters),'material_field_sha256':material_hash,
        'body_contacts':'hidden folded contacts are diagnostic; no body geometry is hidden or altered',
        'guide_parameters':{'sections':81,'angles':512,'normal_ease_m':.010,'waist_ease_m':.012,
            'intro_progress':.08,'free_bridge_endpoint_power':4,'local_guard_limit_m':.035}}
    if resume and (output/'metadata.json').exists():
        previous = json.loads((output/'metadata.json').read_text())
        if (previous.get('builder_source_sha256')==source_hash
                and previous.get('guide_reference_sha256')==reference_hash):
            metadata = previous
    spine = load_array(directory,manifest['skin_spine_weights'],'<f4',(sn,))
    guide.waist_binding.waist_weights(spine,depths).tofile(output/'waist-weights.f32')
    np.savez(output/'waist-binding.npz',bound=guide.waist_binding.bound,
        triangle_vertices=guide.waist_binding.triangle_vertices,barycentrics=guide.waist_binding.barycentrics)
    metadata['waist_weights'] = 'waist-weights.f32'
    metadata['waist_binding'] = {'file':'waist-binding.npz','fade_depth_m':[-.005,.095],
        'anchor_clearance_m':.012,'source':'original Standing anatomical torso triangles'}
    order = {'enter_driver':0,'driver':1,'exit_driver':2,'enter_passenger':3,'passenger':4,'exit_passenger':5}
    profiles = sorted(manifest['profiles'],key=lambda p:order.get(p['id'],10))
    by_id = {p['id']:p for p in profiles}
    wanted = set(selected_profiles or by_id)
    if preview_frames is not None and not selected_profiles:
        raise ValueError('Preview frames require an explicit --profile')
    endpoints = {}
    for profile in profiles:
        identifier,F = profile['id'],int(profile['frames'])
        if identifier not in wanted:
            continue
        chosen = list(preview_frames) if preview_frames is not None else list(range(F))
        if any(frame<0 or frame>=F for frame in chosen):
            raise ValueError(f'{identifier}: preview frame is outside 0..{F-1}')
        digest = hashlib.sha256((profile_digest(directory,profile,manifest)+reference_hash+source_hash
            +json.dumps(chosen)+json.dumps(asdict(guard_parameters),sort_keys=True)+str(material_hash)).encode()).hexdigest()
        cached = metadata['profiles'].get(identifier)
        if resume and cached and cached.get('input_digest')==digest and (output/cached['file']).exists():
            print(f'Reused guided {identifier}: exact source/pose/reference hashes',flush=True)
            continue
        skins = load_array(directory,profile['skin'],'<f4',(F,sn,3))
        seeds = load_array(directory,profile['seed'],'<f4',(F,n,3))
        roots = load_array(directory,profile['roots'],'<f4',(F,12))
        bones = load_array(directory,profile['guide_bones'],'<f4',(F,5,12))
        sits = load_array(directory,profile['guide_blend'],'<f4',(F,))
        waist_refs = load_array(directory,profile['waist_ref'],'<f4',(F,12))
        local = np.empty((len(chosen),n,3),dtype='<f4')
        diagnostics = []
        entry_id = identifier.replace('exit_','enter_',1) if identifier.startswith('exit_') else None
        reversed_from = None
        if preview_frames is None and entry_id in metadata['profiles']:
            entry = by_id[entry_id]
            exact = reversed_profile_streams_match(directory,entry,profile,
                ('skin','seed','roots','guide_bones','guide_blend','waist_ref'))
            if exact:
                cached_entry = metadata['profiles'][entry_id]
                local = np.fromfile(output/cached_entry['file'],dtype='<f4').reshape(F,n,3)[::-1].copy()
                diagnostics = list(reversed(metadata['diagnostics'][entry_id]['frames']))
                reversed_from = entry_id
                print(f'{identifier}: exact validated pose stream reused in reverse',flush=True)
        for counter,frame in enumerate(chosen) if reversed_from is None else []:
            started = time.monotonic()
            source = person_local(seeds[frame],roots[frame])
            phase = float(profile.get('phases',np.linspace(0.,1.,F).tolist())[frame])
            if (identifier.startswith('enter_') and phase==0.) or (identifier.startswith('exit_') and phase==1.):
                result,guide_info,guard_info = source.copy(),{'exact_standing_boundary':True},{'max_correction_m':0.}
            else:
                result,_,guide_info = guide.build(person_local(skins[frame],roots[frame]),bones[frame])
                q = guide.material_depths/guide_info['mean_thigh_length_m']
                theta = np.tile(guide.theta,49)
                angular = np.minimum(np.abs(np.angle(np.exp(1j*(theta-.55)))),
                                     np.abs(np.angle(np.exp(1j*(theta+.55)))))
                influence = np.exp(-((q-.8)/.14)**4)*np.exp(-(angular/.23)**4)
                result[:4753,1] -= .0025*float(sits[frame])*influence
                for row in range(49):
                    for col in range(13):
                        result[4753+row*13+col] = result[row*97+64]*(1-col/12)+result[row*97]*(col/12)
                raw_world = (result@root_basis(roots[frame]).T+roots[frame,9:12]).astype('<f4').astype(float)
                collider = SkinCollider(skins[frame],skin_indices)
                guarded,guard_info = bounded_surface_guard(raw_world,indices,uv,collider,
                    body_face_mask=body_mask,binding_depths=depths,
                    max_displacement=guard_parameters.body_max_displacement,
                    iterations=guard_parameters.body_iterations,clearance=guard_parameters.body_clearance,
                    spacing=guard_parameters.body_sample_spacing)
                reference = guarded.copy()
                down_field = np.zeros(n)
                if material_field is not None and 'driver' in identifier:
                    index = F-1-frame if identifier.startswith('exit_') else frame if identifier.startswith('enter_') else -1
                    down_field = material_field[index]
                    guarded[:,1] -= down_field
                guarded,wheel_info = under_wheel_surface_guard(guarded,indices,uv,collider,steering,
                    binding_depths=depths,body_face_mask=body_mask,reference_seed=reference,
                    clearance=guard_parameters.wheel_clearance,body_clearance=guard_parameters.body_clearance,
                    spacing=guard_parameters.wheel_sample_spacing,iterations=guard_parameters.wheel_iterations,
                    max_displacement=guard_parameters.wheel_max_displacement)
                guard_info['wheel_guard'] = wheel_info
                guard_info['anticipated_material_down_max_m'] = float(down_field.max())
                result = guided_boundary(source,person_local(guarded,roots[frame]),identifier,phase)
            local[counter] = result
            world = result@root_basis(roots[frame]).T+roots[frame,9:12]
            collider = SkinCollider(skins[frame],skin_indices)
            body_distance,_ = collider.signed_distances(world)
            samples = surface_samples(world,indices,.006)
            wheel_distance,_ = steering.signed_distances(samples.points(world))
            grid = world[:4753].reshape(49,97,3)
            u_length = np.linalg.norm(grid[:,1:65]-grid[:,:64],axis=2)
            report = {'source_frame':frame,'guide':guide_info,'guard':guard_info,
                'body_vertex_min_m':float(body_distance.min()),'body_inside_vertices':int((body_distance<0.).sum()),
                'wheel_surface_min_m':float(wheel_distance.min()),'wheel_below_5mm_samples':int((wheel_distance<.005-1e-7).sum()),
                'surface_samples':len(wheel_distance),'material_u_edge_p99_m':float(np.quantile(u_length,.99)),
                'material_u_edge_max_m':float(u_length.max()),'world_bounds':[world.min(0).tolist(),world.max(0).tolist()],
                'elapsed_seconds':time.monotonic()-started}
            if counter:
                report['temporal_local_max_m'] = float(np.linalg.norm(local[counter]-local[counter-1],axis=1).max())
            diagnostics.append(report)
            if preview_frames is not None:
                destination = output/identifier/f'{frame:03d}'
                destination.mkdir(parents=True,exist_ok=True)
                local[counter].tofile(destination/f'{identifier}.positions.f32')
                (destination/'world.f32').write_bytes(world.astype('<f4').tobytes())
                preview = {'version':1,'vertex_count':n,'profiles':{identifier:{'frames':1,'file':f'{identifier}.positions.f32'}},
                    'source_frame':frame,'diagnostics':report,'source_manifest':str(manifest_path),
                    'builder_source_sha256':source_hash,'guard_parameters':asdict(guard_parameters),
                    'material_field_sha256':material_hash,'visibility_review':metadata['visibility_review']}
                (destination/'manifest.json').write_text(json.dumps(preview,indent=2))
                (destination/'metadata.json').write_text(json.dumps(preview,indent=2))
            elif counter%5==0:
                local[:counter+1].tofile(output/f'{identifier}.partial.positions.f32')
            print(f'Guided {identifier} {frame}/{F-1}: wheel {report["wheel_surface_min_m"]*1000:.2f}mm '
                  f'guard {guard_info["max_correction_m"]*1000:.1f}mm',flush=True)
        filename = f'{identifier}.positions.f32'
        local.tofile(output/filename)
        reference_name = f'{identifier}.waist-ref.f32'
        waist_refs[chosen].astype('<f4').tofile(output/reference_name)
        metadata['profiles'][identifier] = {'frames':len(chosen),'file':filename,'waist_ref':reference_name,
            'input_digest':digest,'source_frame_indices':chosen,'reversed_from':reversed_from}
        metadata['diagnostics'][identifier] = {'frames':diagnostics,
            'wheel_surface_min_m':min(item['wheel_surface_min_m'] for item in diagnostics),
            'wheel_below_5mm_samples':sum(item['wheel_below_5mm_samples'] for item in diagnostics)}
        endpoints[identifier] = local[-1].copy()
        if identifier in ('driver','passenger'):
            parent = 'enter_'+identifier
            if parent in endpoints:
                metadata['diagnostics'][identifier]['parent_endpoint_max_motion_m'] = float(
                    np.linalg.norm(local[0]-endpoints[parent],axis=1).max())
        (output/'metadata.json').write_text(json.dumps(metadata,indent=2))
        (output/'manifest.json').write_text(json.dumps(metadata,indent=2))
    return metadata


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--profile", action="append", dest="profiles")
    parser.add_argument("--iterations", type=int, default=12)
    parser.add_argument("--surface-iterations", type=int, default=24)
    parser.add_argument("--sample-spacing", type=float, default=.012)
    parser.add_argument("--max-correction", type=float, default=.22)
    parser.add_argument("--no-temporal", action="store_true")
    parser.add_argument("--strict", action="store_true", help="exit nonzero if any surface residual remains")
    parser.add_argument("--resume", action="store_true", help="reuse complete caches with matching exact-pose input hashes")
    parser.add_argument('--guide-reference',help='original Standing geometry/bones reference directory; use the ordered section baker')
    parser.add_argument('--preview-frame',type=int,action='append',help='emit one-frame guide review folders for selected source frames')
    parser.add_argument('--guide-guard-iterations',type=int,default=16,help='ordered-guide body guard iterations; separate from the legacy --iterations')
    parser.add_argument('--wheel-guard-iterations',type=int,default=64)
    parser.add_argument('--guide-settings',help='JSON override of the explicitly recorded GuidedGuardParameters')
    parser.add_argument('--guide-material-field',help='NPZ fixed-material anticipated down field with an exact-manifest JSON sidecar')
    args = parser.parse_args(argv)
    parameters = Parameters(iterations=args.iterations, surface_iterations=args.surface_iterations,
        sample_spacing=args.sample_spacing, max_correction=args.max_correction,
        temporal_smoothing=0.)
    if args.guide_reference:
        guide_settings = asdict(GuidedGuardParameters(body_iterations=args.guide_guard_iterations,
            wheel_iterations=args.wheel_guard_iterations))
        if args.guide_settings:
            guide_settings.update(json.loads(Path(args.guide_settings).read_text()))
        metadata = bake_guided(args.manifest,args.guide_reference,args.output,args.profiles,args.preview_frame,args.resume,
            GuidedGuardParameters(**guide_settings),args.guide_material_field)
    else:
        metadata = bake(args.manifest, args.output, parameters, args.profiles, args.resume)
    if args.strict and any(d.get('wheel_below_5mm_samples',d.get('unresolved_samples',0)) for d in metadata["diagnostics"].values()):
        raise SystemExit(2)


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else None)
