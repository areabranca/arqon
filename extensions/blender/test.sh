#!/usr/bin/env bash
set -euo pipefail
export BLENDER_USER_RESOURCES="$(mktemp -d)"
trap 'rm -rf "$BLENDER_USER_RESOURCES"' EXIT
file="$PWD/dist/blender/$(node -p "require('./dist/blender/blender.json').file")"
blender -b -t 2 --command extension validate "$file"
blender -b -t 2 --command extension install-file -r user_default -e "$file"
blender -b -t 2 --python-exit-code 1 -P extensions/blender/test.py
