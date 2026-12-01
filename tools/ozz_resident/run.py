"""Run the isolated resident playback lab with the shipped ARM64 adapter."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

kit = Path(__file__).resolve().parent
game = kit.parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--resident", type=Path, default=game/"humans/research/assets/transition-actor-face.glb")
parser.add_argument("--godot", default="/Applications/Godot.app/Contents/MacOS/Godot")
parser.add_argument("--output", type=Path, required=True)
parser.add_argument("--backend", choices=("suite","godot","ozz","sample","frozen"), default="suite")
parser.add_argument("--actors", type=int, choices=(1,25,100), default=100)
parser.add_argument("--project", type=Path, help="Use a project from build_pilot.py instead of preparing a fresh temporary one.")
options = parser.parse_args()
output = options.output.resolve()
output.mkdir(parents=True, exist_ok=True)

def godot(project, case, arguments):
    with (output/(case+".log")).open("w") as log:
        subprocess.run([options.godot, "--audio-driver", "Dummy", "--path", str(project), "--log-file",
                        str(output/(case+"-engine.log")), *map(str,arguments)],
                       stdout=log, stderr=subprocess.STDOUT, check=True, timeout=180)
    if "SCRIPT ERROR:" in (output/(case+".log")).read_text():
        raise RuntimeError(f"{case} reported a GDScript error")

def prepare(project):
    shutil.copytree(kit/"fixture", project, dirs_exist_ok=True)
    shutil.copytree(kit/"native", project/"bin")
    shutil.copytree(kit/"archives", project/"assets")
    subprocess.run([sys.executable, str(kit/"make_clips.py"), str(options.resident.resolve()),
                    str(project/"assets/resident.glb")], check=True)
    godot(project, "import", ["--headless", "--editor", "--import"])

with tempfile.TemporaryDirectory(prefix="keralam-ozz-") as temp:
    project = options.project.resolve() if options.project else Path(temp)
    if not options.project:
        prepare(project)
    if options.backend == "suite":
        for case in ("pose","handoff"):
            record = output/(case+".json")
            godot(project, case, ["--headless","--script",f"res://{case}.gd","--",record])
            data = json.loads(record.read_text())
            if case == "pose":
                assert set(data)=={"Idle","Walk","Turn","Carry"}
                assert all(c["joint_error_m"]<.005 and c["gaze_deg"]<.5 for c in data.values())
            else:
                assert data["same_socket"] and data["item_same_instance"]
                assert max(data["handoff_prop_jump_m"])<.003
                assert all(t["same_item"] for t in data["approach"]["transfers"])
                assert len(data["approach"]["transfers"])==2
                assert abs(data["recovered_phase_s"]-data["expected_phase_s"])<1e-5
    counts = [1,25,100] if options.backend=="suite" else [options.actors]
    modes = ["godot","ozz","frozen","sample"] if options.backend=="suite" else [options.backend]
    for count in counts:
        for mode in modes:
            case = f"{mode}-{count}"
            record = output/(case+".json")
            args = ["--resolution","960x540","--disable-vsync","--script","res://population.gd",
                    "--",count,mode,record]
            if count==100 and mode in ("godot","ozz"):
                args.append(output/(case+".png"))
            godot(project, case, args)
            data = json.loads(record.read_text())
            assert data["centers_inside_frustum"]==count and data["samples"]==90
            assert data["renderer"]=="metal" and data["draw_calls"]["median"]>0
            print(case, data["direct_animation_ms"]["p95"], "ms animation p95", flush=True)
