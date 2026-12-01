"""Build the ARM64 macOS Ozz fixture from pinned, already-extracted upstream source."""
import argparse
from pathlib import Path
import shutil
import subprocess
import sys

parser = argparse.ArgumentParser(description=__doc__)
for name in ("ozz", "godot-cpp", "resident", "output"):
    parser.add_argument("--" + name, required=True, type=Path)
parser.add_argument("--cmake", default="cmake")
parser.add_argument("--godot", default="/Applications/Godot.app/Contents/MacOS/Godot")
args = parser.parse_args()
source = Path(__file__).resolve().parent
ozz, bindings, output = (p.resolve() for p in (args.ozz, args.godot_cpp, args.output))
project = output / "project"
for folder in (project / "assets", project / "bin"):
    folder.mkdir(parents=True, exist_ok=True)

def run(command, cwd=None):
    subprocess.run([str(part) for part in command], check=True, cwd=cwd)

compile_bindings = output / "bindings"
compile_ozz = output / "ozz"
run([args.cmake, "-S", ozz, "-B", compile_ozz, "-DCMAKE_BUILD_TYPE=Release", "-Dozz_build_samples=OFF",
     "-Dozz_build_howtos=OFF", "-Dozz_build_tests=OFF", "-Dozz_build_data=OFF", "-Dozz_build_fbx=OFF"])
run([args.cmake, "--build", compile_ozz, "--target", "gltf2ozz", "-j", "4"])
run([args.cmake, "-S", bindings, "-B", compile_bindings, "-DCMAKE_BUILD_TYPE=Release",
     "-DGODOTCPP_TARGET=template_release", "-DGODOTCPP_BUILD_PROFILE=" + str(source / "profile.json")])
run([args.cmake, "--build", compile_bindings, "-j", "4"])
cpp = compile_bindings / "bin/libgodot-cpp.macos.template_release.arm64.a"
run(["clang++", "-std=c++17", "-O3", "-fPIC", "-fvisibility=hidden", "-DGDEXTENSION",
     "-DMACOS_ENABLED", "-DTHREADS_ENABLED", "-DUNIX_ENABLED", "-I" + str(bindings/"include"),
     "-I" + str(compile_bindings/"gen/include"), "-I" + str(bindings/"gdextension"), "-I" + str(ozz/"include"),
     source/"resident_adapter.cpp", "-dynamiclib", "-o", project/"bin/libkerala_ozz.dylib", cpp,
     compile_ozz/"src/animation/runtime/libozz_animation_r.a", compile_ozz/"src/base/libozz_base_r.a"])
for path in (source/"fixture").iterdir():
    if path.is_file():
        shutil.copy2(path, project/path.name)
run([sys.executable, source/"make_clips.py", args.resident.resolve(), project/"assets/resident.glb"])
run([compile_ozz/"src/animation/offline/gltf/gltf2ozz", "--file=resident.glb",
     "--config_file="+str(source/"resident-config.json")], cwd=project/"assets")
run([args.godot, "--headless", "--audio-driver", "Dummy", "--path", project, "--log-file",
     output/"import.log", "--editor", "--import"])
