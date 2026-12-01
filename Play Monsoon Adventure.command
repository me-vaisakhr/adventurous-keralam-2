#!/bin/zsh
set -eu
task_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
godot_bin=/opt/homebrew/bin/godot
if [[ ! -x "$godot_bin" ]]; then
  godot_bin="$(command -v godot)"
fi
exec "$godot_bin" --path "$task_dir" --log-file /tmp/monsoon-adventure.log res://adventure/adventure.tscn
