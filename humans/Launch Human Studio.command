#!/bin/zsh
cd "$(dirname "$0")/.."
exec /opt/homebrew/bin/godot --path "$PWD" --log-file "$PWD/humans/studio.log" res://humans/studio.tscn
