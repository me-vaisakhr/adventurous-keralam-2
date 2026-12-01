"""Run with Blender's Python: bounded material corrections, not body edits."""
import importlib.util
from pathlib import Path
import sys
import unittest

import numpy as np

SOURCE = Path(__file__).parents[1] / 'wrap_route.py'


class WrapRouteTests(unittest.TestCase):
    def module(self):
        self.assertTrue(SOURCE.exists(), 'The bounded hem and wheel material route is missing')
        spec = importlib.util.spec_from_file_location('wrap_route', SOURCE)
        module = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = module
        spec.loader.exec_module(module)
        return module

    def test_hem_extension_releases_only_the_lower_material_when_the_legs_bend(self):
        route = self.module()
        depths = np.array([-.07, 0., .10, .20, .34, .38])
        np.testing.assert_allclose(route.hem_depths(depths, -1.), depths)
        fitted = route.hem_depths(depths, .25)
        np.testing.assert_allclose(fitted[:3], depths[:3])
        np.testing.assert_allclose(fitted[-2:] - depths[-2:], .060)
        self.assertTrue(np.all(fitted >= depths))
        self.assertTrue(np.all(fitted - depths <= .060 + 1e-12))

    def test_gravity_field_welds_the_wrap_and_shares_both_folded_plies(self):
        route = self.module()
        field = np.zeros(5390)
        field[22 * 97 + 64] = .025
        field[26 * 97 + 64] = .009
        shared = route.share_field(field)
        self.assertAlmostEqual(shared[22 * 97 + 64], .025)
        self.assertAlmostEqual(shared[26 * 97 + 64], .025)
        self.assertAlmostEqual(shared[4753 + 22 * 13], .025)
        self.assertAlmostEqual(shared[4753 + 26 * 13], .025)
        self.assertTrue(np.all(shared >= field))

    def test_waist_pin_stops_before_the_free_lap_material(self):
        route = self.module()
        weights = route.torso_weights(np.array([.0043, .0586, .115, .16, .20]))
        np.testing.assert_allclose(weights[:2], 1.)
        np.testing.assert_allclose(weights[2:], 0.)

    def test_face_interior_routes_below_the_wheel_without_horizontal_inflation(self):
        route = self.module()
        baker = route.baker
        wheel = baker.SteeringCollider({'origin': [0, 0, 0],
            'basis': np.eye(3).tolist(), 'radius': .2, 'tube': .012})
        # All three corners miss the rim. The triangle crosses both spokes and
        # rim in its interior, so a vertices-only wheel test would falsely pass.
        seed = np.array([[-.25, -.002, -.10], [.25, -.002, -.10], [0, -.002, .26]])
        indices = np.array([[0, 1, 2]])
        corrected, field, report = route.below_wheel(seed, indices, wheel)
        samples = baker.surface_samples(corrected, indices, .004)
        distance, _ = wheel.signed_distances(samples.points(corrected))
        self.assertGreaterEqual(float(distance.min()), .005 - 1e-5)
        np.testing.assert_allclose(corrected[:, [0, 2]], seed[:, [0, 2]])
        self.assertTrue(np.all(corrected[:, 1] <= seed[:, 1]))
        self.assertGreater(float(field.max()), .005)
        self.assertLessEqual(float(field.max()), .065)
        self.assertTrue(report['clear'])

    def test_already_clear_material_is_byte_identical(self):
        route = self.module()
        wheel = route.baker.SteeringCollider({'origin': [0, 0, 0],
            'basis': np.eye(3).tolist(), 'radius': .2, 'tube': .012})
        seed = np.array([[.3, -.04, 0], [.4, -.04, 0], [.35, -.04, .1]])
        corrected, field, report = route.below_wheel(seed, np.array([[0, 1, 2]]), wheel)
        np.testing.assert_array_equal(corrected, seed)
        np.testing.assert_array_equal(field, np.zeros(3))
        self.assertTrue(report['clear'])

    def test_joint_contacts_preserve_the_body_beneath_a_thin_wheel_gap(self):
        route = self.module()
        self.assertTrue(hasattr(route, 'fit_contacts'), 'Body and wheel must be solved together')
        cube = np.array([[-.1,-.1,-.1],[.1,-.1,-.1],[.1,.1,-.1],[-.1,.1,-.1],
                         [-.1,-.1,.1],[.1,-.1,.1],[.1,.1,.1],[-.1,.1,.1]])
        cube[:, 1] -= .125
        outward = np.array([[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
                            [3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]])
        body = route.baker.SkinCollider(cube, outward[:, ::-1])
        wheel = route.baker.SteeringCollider({'origin':[0,0,0],
            'basis':np.eye(3).tolist(),'radius':.2,'tube':.012})
        seed = np.array([[-.24,0,-.1],[.24,0,-.1],[0,0,.24]])
        indices = np.array([[0,1,2]])
        solved, report = route.fit_contacts(seed, indices, body, wheel)
        samples = route.baker.surface_samples(solved, indices, .006).points(solved)
        body_distance, _ = body.signed_distances(samples)
        wheel_distance, _ = wheel.signed_distances(samples)
        self.assertGreaterEqual(float(body_distance.min()), .0014)
        self.assertGreaterEqual(float(wheel_distance.min()), .0029)
        self.assertLess(float(np.linalg.norm(solved-seed, axis=1).max()), .08)
        self.assertTrue(report['clear'])

    def test_waist_offset_does_not_flip_when_its_skin_triangle_inverts(self):
        route = self.module()
        self.assertTrue(hasattr(route, 'StableWaistBinding'), 'Waist attachment needs a stable anatomical frame')
        skin = np.array([[-1.,0,0],[1.,0,0],[0,1.,0]])
        cloth = np.array([[0,1./3,.06]])
        triangles = np.array([[0,2,1]])
        binding = route.StableWaistBinding(cloth, skin, triangles,
            np.array([True]), reference_basis=np.eye(3), anchor_indices=triangles,
            clearance=.012, prefit_skin=False)
        binding.current_basis = np.eye(3)
        original = binding.apply(skin, cloth)
        inverted = binding.apply(skin[[1,0,2]], cloth)
        np.testing.assert_allclose(inverted, original, atol=1e-7)

    def test_original_outer_skin_penetration_is_repaired_away_from_the_wheel(self):
        route = self.module()
        skin = np.array([[-.1,-.1,-.1],[.1,-.1,-.1],[.1,.1,-.1],[-.1,.1,-.1],
                         [-.1,-.1,.1],[.1,-.1,.1],[.1,.1,.1],[-.1,.1,.1]])
        outward = np.array([[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
                            [3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]])
        body = route.baker.SkinCollider(skin, outward[:, ::-1])
        wheel = route.baker.SteeringCollider({'origin':[0,1,0],
            'basis':np.eye(3).tolist(),'radius':.2,'tube':.012})
        seed = np.array([[-.04,.09,-.04],[.04,.09,-.04],[0,.09,.04]])
        solved, _ = route.fit_contacts(seed, np.array([[0,1,2]]), body, wheel)
        distance, _ = body.signed_distances(solved)
        self.assertGreaterEqual(float(distance.min()), .0017)
        self.assertLess(float(np.linalg.norm(solved-seed,axis=1).max()), .015)

    def test_measured_penetration_can_clear_a_side_face_beyond_the_old_cap(self):
        route = self.module()
        skin = np.array([[-.1,-.1,-.1],[.1,-.1,-.1],[.1,.1,-.1],[-.1,.1,-.1],
                         [-.1,-.1,.1],[.1,-.1,.1],[.1,.1,.1],[-.1,.1,.1]])
        outward = np.array([[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
                            [3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]])
        body = route.baker.SkinCollider(skin, outward[:, ::-1])
        wheel = route.baker.SteeringCollider({'origin':[0,1,0],
            'basis':np.eye(3).tolist(),'radius':.2,'tube':.012})
        # A 28mm embedded side sheet needs 29.8mm of correction. Clamping it
        # to25mm leaves visible skin; reaching the actual surface adds no bulk.
        seed = np.array([[.072,-.03,-.03],[.072,.03,-.03],[.072,0,.03]])
        solved, report = route.fit_contacts(seed, np.array([[0,1,2]]), body, wheel)
        distance, _ = body.signed_distances(solved)
        self.assertGreaterEqual(float(distance.min()), .0017)
        self.assertLess(float(np.linalg.norm(solved-seed,axis=1).max()), .032)
        self.assertTrue(report['clear'])

    def test_visible_outer_material_cannot_be_classified_hidden_by_depth(self):
        route = self.module()
        skin = np.array([[-.1,-.1,-.1],[.1,-.1,-.1],[.1,.1,-.1],[-.1,.1,-.1],
                         [-.1,-.1,.1],[.1,-.1,.1],[.1,.1,.1],[-.1,.1,.1]])
        outward = np.array([[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
                            [3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]])
        body = route.baker.SkinCollider(skin, outward[:, ::-1])
        wheel = route.baker.SteeringCollider({'origin':[0,1,0],
            'basis':np.eye(3).tolist(),'radius':.2,'tube':.012})
        seed = np.array([[.06,-.03,-.03],[.06,.03,-.03],[.06,0,.03]])
        solved, _ = route.fit_contacts(seed, np.array([[0,1,2]]), body, wheel)
        distance, _ = body.signed_distances(solved)
        self.assertGreaterEqual(float(distance.min()), .0017)
        self.assertLess(float(np.linalg.norm(solved-seed,axis=1).max()), .044)

    def test_free_hem_smoothing_is_bounded_and_keeps_waist_and_endpoints_exact(self):
        route = self.module()
        self.assertTrue(hasattr(route, 'smooth_free_hem'), 'Free hem needs bounded temporal conditioning')
        points = np.zeros((7, 2, 3))
        points[:, 1, 0] = [0., .01, .08, .09, .10, .11, .12]
        points[:, 0, 1] = [1., 1.01, 1., 1.01, 1., 1.01, 1.]
        corrected = route.smooth_free_hem(points, np.array([.01, .35]))
        np.testing.assert_array_equal(corrected[:, 0], points[:, 0])
        np.testing.assert_array_equal(corrected[[0,-1]], points[[0,-1]])
        self.assertLessEqual(float(np.linalg.norm(corrected-points,axis=2).max()), .01200001)
        self.assertLess(float(np.linalg.norm(np.diff(corrected[:,1],axis=0),axis=1).max()), .05)

    def test_lap_contact_inside_face_lifts_only_supported_material(self):
        from mathutils.bvhtree import BVHTree
        route = self.module()
        skin = [[-.025, .02, -.025], [-.025, .02, .025],
                [.025, .02, .025], [.025, .02, -.025]]
        surface = BVHTree.FromPolygons(skin, [[0, 1, 2], [0, 2, 3]], all_triangles=True)
        cloth = np.array([[-.1, 0., -.1], [.1, 0., -.1], [0., 0., .1],
                          [.2, 0., -.1], [.3, 0., -.1], [.25, 0., .1]])
        faces = np.array([[0, 1, 2], [3, 4, 5]])
        up = np.tile([0., 1., 0.], (6, 1))
        fitted = route.support_lap(cloth, faces, up, np.zeros(6), surface)
        np.testing.assert_allclose(fitted[:3, 1], .023, atol=.0001)
        np.testing.assert_array_equal(fitted[3:], cloth[3:])
        np.testing.assert_array_equal(fitted[:, [0, 2]], cloth[:, [0, 2]])

    def test_transfer_does_not_snap_when_thigh_support_changes(self):
        route = self.module()
        lifts = np.zeros((35, 2))
        lifts[10:23, 0] = .075
        lifts[17, 1] = .15
        settled = route.settle_lap_lift(lifts)
        np.testing.assert_allclose(settled[10:23, 0], .075)
        np.testing.assert_array_equal(settled[:, 1], 0.)
        self.assertLessEqual(np.abs(np.diff(settled, axis=0)).max(), .008001)

    def test_embedded_wrap_keeps_one_material_side_across_the_body(self):
        import inspect
        route = self.module()
        self.assertIn('support_directions', inspect.signature(route.fit_contacts).parameters)
        skin = np.array([[-.1,-.1,-.1],[.1,-.1,-.1],[.1,.1,-.1],[-.1,.1,-.1],
                         [-.1,-.1,.1],[.1,-.1,.1],[.1,.1,.1],[-.1,.1,.1]])
        outward = np.array([[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
                            [3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]])
        body = route.baker.SkinCollider(skin, outward[:, ::-1])
        wheel = route.baker.SteeringCollider({'origin':[0,1,0],
            'basis':np.eye(3).tolist(),'radius':.2,'tube':.012})
        seed = np.array([[-.03,-.03,-.02],[.03,-.03,-.01],[0,.03,.005]])
        fitted, _ = route.fit_contacts(seed, np.array([[0,1,2]]), body, wheel,
            support_directions=np.tile([0.,0.,1.], (3,1)))
        self.assertTrue(np.all(fitted[:,2] >= .1017))
        distance, _ = body.signed_distances(fitted)
        self.assertGreaterEqual(float(distance.min()), .0017)
        self.assertLess(float(distance.max()), .003)


if __name__ == '__main__':
    unittest.main(argv=[sys.argv[0]])
