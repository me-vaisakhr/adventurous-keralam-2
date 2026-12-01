#!/bin/zsh
set -eu
cd "${0:A:h}"
exec /Applications/Godot.app/Contents/MacOS/Godot --path "$PWD" --log-file /tmp/adventurous-keralam.log res://adventure/adventure.tscn "$@"
