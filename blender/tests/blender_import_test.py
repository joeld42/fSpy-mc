"""
Imports fSpy projects in Blender, without a UI, and checks the result: each
point placed in fSpy (the origin, and markers with a 3D position) must
project through the imported Blender camera to where it was placed in the
image. That checks the camera position, rotation, field of view, lens shift
and aspect ratio together.

    blender -b --factory-startup --python-exit-code 1 \\
        --python tests/blender_import_test.py -- PROJECT.fspy [--report-only]

--report-only prints the errors without failing, for real projects whose
markers are placed by hand and so don't line up exactly.
run_blender_tests.sh runs this for the test projects.
"""

import json
import math
import os
import struct
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
import fspy_blender  # noqa: E402
from fspy_blender import fspy, addon  # noqa: E402

MAX_ERROR_PIXELS = 0.5

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
path = os.path.abspath(args[0])
report_only = '--report-only' in args
failures = []


def check(condition, message):
    if not condition:
        failures.append(message)
        print('  FAIL', message)


def placed_points(path):
    """For each image: (image id, [(label, world position, placed relative position)])"""
    with open(path, 'rb') as f:
        data = f.read()
    version, state_size = struct.unpack_from('<II', data, 4)
    state = json.loads(data[16:16 + state_size])
    if version == 1:
        return [(None, [('origin', (0, 0, 0), state['controlPointsStateBase']['origin'])])]
    world = state.get('markerWorldPositions') or {}
    names = {m['id']: m['name'] for m in state.get('markers') or []}
    result = []
    for image in state['images']:
        points = []
        if image.get('originIsPlaced', True):
            points.append(('origin', (0, 0, 0), image['controlPointsStateBase']['origin']))
        for marker_id, position in (image.get('markerPositions') or {}).items():
            if marker_id in world:
                points.append((names[marker_id], world[marker_id], position))
        result.append((image['id'], points))
    return result


fspy_blender.register()
scene = bpy.context.scene
project = fspy.Project(path)
print('Importing', project.file_name, '(version %d, %d images, %d markers)' % (
    project.project_version, len(project.images), len(project.markers)))

result = bpy.ops.fspy_blender.import_project(filepath=path)
check(result == {'FINISHED'}, 'import finished: ' + str(result))
collection = bpy.data.collections.get(project.name)
check(collection is not None, 'a collection named after the project')
cameras = [o for o in collection.all_objects if o.type == 'CAMERA']
empties = [o for o in collection.all_objects if o.type == 'EMPTY']

# Cameras and their images
solved = [i for i in project.images if i.camera_parameters]
check(len(cameras) == len(solved), '%d cameras for %d solved images' % (len(cameras), len(solved)))
for camera in cameras:
    background = [b for b in camera.data.background_images if b.show_background_image]
    check(len(background) == 1 and background[0].image is not None and background[0].image.packed_file is not None,
          camera.name + ' has its image as a packed background image')
check(scene.camera is not None and scene.camera.name == project.active_image.name, 'the active image\'s camera is the scene camera')
check((scene.render.resolution_x, scene.render.resolution_y) == tuple(scene.camera[addon.IMAGE_SIZE_PROPERTY]),
      'render resolution matches the active image')

# Markers
expected_markers = [m for m in project.markers if m.world_position]
check(sorted(e.name for e in empties) == sorted(m.name for m in expected_markers),
      'an empty for each solved marker: %s' % sorted(e.name for e in empties))
for marker in expected_markers:
    empty = collection.all_objects.get(marker.name)
    if empty:
        check(abs(empty.color[0] - addon.css_color(marker.color)[0]) < 1e-6, marker.name + ' has the marker color')

# Projection of placed points through the Blender cameras
camera_by_image = {c.get(addon.IMAGE_ID_PROPERTY): c for c in cameras}
all_errors = []
for image_id, points in placed_points(path):
    camera = camera_by_image.get(image_id) if image_id is not None else (cameras[0] if cameras else None)
    if camera is None:
        continue
    width, height = camera[addon.IMAGE_SIZE_PROPERTY]
    scene.render.resolution_x, scene.render.resolution_y = int(width), int(height)
    scale = 1 / 3.2808399 if addon.UNITS.get(project.reference_distance_unit, ('', 1, False))[2] else 1
    errors = []
    for label, world, placed in points:
        projected = world_to_camera_view(scene, camera, Vector(world) * scale)
        # world_to_camera_view: x right, y up from the bottom; fSpy: y down from the top
        error = math.hypot((projected.x - placed['x']) * width, ((1 - projected.y) - placed['y']) * height)
        errors.append((label, error))
        all_errors.append(error)
    print('  %-40s %s' % (camera.name, '  '.join('%s %.3f px' % e for e in errors)))
    if not report_only:
        for label, error in errors:
            check(error < MAX_ERROR_PIXELS, '%s: %s projects %.3f px from where it was placed' % (camera.name, label, error))
if all_errors:
    print('  rms error over all placed points: %.2f px' % math.sqrt(sum(e * e for e in all_errors) / len(all_errors)))

# Importing again updates the same objects
object_count = len(bpy.data.objects)
image_count = len(bpy.data.images)
bpy.ops.fspy_blender.import_project(filepath=path)
check(len(bpy.data.objects) == object_count, 're-import reuses objects (%d -> %d)' % (object_count, len(bpy.data.objects)))
check(len(bpy.data.images) == image_count, 're-import replaces images (%d -> %d)' % (image_count, len(bpy.data.images)))

if failures:
    raise AssertionError('%d checks failed for %s' % (len(failures), project.file_name))
print('  OK')
