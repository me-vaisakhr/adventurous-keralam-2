"""Run one depot test with explicitly selected built-in Godot physics servers."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

parser=argparse.ArgumentParser()
parser.add_argument("project", type=Path)
parser.add_argument("--output", type=Path, default=Path.cwd())
parser.add_argument("--drive", action="store_true", help="Open the separately drivable native Jolt chassis")
parser.add_argument("--godot", default="/Applications/Godot.app/Contents/MacOS/Godot")
args=parser.parse_args()
source=args.project.resolve() / "adventure/physics_pilot"
out=args.output.resolve()
out.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(prefix="keralam-courtyard-") as tmp:
    root=Path(tmp)
    shutil.copytree(source,root/"adventure/physics_pilot")
    fixture=root/"loaded-bridge-fixture.json"
    subprocess.run(["node",str(source/"bridge_fixture.mjs"),str(fixture)],check=True)
    failures=[]
    trials = [("Jolt Physics","native-chassis")] if args.drive else [("GodotPhysics3D","props"),("Jolt Physics","props"),("Jolt Physics","native-chassis")]
    for backend,scenario in trials:
        label=("jolt" if backend=="Jolt Physics" else "godot-physics")+"-"+scenario
        config=f'''config_version=5
[application]
config/name="Estate physics comparison"
run/main_scene="res://adventure/physics_pilot/pilot.tscn"
[physics]
3d/physics_engine="{backend}"
'''
        (root/"project.godot").write_text(config)
        report=out/(label+".json")
        cli=[args.godot,"--path",str(root),"--verbose","--log-file",str(out/(label+".log")), "res://adventure/physics_pilot/pilot.tscn"]
        cli.extend(["--","--drive"] if args.drive else ["--headless","--quit-after","2400","--"])
        if scenario=="native-chassis":
            cli.append("--native-chassis")
        with (out/(label+"-stdout.log")).open("w") as stream:
            run=subprocess.run(cli,env={**os.environ,"AK_PHYSICS_FIXTURE":str(fixture),"AK_PHYSICS_REPORT":str(report),"AK_PHYSICS_CHECKPOINT":str(root/"chassis-save.json"),"AK_PHYSICS_JEEP_ASSET":str(args.project.resolve()/"assets/monsoon-jeep.glb")},
                               stdout=stream,stderr=subprocess.STDOUT,timeout=None if args.drive else 90)
        if args.drive:
            raise SystemExit(run.returncode)
        if not report.exists():
            failures.append(label+" missing report")
        else:
            data=json.loads(report.read_text())
            print(label, data,flush=True)
            if run.returncode or not data["pass"]:
                failures.append(label)
    if failures:
        raise SystemExit("Failed: "+", ".join(failures))
