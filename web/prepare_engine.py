"""Let the virtual filesystem take ownership of the completed, immutable game pack."""
from pathlib import Path


def prepare_engine(output: Path):
    source = output / "index.js"
    code = source.read_text()
    original = 'FS.writeFile(path,new Uint8Array(buffer))'
    updated = 'FS.writeFile(path,new Uint8Array(buffer),{canOwn:path==="/index.pck" && buffer instanceof ArrayBuffer})'
    if code.count(original) != 1:
        raise RuntimeError("Review the Godot web template filesystem API before publishing")
    source.write_text(code.replace(original, updated))
