"""Native solver regressions: Blender --background --python-exit-code 1 --python FILE."""
import unittest
import importlib.util
from pathlib import Path
import sys
import bpy
import numpy as np


def reset_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    scene.frame_set(1)
    scene.frame_end = 40
    scene.render.fps = 60
    scene.gravity = (0, 0, -9.81)
    return scene


def mesh_object(name, vertices, triangles):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.asarray(vertices).tolist(), [], np.asarray(triangles).tolist())
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def set_linear(action):
    curves = list(getattr(action, 'fcurves', []))
    for layer in getattr(action, 'layers', []):
        for strip in layer.strips:
            for bag in getattr(strip, 'channelbags', []):
                curves.extend(bag.fcurves)
    for curve in curves:
        for key in curve.keyframe_points:
            key.interpolation = 'LINEAR'


def morphs(obj, positions):
    obj.shape_key_add(name='Basis')
    for i in range(1, len(positions)):
        key = obj.shape_key_add(name=f'pose_{i}')
        key.data.foreach_set('co', np.asarray(positions[i], dtype=np.float32).ravel())
        for frame, value in [(i, 0.), (i+1, 1.), (i+2, 0.)]:
            key.value = value
            key.keyframe_insert(data_path='value', frame=frame)
    set_linear(obj.data.shape_keys.animation_data.action)


def cube(split=False, animated=False):
    vertices = np.array([[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
                         [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]], dtype=float)*.1
    triangles = np.array([[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
                          [3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]])
    if split:
        vertices = vertices[triangles].reshape(-1, 3)
        triangles = np.arange(len(vertices)).reshape(-1, 3)
    obj = mesh_object('Closed collision cube', vertices, triangles)
    if animated:
        morphs(obj, np.stack([vertices+[0,0,.2*f/39] for f in range(40)]))
    obj.modifiers.new('Exact body collision', 'COLLISION')
    obj.collision.thickness_outer = .0015
    return obj


def sheet(pins=False):
    n = 9
    vertices = np.array([[x,y,.3] for x in np.linspace(-.06,.06,n)
                         for y in np.linspace(-.06,.06,n)])
    triangles = []
    for i in range(n-1):
        for j in range(n-1):
            a = i*n+j
            triangles.extend([[a,a+n,a+n+1],[a,a+n+1,a+1]])
    obj = mesh_object('Cloth sheet', vertices, triangles)
    group = None
    if pins:
        group = obj.vertex_groups.new(name='Waist')
        group.add(list(range(n)), 1., 'REPLACE')
        positions = np.tile(vertices, (40, 1, 1))
        for f in range(40):
            positions[f, :n, 0] += .1*f/39
        morphs(obj, positions)
    modifier = obj.modifiers.new('Cotton cloth', 'CLOTH')
    modifier.settings.quality = 10
    modifier.settings.mass = .18
    modifier.settings.tension_stiffness = 35
    modifier.settings.compression_stiffness = 35
    modifier.settings.shear_stiffness = 20
    modifier.settings.bending_stiffness = .25
    if pins:
        modifier.settings.vertex_group_mass = group.name
        modifier.settings.pin_stiffness = 1.
        modifier.settings.use_dynamic_mesh = False
    modifier.collision_settings.use_collision = True
    modifier.collision_settings.collision_quality = 6
    modifier.collision_settings.distance_min = .004
    modifier.point_cache.frame_start = 1
    modifier.point_cache.frame_end = 40
    return obj, vertices


def run(scene, obj):
    for frame in range(1, 41):
        scene.frame_set(frame)
        evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = evaluated.to_mesh()
        coordinates = np.empty((len(mesh.vertices), 3), dtype=np.float32)
        mesh.vertices.foreach_get('co', coordinates.ravel())
        evaluated.to_mesh_clear()
    return coordinates


class NativeClothTests(unittest.TestCase):
    def test_jeep_cabin_bounds_and_loaded_cushion_proxy(self):
        source = Path(__file__).resolve().parents[1]/'bake_supported_cloth.py'
        spec = importlib.util.spec_from_file_location('cabin_supported_cloth',source)
        baker = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = baker
        spec.loader.exec_module(baker)
        self.assertTrue(hasattr(baker,'add_jeep_cabin_colliders'))
        reset_scene()
        asset = Path(__file__).resolve().parents[3]/'assets'/'monsoon-jeep.glb'
        colliders = baker.add_jeep_cabin_colliders(asset,seat_compression=.035)
        cushion = colliders['seat_cushion_driver']
        self.assertAlmostEqual(cushion['center'][0],.37,places=3)
        self.assertAlmostEqual(cushion['source_max'][2],.915,places=3)
        self.assertAlmostEqual(cushion['max'][2],.880,places=3)
        self.assertAlmostEqual(colliders['tub_floor']['min'][2],.6025,places=3)
        self.assertTrue(cushion['object'].collision.use)

    def test_person_root_motion_preserves_free_fabric_input_and_moves_waist_pins(self):
        source = Path(__file__).resolve().parents[1]/'bake_supported_cloth.py'
        spec = importlib.util.spec_from_file_location('native_supported_cloth', source)
        baker = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = baker
        spec.loader.exec_module(baker)
        self.assertTrue(hasattr(baker, 'build_blender_cloth_scene'))
        n = 9
        rest = np.array([[x,.3,z] for x in np.linspace(-.06,.06,n)
                         for z in np.linspace(-.06,.06,n)])
        triangles = []
        for i in range(n-1):
            for j in range(n-1):
                a = i*n+j
                triangles.extend([[a,a+n,a+n+1],[a,a+n+1,a+1]])
        body = np.array([[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
                         [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],dtype=float)*.1
        faces = np.array([[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
                          [3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]])[:,::-1]
        roots = np.tile(np.concatenate([np.eye(3).T.ravel(),np.zeros(3)]),(40,1))
        roots[:,9] = np.linspace(0,.1,40)
        targets = np.tile(rest,(40,1,1))
        targets[:,:n,0] += np.linspace(0,.1,40)[:,None]
        weight = np.zeros(n*n)
        weight[:n] = 1.
        simulation = baker.build_blender_cloth_scene(rest, np.asarray(triangles),
            np.tile(body,(40,1,1)), faces, targets, weight, roots)
        cloth = simulation['cloth']
        free_input = np.array([tuple(v.co) for v in cloth.data.shape_keys.key_blocks['pose_039'].data])
        expected = np.column_stack([rest[:,0],-rest[:,2],rest[:,1]])
        np.testing.assert_allclose(free_input[n:],expected[n:],atol=1e-7)
        for frame in range(40):
            result = baker.evaluate_blender_cloth(simulation, frame)
        np.testing.assert_allclose(result[:n],rest[:n]+[.1,0,0],atol=1e-5)

    def test_falling_sheet_stays_above_welded_and_split_closed_cube(self):
        for split in (False, True):
            scene = reset_scene()
            cube(split=split)
            cloth, _ = sheet()
            positions = run(scene, cloth)
            self.assertGreaterEqual(float(positions[:, 2].min()), .103)
            self.assertLess(float(positions[:, 2].max()), .12)

    def test_animated_shape_key_collision_lifts_the_sheet(self):
        scene = reset_scene()
        cube(animated=True)
        cloth, _ = sheet()
        positions = run(scene, cloth)
        self.assertGreaterEqual(float(positions[:, 2].min()), .303)
        self.assertLess(float(positions[:, 2].max()), .33)

    def test_pin_shape_keys_follow_the_animated_waist(self):
        scene = reset_scene()
        cloth, initial = sheet(pins=True)
        positions = run(scene, cloth)
        np.testing.assert_allclose(positions[:9], initial[:9]+[.1,0,0], atol=1e-5)


if __name__ == '__main__':
    result = unittest.main(argv=['native_cloth'], exit=False).result
    if not result.wasSuccessful():
        raise AssertionError('Native Blender cloth regression failed')
