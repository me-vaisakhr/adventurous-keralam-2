#!/bin/zsh
set -eu
game_dir="${0:A:h}"
voxel_engine="${KERALAM_VOXEL_GODOT:-}"
if [[ -z "$voxel_engine" ]]; then
  for candidate in "$game_dir/Voxel Tools.app/Contents/MacOS/Godot" "/Applications/Godot Voxel Tools.app/Contents/MacOS/Godot" "/tmp/ak-voxel-tool/macos_editor.app/Contents/MacOS/Godot"; do
    if [[ -x "$candidate" ]]; then voxel_engine="$candidate"; break; fi
  done
fi
if [[ ! -x "$voxel_engine" ]]; then
  print 'Select the Godot 4.7.2 + Voxel Tools 1.7 executable with KERALAM_VOXEL_GODOT, or install its app as /Applications/Godot Voxel Tools.app.'
  exit 1
fi
exec "$voxel_engine" --path "$game_dir" --log-file /tmp/keralam-drainage-pilot.log res://adventure/adventure.tscn -- --estate-pilot --estate-voxel "$@"
