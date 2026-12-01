#!/bin/zsh
set -eu
PROTOTYPE_DIR="${0:A:h}"
if [[ -x /Applications/Godot.app/Contents/MacOS/Godot ]]; then
  GODOT_BIN=/Applications/Godot.app/Contents/MacOS/Godot
elif command -v godot >/dev/null 2>&1; then
  GODOT_BIN=$(command -v godot)
else
  print 'Godot 4 is required. Open project.godot in Godot and press F6.'
  read '?Press Enter to close.'
  exit 1
fi
if [[ ! -d "$PROTOTYPE_DIR/.godot/imported" ]]; then
  "$GODOT_BIN" --headless --editor --path "$PROTOTYPE_DIR" --import --quit
fi
exec "$GODOT_BIN" --path "$PROTOTYPE_DIR"
