#!/bin/zsh
set -eu
task_dir="${0:A:h}"
exec /opt/homebrew/bin/godot --path "$task_dir/../.." --log-file /tmp/monsoon-contact-preview.log res://humans/research/study.tscn -- --transitions --contact-cloth
