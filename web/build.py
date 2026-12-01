"""Build a single-threaded Pages export with Godot 4.7.2 on macOS."""
from prepare_engine import prepare_engine
import gzip
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "build/web"
OUT.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as temp:
    stage = Path(temp)
    for item in ROOT.iterdir():
        if item.name in {".git", "build", "web", "addons", "logs", "tools", "tests", "source", "docs"}:
            continue
        if item.name.endswith((".png", ".png.import")) or "progress" in item.name:
            continue
        subprocess.run(["cp", "-cR", item, stage / item.name], check=True)
    for path in ["assets/terrain/authoring", "adventure/tests", "adventure/review", "humans/research/review", "humans/research/source", "humans/tests", "humans/source", "adventure/source"]:
        shutil.rmtree(stage / path, ignore_errors=True)
    for file in (stage / "adventure").glob("*progress*.json"):
        file.unlink()
    for file in (stage / "humans").glob("*.png*"):
        file.unlink()
    (stage / ".godot/extension_list.cfg").unlink(missing_ok=True)
    project = stage / "project.godot"
    project.write_text(project.read_text().replace("res://main.tscn", "res://adventure/adventure.tscn").replace("forward_plus", "gl_compatibility").replace("Forward Plus", "GL Compatibility").replace('"res://addons/effekseer/plugin.cfg"', "").replace("res://logs/", "user://logs/"))
    # WebGL has a small shared uniform buffer. Use a stable plant age per
    # location while the normal simulation continues to scale each tree.
    for name in ["garden_flora", "village_plant"]:
        shader = stage / "scripts" / (name + ".gdshader")
        import re
        code = re.sub(r"instance uniform float maturity\s*=\s*\.5;", "varying flat float maturity;", shader.read_text())
        shader.write_text(code.replace("void vertex(){", "void vertex(){\n maturity=fract(dot(floor(MODEL_MATRIX[3].xz*10.0),vec2(.0371,.0137))+days/3650.0);"))
    scenery = stage / "scripts/scenery.gd"
    scenery.write_text(scenery.read_text().replace('placed.set_instance_shader_parameter("maturity",age)', '# WebGL derives maturity in the shader.'))
    assets = Path("humans/research/assets")
    filters = ["assets/*.json", "assets/*.bin", "adventure/assets/*.json", "adventure/assets/supported-cloth/*.f32", str(assets / "cloth-clips.json")]
    for motion in ["Standing", "Walk", "Jog", "Chair"]:
        for style in ["folded", "long"]:
            profile = assets / "wardrobe" / f"{motion}-{style}.json"
            filters.extend([str(profile), str(assets / json.loads((stage / profile).read_text())["file"])])
    (stage / "export_presets.cfg").write_text(f'''[preset.0]
name="Pages"
platform="Web"
runnable=true
custom_features="estate_showcase"
export_filter="all_resources"
include_filter="{','.join(filters)}"
exclude_filter="*progress*.json"
[preset.0.options]
variant/extensions_support=false
variant/thread_support=false
''')
    subprocess.run([os.environ.get("GODOT", "/Applications/Godot.app/Contents/MacOS/Godot"), "--headless", "--path", stage, "--export-release", "Pages", OUT / "index.html"], check=True)

prepare_engine(OUT)

for name in ["simulation", "bridge/assets", *["bridge/" + n for n in ["model", "water-depth", "terrain-chunks", "voxel-bank", "livestock-contact"]]]:
    source = ROOT / (("web/" + Path(name).name) if name in {"simulation", "bridge/assets"} else name)
    dest = (OUT / name).with_suffix(".js")
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(source.with_suffix(".mjs").read_text().replace("node:fs", "./assets.js").replace(".mjs\"", ".js\"").replace(".mjs'", ".js'"))
for path in ["assets/test-world.json", "assets/terrain/chunks.json", "assets/water-sections.json", "assets/bund-rise.bin"]:
    (OUT / path).parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / path, OUT / path)
pack = OUT / "index.pck"
parts = []
with pack.open("rb") as stream:
    while chunk := stream.read(16 * 1024 * 1024):
        part = f"pack-{len(parts):03}.gz"
        (OUT / part).write_bytes(gzip.compress(chunk, compresslevel=3, mtime=0))
        parts.append(part)
(OUT / "pack.json").write_text(json.dumps({"size": pack.stat().st_size, "parts": parts}))
pack.unlink()
shutil.copyfile(ROOT / "web/index.html", OUT / "index.html")
(OUT / ".nojekyll").touch()
