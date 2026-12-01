"""Run with Blender --background --python this_file.py."""
import importlib.util
import inspect
from pathlib import Path
import sys
import tempfile
import unittest

import numpy as np

SOURCE = Path(__file__).resolve().parents[1] / "bake_supported_cloth.py"


class SupportedClothTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not SOURCE.exists():
            return
        spec = importlib.util.spec_from_file_location("supported_cloth", SOURCE)
        cls.baker = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = cls.baker
        spec.loader.exec_module(cls.baker)

    def cube(self):
        v = np.array([[-1,-1,-1], [1,-1,-1], [1,1,-1], [-1,1,-1],
                      [-1,-1,1], [1,-1,1], [1,1,1], [-1,1,1]], dtype=float) * .1
        # Godot clockwise winding: the baker must reverse it for Blender.
        outward = np.array([[0,2,1],[0,3,2],[4,5,6],[4,6,7],
                            [0,1,5],[0,5,4],[3,7,6],[3,6,2],
                            [0,4,7],[0,7,3],[1,2,6],[1,6,5]])
        return v, outward[:, ::-1].copy()

    def test_triangle_interior_is_supported_even_when_all_vertices_are_outside(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        skin, indices = self.cube()
        seed = np.array([[-.15,.08,-.15],[.15,.08,-.15],[0,.08,.15]])
        triangles = np.array([[0,1,2]])
        uv = np.array([[0,.5],[.5,.5],[1,.5]])
        collider = self.baker.SkinCollider(skin, indices)
        self.assertTrue(np.all(collider.signed_distances(seed)[0] > 0))
        result, diagnostic = self.baker.solve_frame(seed, triangles, uv, collider,
            parameters=self.baker.Parameters(iterations=24, surface_iterations=30,
                                              sample_spacing=.012, max_correction=.16))
        samples = self.baker.surface_samples(result, triangles, spacing=.008)
        distance, _ = collider.signed_distances(samples.points(result))
        self.assertGreaterEqual(float(distance.min()), .0035)
        self.assertGreater(float(np.linalg.norm(result-seed, axis=1).max()), .02)
        self.assertEqual(diagnostic["unresolved_samples"], 0)

    def test_unconstrained_folds_are_unchanged(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        skin, indices = self.cube()
        seed = np.array([[-.06,.4,0],[0,.425,.02],[.06,.41,0]])
        result, _ = self.baker.solve_frame(seed, np.array([[0,1,2]]),
            np.array([[0,.5],[.5,.5],[1,.5]]), self.baker.SkinCollider(skin, indices))
        np.testing.assert_allclose(result, seed, atol=1e-8)

    def test_world_cache_is_converted_to_the_matching_person_local_frame(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        basis = np.array([[0,0,-1],[0,1,0],[1,0,0]], dtype=float)
        origin = np.array([1.,2.,3.])
        local = np.array([[.2,.3,.4],[-.2,.7,.1]])
        roots = np.concatenate([basis[:,0], basis[:,1], basis[:,2], origin])
        world = local @ basis.T + origin
        np.testing.assert_allclose(self.baker.person_local(world, roots), local, atol=1e-7)

    def test_wheel_disk_keeps_cloth_on_its_seed_side(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        wheel = self.baker.SteeringCollider({"origin":[0,0,0], "basis":np.eye(3).tolist(),
                                            "radius":.2, "tube":.012})
        points = np.array([[0,-.002,0],[.198,-.004,0],[.4,0,0]])
        displacement, distance = wheel.corrections(points, clearance=.004)
        self.assertTrue(np.all(displacement[:2,1] < 0))
        np.testing.assert_allclose(displacement[2], 0)
        self.assertTrue(np.all(distance[:2] < .004))

    def test_wheel_uses_rounded_rim_and_thin_swept_spokes(self):
        wheel = self.baker.SteeringCollider({'origin':[0,0,0],
            'basis':np.eye(3).tolist(),'radius':.2,'tube':.012,'disk_half_height':.0085})
        points = np.array([[.214,.014,0.],[.08,.014,0.],[.185,0.,0.]])
        distance,_ = wheel.signed_distances(points)
        # Authored rim: 12 minor facets, with the 64-major-facet inner sweep.
        self.assertAlmostEqual(float(distance[0]),np.sqrt(2)*.014-.012*np.cos(np.pi/12)-.00001,places=7)
        self.assertAlmostEqual(float(distance[1]),.0055,places=7)
        self.assertLess(float(distance[2]),0.)  # The swept spokes occupy this rim-hole sample.
        rim,_ = wheel._profile_distance(np.array([[.185,0.]]),wheel.rim_profile)
        self.assertAlmostEqual(float(rim[0])-.00001,(.2-.012)*np.cos(np.pi/64)-.185-.00001,places=7)
        actual = self.baker.SteeringCollider({'origin':[0,0,0],
            'basis':np.eye(3).tolist(),'radius':.2039,'tube':.012})
        hub,_ = actual.signed_distances(np.array([[0,.026,0],[0,.019,0]]))
        self.assertAlmostEqual(float(hub[0]),.0009998,places=7)
        self.assertAlmostEqual(float(hub[1]),-.0060002,places=7)

    def test_deep_support_uses_one_coherent_garment_side(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertIn("directions", inspect.signature(self.baker.SkinCollider.corrections).parameters)
        skin, indices = self.cube()
        collider = self.baker.SkinCollider(skin, indices)
        points = np.array([[0,0,.01],[0,0,-.01]])
        delta, _ = collider.corrections(points, .004, directions=np.array([[0,0,1],[0,0,1]]))
        self.assertTrue(np.all(delta[:,2] > 0))
        distance, _ = collider.signed_distances(points + delta)
        self.assertTrue(np.all(distance >= .0035))

    def test_surface_fit_keeps_the_material_direction_even_near_the_opposite_skin(self):
        self.assertIn('support_directions',inspect.signature(self.baker.solve_frame).parameters)
        skin,indices = self.cube()
        seed = np.array([[-.03,-.03,-.08],[.03,-.03,-.08],[0,.03,-.08]])
        solved,diagnostic = self.baker.solve_frame(seed,np.array([[0,1,2]]),
            np.array([[0,.5],[.5,.5],[1,.5]]),self.baker.SkinCollider(skin,indices),
            parameters=self.baker.Parameters(iterations=24),
            support_directions=np.tile([0.,0.,1.],(3,1)))
        self.assertTrue(np.all(solved[:,2]>=.1035))
        self.assertEqual(diagnostic['unresolved_samples'],0)

    def test_skin_containment_uses_union_winding_for_overlapping_closed_pieces(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertTrue(hasattr(self.baker.SkinCollider, "contains"))
        skin, indices = self.cube()
        both = np.concatenate([skin + [-.03,0,0], skin + [.03,0,0]])
        triangles = np.concatenate([indices, indices + len(skin)])
        collider = self.baker.SkinCollider(both, triangles)
        self.assertTrue(collider.contains([0,0,0]))
        self.assertFalse(collider.contains([.3,0,0]))
        distance, outward = collider.signed_distances(np.array([[-.08,0,0]]))
        # This point is inside the left cube but outside, and closer to a face
        # of, the right cube. Global nearest-face sign alone says "outside".
        self.assertLess(float(distance[0]), 0.)

    def test_skin_containment_does_not_invent_an_interior_at_a_substep_gap(self):
        skin,indices = self.cube()
        direction = np.array([.8192319,.3711357,.4361273])
        direction /= np.linalg.norm(direction)
        side = np.cross(direction,[0.,1.,0.])
        side /= np.linalg.norm(side)
        basis = np.column_stack([direction,side,np.cross(direction,side)])
        first = skin@basis.T+direction*.3
        second = skin@basis.T+direction*.500005
        # The disconnected third piece includes the query in the global AABB
        # while leaving its positive-direction ray unobstructed.
        collider = self.baker.SkinCollider(np.concatenate([first,second,skin+[-.3,-.3,-.3]]),
            np.concatenate([indices,indices+8,indices+16]))
        self.assertFalse(collider.contains([0.,0.,0.]))
        self.assertGreater(float(collider.signed_distances(np.zeros((1,3)))[0][0]),.19)

    def test_pose_continuation_preserves_the_exterior_branch(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertTrue(hasattr(self.baker, "solve_sequence"))
        skin, indices = self.cube()
        triangle = np.array([[-.04,-.04,.115],[.04,-.04,.115],[0,.04,.115]])
        seeds = np.stack([triangle, triangle-[0,0,.045], triangle-[0,0,.135]])
        roots = np.tile(np.concatenate([np.eye(3).T.ravel(), np.zeros(3)]), (3,1))
        collider = self.baker.SkinCollider(skin, indices)
        solved, diagnostics = self.baker.solve_sequence(seeds, np.array([[0,1,2]]),
            np.array([[0,.5],[.5,.5],[1,.5]]), [collider]*3, roots,
            parameters=self.baker.Parameters(max_correction=.22))
        self.assertTrue(np.all(solved[:,:,2] >= .1035))
        self.assertTrue(all(d["unresolved_samples"] == 0 for d in diagnostics))

    def test_resume_reuses_only_matching_pose_inputs(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertIn("resume", inspect.signature(self.baker.bake).parameters)
        import json
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            skin, indices = self.cube()
            seed = np.array([[-.04,.4,0],[.04,.4,0],[0,.44,0]])
            arrays = {"skin.f32":skin.astype('<f4'), "skin.i32":indices.astype('<i4'),
                      "seed.f32":seed.astype('<f4'), "cloth.i32":np.array([[0,1,2]], dtype='<i4'),
                      "uv.f32":np.array([[0,.5],[.5,.5],[1,.5]], dtype='<f4'),
                      "roots.f32":np.concatenate([np.eye(3).T.ravel(), np.zeros(3)]).astype('<f4')}
            for filename, array in arrays.items():
                array.tofile(directory/filename)
            manifest = {"version":1,"vertex_count":3,"skin_vertex_count":8,
                        "skin_indices":"skin.i32","cloth_indices":"cloth.i32","uv":"uv.f32",
                        "profiles":[{"id":"passenger","frames":1,"skin":"skin.f32",
                                     "seed":"seed.f32","roots":"roots.f32"}]}
            (directory/'manifest.json').write_text(json.dumps(manifest))
            output = directory/'output'
            self.baker.bake(directory/'manifest.json', output)
            cache = output/'passenger.positions.f32'
            before = cache.stat().st_mtime_ns
            self.baker.bake(directory/'manifest.json', output, resume=True)
            self.assertEqual(cache.stat().st_mtime_ns, before)
            (seed+[0,.1,0]).astype('<f4').tofile(directory/'seed.f32')
            self.baker.bake(directory/'manifest.json', output, resume=True)
            self.assertFalse(np.array_equal(np.fromfile(cache,dtype='<f4'), seed.astype('<f4').ravel()))

    def test_duplicate_seam_endpoints_stay_exactly_welded_under_support(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        skin, indices = self.cube()
        seed = np.array([[-.12,.08,-.1],[.12,.08,-.1],[0,.08,.15],
                         [-.12,.08,-.1],[-.2,.08,-.1],[-.2,.08,-.2]])
        triangles = np.array([[0,1,2],[3,4,5]])
        uv = np.array([[0,.5],[.5,.5],[1,.5],[0,.5],[.5,.5],[1,.5]])
        solved, diagnostic = self.baker.solve_frame(seed, triangles, uv,
            self.baker.SkinCollider(skin, indices), parameters=self.baker.Parameters(surface_iterations=32))
        self.assertLess(float(np.linalg.norm(solved[0]-solved[3])), 1e-8)

    def test_fixture_projection_preserves_both_body_and_wheel_halfspaces(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertTrue(hasattr(self.baker, "two_plane_correction"))
        skin_normal = np.array([[0.,1.,0.]])
        wheel_normal = np.array([[np.sqrt(.75),-.5,0.]])
        delta = self.baker.two_plane_correction(skin_normal, np.array([.01]),
                                                wheel_normal, np.array([.01]))
        self.assertGreaterEqual(float(np.sum(delta*skin_normal)), .01-1e-9)
        self.assertGreaterEqual(float(np.sum(delta*wheel_normal)), .01-1e-9)

    def test_wheel_contact_retains_the_previous_side(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertIn("sides", inspect.signature(self.baker.SteeringCollider.corrections).parameters)
        wheel = self.baker.SteeringCollider({"origin":[0,0,0], "basis":np.eye(3).tolist(),
                                            "radius":.2, "tube":.012})
        points = np.array([[0,-.001,0],[0,-.1,0]])
        delta, _ = wheel.corrections(points, .004, sides=np.array([1.,1.]))
        self.assertGreater(float(delta[0,1]), 0.)
        np.testing.assert_allclose(delta[1], 0.)

    def test_ordered_surface_contacts_escape_a_body_corner_without_cancelling(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertIn("ordered_contacts", inspect.signature(self.baker.solve_frame).parameters)
        skin, indices = self.cube()
        seed = np.array([[-.105,0,0],[0,0,.105],[0,0,-.105]])
        triangles = np.array([[0,1,2]])
        solved, diagnostic = self.baker.solve_frame(seed, triangles,
            np.array([[0,.5],[.5,.5],[1,.5]]), self.baker.SkinCollider(skin, indices),
            parameters=self.baker.Parameters(iterations=2, surface_iterations=160,
                sample_spacing=.006, surface_smoothing=0., smoothing=0., max_correction=.22),
            ordered_contacts=True)
        self.assertGreaterEqual(diagnostic["skin_surface_min_m"], .0035)

    def test_physical_height_pins_both_waist_edges_without_pinning_the_pouch(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertIn("binding_depths", inspect.signature(self.baker.CorrectionTopology).parameters)
        seed = np.array([[0,1.05,0],[.1,1.03,0],[.2,.885,0]])
        topology = self.baker.CorrectionTopology(seed, np.array([[0,1,2]]),
            np.array([[0,0],[0,1],[1,1]]), binding_depths=np.array([-.074,-.055,.115]))
        self.assertAlmostEqual(float(topology.mobility[0]), float(topology.mobility[1]))
        self.assertLess(float(topology.mobility[1]), float(topology.mobility[2]))
        self.assertGreater(float(topology.mobility.min()), 0.)

    def test_actual_waist_band_releases_fabric_above_the_hip(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        seed = np.array([[0,1.05,0],[.1,.99,0],[.2,.9,0]])
        topology = self.baker.CorrectionTopology(seed,np.array([[0,1,2]]),
            np.array([[0,0],[.5,.1],[1,1]]),binding_depths=np.array([-.075,-.015,.075]))
        self.assertAlmostEqual(float(topology.mobility[0]),.18)
        self.assertGreater(float(topology.mobility[1]),.8)
        self.assertAlmostEqual(float(topology.mobility[2]),1.)

    def test_waist_skin_anchors_follow_the_actual_posed_surface_and_keep_pouch_free(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertTrue(hasattr(self.baker,'SkinSurfaceBinding'))
        skin, indices = self.cube()
        cloth = np.array([[-.02,.11,0],[.02,.11,0],[0,.5,.03]])
        binding = self.baker.SkinSurfaceBinding(cloth,skin,indices,np.array([True,True,False]))
        rotation = np.array([[1,0,0],[0,0,-1],[0,1,0.]])
        translation = np.array([.4,.2,.7])
        posed = skin@rotation.T+translation
        fallback = cloth+[.01,.02,.03]
        result = binding.apply(posed,fallback)
        np.testing.assert_allclose(result[:2],cloth[:2]@rotation.T+translation,atol=1e-7)
        np.testing.assert_array_equal(result[2],fallback[2])

    def test_waist_skin_anchor_starts_outside_even_when_rest_waist_is_embedded(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertTrue(hasattr(self.baker,'SkinSurfaceBinding'))
        skin, indices = self.cube()
        cloth = np.array([[0,.098,0]])
        binding = self.baker.SkinSurfaceBinding(cloth,skin,indices,np.array([True]),clearance=.006)
        result = binding.apply(skin,cloth)
        distance,_ = self.baker.SkinCollider(skin,indices).signed_distances(result)
        self.assertGreaterEqual(float(distance[0]),.0059)

    def test_waist_anchor_filter_ignores_nearby_moving_hands(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        self.assertIn('anchor_indices',inspect.signature(self.baker.SkinSurfaceBinding).parameters)
        body, indices = self.cube()
        hand = body*.15+[0,.135,0]
        skin = np.concatenate([body,hand])
        all_indices = np.concatenate([indices,indices+len(body)])
        cloth = np.array([[0,.114,0]])
        binding = self.baker.SkinSurfaceBinding(cloth,skin,all_indices,np.array([True]),
                                               anchor_indices=indices)
        posed = skin.copy()
        posed[len(body):] += [1,0,0]
        np.testing.assert_allclose(binding.apply(posed,cloth),cloth,atol=1e-7)

    def test_reference_waist_anchors_do_not_retarget_to_an_overlapping_hand(self):
        self.assertIn('prefit_skin',inspect.signature(self.baker.SkinSurfaceBinding).parameters)
        body,indices = self.cube()
        hand = body*.15+[0,.135,0]
        skin = np.concatenate([body,hand])
        cloth = np.array([[0,.133,0.]])
        binding = self.baker.SkinSurfaceBinding(cloth,skin,
            np.concatenate([indices,indices+8]),np.array([True]),
            anchor_indices=indices,prefit_skin=False)
        np.testing.assert_allclose(binding.apply(skin,cloth),cloth,atol=1e-7)

    def test_waist_overlay_uses_actual_barycentric_spine_influence_and_depth_fade(self):
        skin, indices = self.cube()
        cloth = np.array([[-.05,.11,0],[.05,.11,0],[0,.11,0],[0,.4,0]])
        binding = self.baker.SkinSurfaceBinding(cloth,skin,indices,
                                               np.array([True,True,True,False]))
        self.assertTrue(hasattr(binding,'waist_weights'))
        spine_weights = (skin[:,0]+.1)/.2
        result = binding.waist_weights(spine_weights,np.array([-.02,.045,.095,-.02]))
        np.testing.assert_allclose(result,[.25,.375,0.,0.],atol=1e-7)
        self.assertEqual(result.dtype,np.dtype('<f4'))

    def test_femur_sections_intersect_actual_triangles_and_add_modest_ease(self):
        self.assertTrue(hasattr(self.baker,'SectionEnvelopeGuide'))
        guide = self.baker.SectionEnvelopeGuide
        skin,triangles = self.cube()
        points = guide.plane_points(skin,triangles,np.zeros(3),np.array([0.,1.,0.]),0.)
        np.testing.assert_allclose(points[:,1],0.,atol=1e-9)
        np.testing.assert_allclose(points[:,[0,2]].min(0),[-.1,-.1],atol=1e-9)
        np.testing.assert_allclose(points[:,[0,2]].max(0),[.1,.1],atol=1e-9)
        expanded = guide.offset_hull(points[:,[0,2]],.01)
        lower,upper = guide.range_at(expanded,np.array([0.]))
        self.assertAlmostEqual(float(lower[0]),-.11,places=7)
        self.assertAlmostEqual(float(upper[0]),.11,places=7)

    def test_two_thigh_sections_keep_the_empty_lap_gap_low(self):
        self.assertTrue(hasattr(self.baker,'SectionEnvelopeGuide'))
        guide = self.baker.SectionEnvelopeGuide
        a = np.linspace(0,2*np.pi,97)[:-1]
        circle = .1*np.column_stack([np.cos(a),np.sin(a)])
        ring = guide.section_ring([circle+[-.2,0],circle+[.2,0]],
                                  np.array([0.,np.arcsin(2/3),np.pi]),1.,.14)
        self.assertAlmostEqual(float(ring[0,1]),-.14,places=6)
        self.assertGreater(float(ring[1,1]),.099)
        self.assertLess(float(ring[2,1]),float(ring[0,1]))

    def test_band_regularization_preserves_every_noneligible_lap_coordinate(self):
        guide = self.baker.SectionEnvelopeGuide
        self.assertTrue(hasattr(guide,'regularize_upper_band'))
        angle = np.tile(np.linspace(0.,2*np.pi,97),49)
        points = np.zeros((5390,3))
        points[:4753,0] = .2*np.sin(angle)-.07*np.cos(angle)
        points[:4753,1] = np.repeat(np.arange(49)*.01,97)
        points[:4753,2] = .2*np.cos(angle)+.07*np.sin(angle)
        points[2*97+32,[0,2]] *= 1.5
        eligible = np.zeros((49,97),dtype=bool)
        eligible[:6] = True
        before = points.copy()
        result = guide.regularize_upper_band(points,eligible)
        np.testing.assert_array_equal(result[:4753][~eligible.ravel()],before[:4753][~eligible.ravel()])
        np.testing.assert_array_equal(result[4753:],before[4753:])
        np.testing.assert_array_equal(result[:,1],before[:,1])
        self.assertTrue(np.any(result[:4753][eligible.ravel()]!=before[:4753][eligible.ravel()]))

    def test_femur_distance_does_not_shrink_when_the_two_knees_diverge(self):
        guide = self.baker.SectionEnvelopeGuide
        self.assertTrue(hasattr(guide,'femur_frames'))
        bones = np.tile(np.r_[np.eye(3).T.ravel(),np.zeros(3)],(5,1))
        bones[1,9:]=[-.1,1.,0.]
        bones[2,9:]=[.1,1.,0.]
        bones[3,9:]=bones[1,9:]+[0,.38,.12]
        bones[4,9:]=bones[2,9:]+[0,-.38,.12]
        hips,axes,lengths,axis = guide.femur_frames(bones)
        self.assertGreater(float(lengths.mean()),.39)
        np.testing.assert_allclose(axis,[0,0,1],atol=1e-7)
        self.assertLess(float((hips+axes*.3).mean(0)[2]),.1)

    def test_reconstructed_leg_boundary_stays_on_its_own_femur_plane(self):
        guide = self.baker.SectionEnvelopeGuide
        self.assertTrue(hasattr(guide,'lift_to_leg_plane'))
        axis = np.array([0.,0.,1.])
        right,top = np.array([1.,0.,0.]),np.array([0.,1.,0.])
        center,leg_center = np.array([0.,1.,.1]),np.array([.2,1.,.3])
        leg_axis = np.array([.7,.2,.685])
        leg_axis /= np.linalg.norm(leg_axis)
        xy = np.array([[-.2,.05],[.1,-.04]])
        result = guide.lift_to_leg_plane(xy,center,axis,right,top,leg_center,leg_axis)
        np.testing.assert_allclose((result-leg_center)@leg_axis,0.,atol=1e-8)
        np.testing.assert_allclose((result-center)@right,xy[:,0],atol=1e-8)
        np.testing.assert_allclose((result-center)@top,xy[:,1],atol=1e-8)

    def test_asymmetric_leg_bundle_has_no_material_owner_jumps(self):
        guide = self.baker.SectionEnvelopeGuide
        angle = np.linspace(0,2*np.pi,97)[:-1]
        circle = .1*np.column_stack([np.cos(angle),np.sin(angle)])
        polygons = [circle+[-.2,.2],circle+[.2,-.2]]
        axes = np.array([[0,.95,.312],[0,-.95,.312]])
        axes /= np.linalg.norm(axes,axis=1)[:,None]
        ring = guide.bundle_leg_sections(polygons,np.array([[-.2,.2,.1],[.2,-.2,.1]]),axes,
            np.array([0,0,.1]),np.array([0,0,1.]),np.array([1.,0,0]),np.array([0,1.,0]),
            np.linspace(0,2*np.pi,513)[:-1],1.)
        jumps = np.linalg.norm(np.roll(ring,-1,axis=0)-ring,axis=1)
        self.assertLess(float(jumps.max()),.04)

    def test_free_bridge_does_not_cut_into_its_leg_attachments(self):
        guide = self.baker.SectionEnvelopeGuide
        angle = np.linspace(0,2*np.pi,97)[:-1]
        padded = .11*np.column_stack([np.cos(angle),np.sin(angle)])
        centers = np.array([[-.15,0,0],[.15,0,0]])
        ring = guide.bundle_leg_sections([padded+[-.15,0],padded+[.15,0]],centers,
            np.array([[0,0,1.],[0,0,1.]]),np.zeros(3),np.array([0,0,1.]),
            np.array([1.,0,0]),np.array([0,1.,0]),np.linspace(0,2*np.pi,513)[:-1],1.)
        clearances = np.linalg.norm(ring[:,None,:2]-centers[None,:,:2],axis=2)-.1
        self.assertGreaterEqual(float(clearances.min()),.0035)

    def test_guided_boundary_keeps_source_standing_exact_and_introduces_by_eight_percent(self):
        self.assertTrue(hasattr(self.baker,'guided_boundary'))
        source = np.array([[.1234567,.7654321,-.0123456]],dtype='<f4')
        guide = source+np.array([[.04,-.02,.03]],dtype='<f4')
        np.testing.assert_array_equal(self.baker.guided_boundary(source,guide,'enter_driver',0.),source)
        np.testing.assert_array_equal(self.baker.guided_boundary(source,guide,'enter_driver',.08),guide)
        np.testing.assert_array_equal(self.baker.guided_boundary(source,guide,'exit_driver',1.),source)
        np.testing.assert_array_equal(self.baker.guided_boundary(source,guide,'driver',0.),guide)
        np.testing.assert_allclose(self.baker.guided_boundary(source,guide,'enter_driver',.04),.5*(source+guide))

    def test_bounded_surface_guard_corrects_shallow_contacts_without_chasing_deep_tucks(self):
        self.assertTrue(hasattr(self.baker,'bounded_surface_guard'))
        skin,indices = self.cube()
        seed = np.array([[-.03,.095,-.02],[.03,.095,-.02],[0,.095,.03],
                         [-.01,0,-.01],[.01,0,-.01],[0,0,.01]])
        triangles = np.array([[0,1,2],[3,4,5]])
        uv = np.tile([0.,.5],(6,1))
        collider = self.baker.SkinCollider(skin,indices)
        result,report = self.baker.bounded_surface_guard(seed,triangles,uv,collider,
            body_face_mask=np.ones(len(indices),dtype=bool))
        self.assertGreaterEqual(float(collider.signed_distances(result[:3])[0].min()),.0035)
        np.testing.assert_array_equal(result[3:],seed[3:])
        self.assertLessEqual(report['max_correction_m'],.035)
        ignored,_ = self.baker.bounded_surface_guard(seed,triangles,uv,collider,
            body_face_mask=np.zeros(len(indices),dtype=bool))
        np.testing.assert_array_equal(ignored,seed)

    def test_under_wheel_guard_clears_edge_interiors_on_one_downward_route(self):
        self.assertTrue(hasattr(self.baker,'under_wheel_surface_guard'))
        wheel = self.baker.SteeringCollider({'origin':[0,0,0],
            'basis':np.eye(3).tolist(),'radius':.2,'tube':.012})
        body,indices = self.cube()
        body += [0.,-.16,0.]
        collider = self.baker.SkinCollider(body,indices)
        seed = np.array([[.198,.025,-.025],[.198,-.025,-.025],[.198,-.025,.025]])
        triangles = np.array([[0,1,2]])
        uv = np.array([[0.,.5],[.5,.5],[1.,.5]])
        self.assertTrue(np.all(wheel.signed_distances(seed)[0]>.005))
        result,report = self.baker.under_wheel_surface_guard(seed,triangles,uv,collider,wheel)
        points = self.baker.surface_samples(result,triangles,.002).points(result)
        self.assertGreaterEqual(float(wheel.signed_distances(points)[0].min()),.005)
        self.assertGreaterEqual(float(collider.signed_distances(points)[0].min()),.005)
        self.assertTrue(np.all(result[:,1]<=seed[:,1]+1e-9))
        np.testing.assert_allclose(result[:,[0,2]],seed[:,[0,2]],atol=1e-6)
        self.assertGreater(report['active_surface_samples'],0)

    def test_under_wheel_guard_preserves_the_body_side_of_moved_edge_neighbors(self):
        wheel = self.baker.SteeringCollider({'origin':[0,0,0],
            'basis':np.eye(3).tolist(),'radius':.2,'tube':.012})
        body,indices = self.cube()
        body += [0.,-.138,0.]
        collider = self.baker.SkinCollider(body,indices)
        seed = np.array([[.075,.025,-.025],[.075,-.032,-.025],[.075,-.032,.025]])
        triangles = np.array([[0,1,2]])
        result,_ = self.baker.under_wheel_surface_guard(seed,triangles,
            np.array([[0.,.5],[.5,.5],[1.,.5]]),collider,wheel)
        samples = self.baker.surface_samples(result,triangles,.002).points(result)
        self.assertGreaterEqual(float(collider.signed_distances(samples)[0].min()),.0035)
        self.assertGreaterEqual(float(wheel.signed_distances(samples)[0].min()),.005)


    def test_bake_keeps_waist_reference_and_exports_auditable_anchor_weights(self):
        import json
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            skin, indices = self.cube()
            seed = np.array([[-.05,.11,0],[.05,.11,0],[0,.11,0]])
            root = np.concatenate([np.eye(3).T.ravel(),np.zeros(3)]).astype('<f4')
            arrays = {'skin.f32':skin.astype('<f4'),'skin.i32':indices.astype('<i4'),
                      'seed.f32':seed.astype('<f4'),'roots.f32':root,'waist-ref.f32':root,
                      'depth.f32':np.array([-.02,.045,.095],dtype='<f4'),
                      'spine.f32':((skin[:,0]+.1)/.2).astype('<f4'),
                      'cloth.i32':np.array([[0,1,2]],dtype='<i4'),
                      'uv.f32':np.array([[0,0],[.5,.5],[1,1]],dtype='<f4')}
            for filename,array in arrays.items():array.tofile(directory/filename)
            manifest = {'version':1,'vertex_count':3,'skin_vertex_count':8,
                'skin_indices':'skin.i32','cloth_indices':'cloth.i32','uv':'uv.f32',
                'binding_depths':'depth.f32','skin_spine_weights':'spine.f32',
                'waist_anchor_indices':'skin.i32',
                'geometry_sources':{'body.gd':'frozen-source-sha'},
                'profiles':[{'id':'passenger','frames':1,'skin':'skin.f32',
                             'seed':'seed.f32','roots':'roots.f32','waist_ref':'waist-ref.f32'}]}
            (directory/'manifest.json').write_text(json.dumps(manifest))
            output = directory/'output'
            metadata = self.baker.bake(directory/'manifest.json',output)
            self.assertIn('waist_weights',metadata)
            self.assertEqual(metadata.get('geometry_sources'),manifest['geometry_sources'])
            self.assertEqual(len(metadata.get('input_manifest_sha256','')),64)
            weights = np.fromfile(output/metadata['waist_weights'],dtype='<f4')
            np.testing.assert_allclose(weights,[.25,.375,0.],atol=1e-7)
            reference = metadata['profiles']['passenger'].get('waist_ref')
            self.assertIsNotNone(reference)
            self.assertEqual((output/reference).read_bytes(),root.tobytes())
            with np.load(output/metadata['waist_binding']['file']) as anchors:
                self.assertEqual(set(anchors.files),{'bound','triangle_vertices','barycentrics'})
                np.testing.assert_array_equal(anchors['bound'],[0,1])

    def test_support_standoff_distinguishes_body_fit_from_large_seed_correction(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        skin, indices = self.cube()
        seed = np.array([[-.03,.08,0],[.03,.08,0],[0,.08,.03]])
        result, diagnostic = self.baker.solve_frame(seed, np.array([[0,1,2]]),
            np.array([[0,.5],[.5,.5],[1,.5]]), self.baker.SkinCollider(skin, indices))
        self.assertIn("supported_seed_standoff_m", diagnostic)
        self.assertLessEqual(diagnostic["supported_seed_standoff_m"]["max"], .006)
        self.assertGreater(diagnostic["max_correction_m"], .02)

    def test_exact_reversed_exit_reuses_the_validated_entry_surface(self):
        self.assertTrue(SOURCE.exists(), "the exact-pose cloth baker is required")
        import json
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            skin, indices = self.cube()
            seeds = np.stack([np.array([[-.04,.4,0],[.04,.4,0],[0,.44,0]])+[0,.03*f,0] for f in range(3)])
            roots = np.tile(np.concatenate([np.eye(3).T.ravel(), np.zeros(3)]), (3,1))
            arrays = {"skin.f32":np.tile(skin,(3,1,1)).astype('<f4'),
                      "skin.i32":indices.astype('<i4'), "seed.f32":seeds.astype('<f4'),
                      "roots.f32":roots.astype('<f4'), "exit-skin.f32":np.tile(skin,(3,1,1)).astype('<f4'),
                      "exit-seed.f32":seeds[::-1].astype('<f4'), "exit-roots.f32":roots.astype('<f4'),
                      "cloth.i32":np.array([[0,1,2]],dtype='<i4'),
                      "uv.f32":np.array([[0,.5],[.5,.5],[1,.5]],dtype='<f4')}
            for filename, array in arrays.items():array.tofile(directory/filename)
            profiles = [{"id":"enter_passenger","frames":3,"skin":"skin.f32","seed":"seed.f32","roots":"roots.f32"},
                        {"id":"exit_passenger","frames":3,"skin":"exit-skin.f32","seed":"exit-seed.f32","roots":"exit-roots.f32"}]
            manifest = {"version":1,"vertex_count":3,"skin_vertex_count":8,"skin_indices":"skin.i32",
                        "cloth_indices":"cloth.i32","uv":"uv.f32","profiles":profiles}
            (directory/'manifest.json').write_text(json.dumps(manifest))
            output = directory/'output'
            metadata = self.baker.bake(directory/'manifest.json', output)
            self.assertEqual(metadata["profiles"]["exit_passenger"].get("reversed_from"), "enter_passenger")
            entry = np.fromfile(output/'enter_passenger.positions.f32',dtype='<f4').reshape(3,3,3)
            exit = np.fromfile(output/'exit_passenger.positions.f32',dtype='<f4').reshape(3,3,3)
            np.testing.assert_array_equal(exit,entry[::-1])

    def test_guided_reverse_reuse_requires_identical_bone_and_waist_reference_bytes(self):
        self.assertTrue(hasattr(self.baker,'reversed_profile_streams_match'))
        with tempfile.TemporaryDirectory() as directory:
            directory = Path(directory)
            entry,exit = {'frames':3},{'frames':3}
            streams = ('skin','seed','roots','guide_bones','guide_blend','waist_ref')
            original = np.arange(36,dtype='<f4').reshape(3,12)
            for stream in streams:
                entry[stream],exit[stream] = stream+'.f32','exit-'+stream+'.f32'
                original.tofile(directory/entry[stream])
                original[::-1].tofile(directory/exit[stream])
            self.assertTrue(self.baker.reversed_profile_streams_match(directory,entry,exit,streams))
            changed = original[::-1].copy()
            changed[1,3] += .000001
            changed.tofile(directory/exit['waist_ref'])
            self.assertFalse(self.baker.reversed_profile_streams_match(directory,entry,exit,streams))
            original[::-1].tofile(directory/exit['waist_ref'])
            changed.tofile(directory/exit['guide_bones'])
            self.assertFalse(self.baker.reversed_profile_streams_match(directory,entry,exit,streams))

    def test_material_wheel_anticipation_bounds_onset_without_moving_unrelated_columns(self):
        self.assertTrue(hasattr(self.baker,'anticipate_material_down_field'))
        required = np.zeros((6,4))
        required[4:,1] = .012
        result = self.baker.anticipate_material_down_field(required,.003)
        np.testing.assert_allclose(result[:,1],[0.,.003,.006,.009,.012,.012],atol=1e-12)
        np.testing.assert_array_equal(result[:,[0,2,3]],0.)
        self.assertTrue(np.all(result>=required))
        self.assertLessEqual(float(np.abs(np.diff(result,axis=0)).max()),.003+1e-12)


if __name__ == "__main__":
    result = unittest.main(argv=[sys.argv[0]], exit=False).result
    if not result.wasSuccessful():
        raise AssertionError('Supported cloth geometry regression failed')
