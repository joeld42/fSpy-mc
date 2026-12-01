#!/bin/sh
# Imports the test projects in Blender (no UI) and checks the result.
# Set BLENDER to the Blender executable, e.g.
#   BLENDER=/Applications/Blender.app/Contents/MacOS/Blender ./run_blender_tests.sh
set -e
cd "$(dirname "$0")"
BLENDER="${BLENDER:-blender}"
for project in test_data/shifted_landscape.fspy test_data/shifted_portrait.fspy test_data/multi_image.fspy ../assets/electron/example.fspy; do
  "$BLENDER" -b --factory-startup --python-exit-code 1 --python tests/blender_import_test.py -- "$project" 2>&1 \
    | grep -v -e '^Blender ' -e '^Read ' -e '^$' -e 'color management' -e '^Warning: .*\.blend'
done
