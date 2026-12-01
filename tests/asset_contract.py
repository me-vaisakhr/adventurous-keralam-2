import json,struct,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def glb():
    with (ROOT/'assets/monsoon-jeep.glb').open('rb') as f:
        assert f.read(4)==b'glTF';f.read(8);n,_=struct.unpack('<II',f.read(8));return json.loads(f.read(n))
class AssetContract(unittest.TestCase):
    def test_articulated_parts_and_service_detail_exist(self):
        data=glb();nodes={n['name']:n for n in data['nodes']}
        required=['body','bonnet','door_left','door_right','tailgate','windscreen','steering_wheel','gear_lever','transfer_lever','ignition_key','front_axle','rear_axle','steer_left','steer_right','front_left_wheel','front_right_wheel','rear_left_wheel','rear_right_wheel','canvas_roof','curtain_left','curtain_right','curtain_rear','curtain_roll_left','curtain_roll_right','curtain_roll_rear','engine_assembly','radiator','battery','battery_positive','battery_negative','starter_motor','alternator','fan','front_prop','rear_prop','gearbox','transfer_case','fuel_tank','wiring_loom','speedometer_dial','windscreen_frame','fuel_filler','fuel_cap','exhaust_tip','grab_rail_mount_left_front','grab_rail_mount_left_rear','grab_rail_mount_right_front','grab_rail_mount_right_rear']
        self.assertFalse(set(required)-set(nodes),'Missing mechanical/articulation nodes')
        for name in ['bonnet','door_left','door_right','tailgate']:
            self.assertIn('open',nodes[name].get('extras',{}),name)
        self.assertGreater(len(data['meshes']),100)
        self.assertGreater(len(data['materials']),12)
    def test_units_and_axle_pivots(self):
        nodes={n['name']:n for n in glb()['nodes']}
        front=nodes['front_axle']['translation'];rear=nodes['rear_axle']['translation']
        self.assertAlmostEqual(abs(front[2]-rear[2]),2.3114,places=3)
        self.assertAlmostEqual(front[1],.367,places=3)
    def test_authoring_manifest(self):
        report=json.loads((ROOT/'assets/asset-report.json').read_text())
        self.assertEqual(report['source'],'authored from scratch')
        self.assertTrue(report['assembly_checks']['engine_wiring_inside_bay'])
        self.assertTrue(report['assembly_checks']['bounded_frame_curves'])
        self.assertEqual(report['assembly_checks']['grab_rail_mounts'],4)
        self.assertEqual(report['assembly_checks']['grille_openings'],9)
        self.assertEqual(report['assembly_checks']['exhaust_exit'],'right side ahead of rear wheel')
        self.assertGreater(report['vertices'],20000)
        self.assertLess(report['triangles'],1000000)
        self.assertLess(report['runtime_triangles'],750000)
if __name__=='__main__':unittest.main()
