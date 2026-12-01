#!/bin/zsh
set -eu
task_dir="${0:A:h}"
exec /opt/homebrew/bin/godot --path "$task_dir/../.." --log-file /tmp/monsoon-mundu-dressing-21.log res://humans/research/study.tscn -- --dressing --face --fold-demo --leg-demo
