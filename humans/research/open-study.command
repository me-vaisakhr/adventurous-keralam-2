#!/bin/zsh
study_dir=${0:A:h}
project_dir=${study_dir:h:h}
exec /opt/homebrew/bin/godot --path "$project_dir" --log-file "$study_dir/review/study-runtime.log" "$study_dir/study.tscn"
