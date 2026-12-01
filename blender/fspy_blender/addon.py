# fSpy Blender importer
# Copyright (C) 2018 - Per Gantelius
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with this program.  If not, see <http://www.gnu.org/licenses/>.

import os
import statistics
import tempfile
import uuid

import bpy
import mathutils
from bpy.props import StringProperty, BoolProperty
from bpy.types import Operator, FileHandler
from bpy_extras.io_utils import ImportHelper

from . import fspy

# Custom properties identifying imported objects, so a re-import updates them
# even if they have been renamed
IMAGE_ID_PROPERTY = "fspy_image_id"
MARKER_ID_PROPERTY = "fspy_marker_id"
# Each camera's image size: the scene has one render resolution, so it's
# kept per camera (see FSPY_OT_use_camera_resolution)
IMAGE_SIZE_PROPERTY = "fspy_image_size"

# Blender length unit, its scale_length, and whether it's imperial, by fSpy
# reference distance unit
UNITS = {
    'Millimeters': ('MILLIMETERS', 0.001, False),
    'Centimeters': ('CENTIMETERS', 0.01, False),
    'Meters': ('METERS', 1.0, False),
    'Kilometers': ('KILOMETERS', 1000.0, False),
    'Inches': ('INCHES', 1.0 / 12.0, True),
    'Feet': ('FEET', 1.0, True),
    'Miles': ('MILES', 5280.0, True),
}


class ImportfSpyProject(Operator, ImportHelper):
    """Imports the cameras, background images and markers from an fSpy project file"""
    bl_idname = "fspy_blender.import_project"
    bl_label = "Import fSpy project file"
    bl_options = {'REGISTER', 'UNDO'}

    filename_ext = ".fspy"

    filter_glob: StringProperty(
        default="*.fspy",
        options={'HIDDEN'},
        maxlen=255
    )

    update_existing_camera: BoolProperty(
        name="Update existing import (if any)",
        description=(
            "If cameras, background images and markers from this project "
            "were imported before, update them instead of creating new objects"
        ),
        default=True
    )

    import_background_image: BoolProperty(
        name="Import background images",
        description="Set each image from the fSpy project as its camera's background image",
        default=True
    )

    import_markers: BoolProperty(
        name="Import markers",
        description="Create an empty at the 3D position of each marker in the project",
        default=True
    )

    def invoke(self, context, event):
        # Dropped on the 3D view (see FSPY_FH_import): import right away
        if self.filepath:
            return self.execute(context)
        return ImportHelper.invoke(self, context, event)

    def execute(self, context):
        try:
            project = fspy.Project(self.filepath)
        except fspy.ParsingError as e:
            self.report({'ERROR'}, 'fSpy import error: ' + str(e))
            return {'CANCELLED'}
        except OSError as e:
            self.report({'ERROR'}, 'fSpy import error: ' + str(e))
            return {'CANCELLED'}

        try:
            warnings = import_project(
                context,
                project,
                update_existing=self.update_existing_camera,
                set_background_images=self.import_background_image,
                create_markers=self.import_markers
            )
        except Exception as e:
            self.report({'ERROR'}, str(e))
            return {'CANCELLED'}

        for warning in warnings:
            self.report({'WARNING'}, warning)
        cameras = len([i for i in project.images if i.camera_parameters])
        markers = len([m for m in project.markers if m.world_position]) if self.import_markers else 0
        summary = "Imported '" + project.file_name + "': " + str(cameras) + (" camera" if cameras == 1 else " cameras")
        if markers > 0:
            summary += ", " + str(markers) + (" marker" if markers == 1 else " markers")
        self.report({'INFO'}, summary)
        return {'FINISHED'}


class FSPY_FH_import(FileHandler):
    """Import .fspy files dropped on the 3D view"""
    bl_idname = "FSPY_FH_import"
    bl_label = "fSpy project"
    bl_import_operator = ImportfSpyProject.bl_idname
    bl_file_extensions = ".fspy"

    @classmethod
    def poll_drop(cls, context):
        return context.area is not None and context.area.type == 'VIEW_3D'


class FSPY_OT_use_camera_resolution(Operator):
    """Set the render resolution to the size of the active camera's fSpy image"""
    bl_idname = "fspy_blender.use_camera_resolution"
    bl_label = "Use fSpy Camera Resolution"
    bl_options = {'REGISTER', 'UNDO'}

    @classmethod
    def poll(cls, context):
        camera = context.scene.camera
        return camera is not None and IMAGE_SIZE_PROPERTY in camera

    def execute(self, context):
        width, height = context.scene.camera[IMAGE_SIZE_PROPERTY]
        context.scene.render.resolution_x = int(width)
        context.scene.render.resolution_y = int(height)
        return {'FINISHED'}


def import_project(context, project, update_existing=True, set_background_images=True, create_markers=True):
    """
    Creates (or updates) a camera for each image of the project, and an empty
    for each solved marker, in a collection named after the project. Returns
    warnings for the user.
    """
    warnings = []
    scene = context.scene
    collection = project_collection(scene, project.name, update_existing)
    unit = UNITS.get(project.reference_distance_unit)
    # fSpy's imperial distances are in feet; Blender's are meters
    distance_scale = (1.0 / 3.2808399) if unit and unit[2] else 1.0

    cameras = {}
    for image in project.images:
        if image.camera_parameters is None:
            warnings.append("Image '" + image.name + "' was not imported: it has no camera parameters (fSpy could not solve it)")
            continue
        existing = find_object(collection, IMAGE_ID_PROPERTY, image.id, image.name) if update_existing else None
        camera = set_up_camera(collection, existing, image, distance_scale)
        cameras[image.name] = camera
        if set_background_images and image.image_data:
            set_background_image(camera, image, project, update_existing)
        if image.alignment_status == 'unaligned':
            warnings.append(
                "Camera '" + image.name + "' is not aligned with the other cameras in fSpy "
                "(it needs more shared markers). Its position may be off."
            )

    if create_markers:
        warnings += set_up_markers(collection, project, cameras.values(), distance_scale, update_existing)

    # Look through the camera of the image that was being edited in fSpy
    active = project.active_image
    active_camera = cameras.get(active.name) if active else None
    if active_camera is None and cameras:
        active_camera = next(iter(cameras.values()))
    if active_camera is not None:
        scene.camera = active_camera
        width, height = active_camera[IMAGE_SIZE_PROPERTY]
        scene.render.resolution_x = int(width)
        scene.render.resolution_y = int(height)
        scene.render.resolution_percentage = 100
        look_through_camera(context, active_camera)

    sizes = set(tuple(camera[IMAGE_SIZE_PROPERTY]) for camera in cameras.values())
    if len(sizes) > 1:
        warnings.append(
            "The images have different sizes, but a scene has one render resolution. "
            "When switching cameras, use View > Cameras > Use fSpy Camera Resolution."
        )

    set_units(scene, project)
    return warnings


def project_collection(scene, name, update_existing):
    """The collection for the project's objects, in the scene"""
    collection = bpy.data.collections.get(name) if update_existing else None
    if collection is None:
        collection = bpy.data.collections.new(name)
    if collection.name not in scene.collection.children and not is_in_scene(scene, collection):
        scene.collection.children.link(collection)
    return collection


def is_in_scene(scene, collection):
    return any(c == collection for c in scene.collection.children_recursive)


def find_object(collection, id_property, object_id, name):
    """An object from an earlier import: by its fSpy id, else by name"""
    for obj in collection.all_objects:
        if object_id is not None and obj.get(id_property) == object_id:
            return obj
    obj = collection.all_objects.get(name)
    return obj if obj is not None and obj.get(id_property, object_id) == object_id else None


def set_up_camera(collection, existing, image, distance_scale):
    """Creates or updates the camera of an image"""
    parameters = image.camera_parameters
    if existing is not None and existing.type == 'CAMERA':
        camera = existing
    else:
        camera = bpy.data.objects.new(image.name, bpy.data.cameras.new(image.name))
        collection.objects.link(camera)
    camera.name = image.name
    if image.id is not None:
        camera[IMAGE_ID_PROPERTY] = image.id
    camera[IMAGE_SIZE_PROPERTY] = (parameters.image_width, parameters.image_height)

    # Field of view. fSpy's "horizontal" field of view is across the image's
    # larger dimension, which is what Blender's AUTO sensor fit uses
    data = camera.data
    data.type = 'PERSP'
    data.sensor_fit = 'AUTO'
    data.lens_unit = 'FOV'
    data.angle = parameters.fov_horiz

    # Camera transform
    camera.matrix_world = mathutils.Matrix(parameters.camera_transform)
    camera.location *= distance_scale

    # Lens shift (principal point). Blender's shift is in units of the
    # image's larger dimension
    width = parameters.image_width
    height = parameters.image_height
    x_shift_scale = width / height if height > width else 1
    y_shift_scale = 1 if height > width else height / width
    pp = parameters.principal_point
    image_aspect = width / height
    if image_aspect <= 1:
        pp_rel = (0.5 * (pp[0] / image_aspect + 1), 0.5 * (-pp[1] + 1))
    else:
        pp_rel = (0.5 * (pp[0] + 1), 0.5 * (-pp[1] * image_aspect + 1))
    data.shift_x = x_shift_scale * (0.5 - pp_rel[0])
    data.shift_y = y_shift_scale * (-0.5 + pp_rel[1])

    # Make sure the scene is visible from far away cameras
    data.clip_end = max(data.clip_end, 10 * camera.location.length)
    return camera


def set_background_image(camera, image, project, update_existing):
    """Shows the image behind the camera's view"""
    camera.data.show_background_images = True
    background_images = camera.data.background_images
    image_name = image.file_name or (image.name + ".jpg")

    slot = None
    if update_existing:
        for existing in background_images:
            if existing.image and existing.image.get(IMAGE_ID_PROPERTY, existing.image.name) in (image.id, image_name):
                old = existing.image
                existing.image = None
                if old.users == 0:
                    bpy.data.images.remove(old)
                slot = existing
                break
    if slot is None:
        slot = background_images.new()
    slot.show_background_image = True

    # Write the image data to a temp file to load it, then pack it into the .blend
    tmp_path = os.path.join(bpy.app.tempdir or tempfile.gettempdir(), "fspy-temp-image-" + uuid.uuid4().hex)
    try:
        with open(tmp_path, 'wb') as tmp_file:
            tmp_file.write(image.image_data)
        img = bpy.data.images.load(tmp_path)
        img.name = image_name
        img.pack()
        img.filepath = ""
    finally:
        os.remove(tmp_path)
    if image.id is not None:
        img[IMAGE_ID_PROPERTY] = image.id
    slot.image = img


def set_up_markers(collection, project, cameras, distance_scale, update_existing):
    """Creates or updates an empty for each solved marker. Returns warnings"""
    warnings = []
    # Size the empties relative to how far the cameras are from the scene
    distances = [camera.location.length for camera in cameras]
    size = 0.03 * statistics.median(distances) if distances else 0.1

    for marker in project.markers:
        if marker.world_position is None:
            warnings.append(
                "Marker '" + marker.name + "' has no 3D position: in fSpy, place it in at least "
                "two images that are aligned with each other"
            )
            continue
        existing = find_object(collection, MARKER_ID_PROPERTY, marker.id, marker.name) if update_existing else None
        if existing is not None and existing.type == 'EMPTY':
            empty = existing
        else:
            empty = bpy.data.objects.new(marker.name, None)
            collection.objects.link(empty)
        empty.name = marker.name
        empty[MARKER_ID_PROPERTY] = marker.id
        empty.empty_display_type = 'PLAIN_AXES'
        empty.empty_display_size = size
        empty.location = mathutils.Vector(marker.world_position) * distance_scale
        empty.color = css_color(marker.color)
        empty.show_name = True
        empty.show_in_front = True
    return warnings


def css_color(color):
    """'#RRGGBB' to an RGBA tuple, for Object.color"""
    try:
        value = color.lstrip('#')
        return (int(value[0:2], 16) / 255, int(value[2:4], 16) / 255, int(value[4:6], 16) / 255, 1.0)
    except (ValueError, IndexError):
        return (1.0, 1.0, 1.0, 1.0)


def look_through_camera(context, camera):
    """Look through the camera in the first 3D view, if there is one"""
    screen = context.screen
    if screen is None:
        return
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.camera = camera
            space.region_3d.view_perspective = 'CAMERA'
            break


def set_units(scene, project):
    unit_settings = scene.unit_settings
    unit = UNITS.get(project.reference_distance_unit)
    if unit:
        blender_unit, scale_length, is_imperial = unit
        unit_settings.system = 'IMPERIAL' if is_imperial else 'METRIC'
        unit_settings.length_unit = blender_unit
        unit_settings.scale_length = scale_length
    else:
        unit_settings.system = 'NONE'
        unit_settings.scale_length = 1.0
