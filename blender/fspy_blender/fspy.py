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

"""
Reads fSpy project files. No Blender dependencies, so it can be unit tested
with plain Python. See project_file_format.md in the fSpy repository.

Version 1 files hold one image. Version 2 files hold several images, each
with its own camera, all positioned in one world coordinate system, plus
markers: points placed in several images, with solved 3D positions.
"""

import os
import json
import struct

FILE_ID = 2037412710  # "fspy" as a little endian uint32
HEADER_SIZE = 16


class ParsingError(Exception):
    pass


class CameraParameters:
    def __init__(self, json_dict):
        principal_point = json_dict["principalPoint"]
        self.principal_point = (principal_point["x"], principal_point["y"])
        # The field of view across the image's larger dimension (despite the name)
        self.fov_horiz = json_dict["horizontalFieldOfView"]
        self.camera_transform = json_dict["cameraTransform"]["rows"]
        self.image_width = json_dict["imageWidth"]
        self.image_height = json_dict["imageHeight"]


class ProjectImage:
    """One image of a project, and its camera"""

    def __init__(self, image_id, name, file_name, camera_parameters, image_data, alignment_status):
        self.id = image_id
        # A name for the image's camera: the image file name without its
        # extension, or "<project> <n>" if the file name isn't known
        self.name = name
        self.file_name = file_name
        # None if the image could not be solved
        self.camera_parameters = camera_parameters
        self.image_data = image_data
        # How the camera was positioned relative to the other images:
        # "reference", "aligned", "unaligned", "unsolved", or None (version 1 files)
        self.alignment_status = alignment_status


class Marker:
    """A point placed in several images of a project"""

    def __init__(self, marker_id, name, color, world_position):
        self.id = marker_id
        self.name = name
        # CSS color string, e.g. "#E040FB"
        self.color = color
        # (x, y, z) in the cameras' world coordinate system, or None if the
        # marker isn't placed in enough aligned images to be solved
        self.world_position = world_position


class Project:
    def __init__(self, project_path):
        self.file_name = os.path.basename(project_path)
        self.name = os.path.splitext(self.file_name)[0]

        with open(project_path, "rb") as project_file:
            data = project_file.read()

        if len(data) < HEADER_SIZE or struct.unpack_from('<I', data, 0)[0] != FILE_ID:
            raise ParsingError("Trying to import a file that is not an fSpy project")
        self.project_version, state_size, header_field = struct.unpack_from('<III', data, 4)
        if self.project_version not in (1, 2):
            raise ParsingError("Unsupported fSpy project file version " + str(self.project_version))

        try:
            state = json.loads(data[HEADER_SIZE:HEADER_SIZE + state_size].decode('utf-8'))
        except ValueError:
            raise ParsingError("The project data could not be read")
        offset = HEADER_SIZE + state_size

        if self.project_version == 1:
            self._read_version_1(state, data[offset:offset + header_field])
        else:
            self._read_version_2(state, data, offset, header_field)

        self.active_image = self.images[min(self.active_image_index, len(self.images) - 1)] if self.images else None

    def _read_version_1(self, state, image_data):
        if len(image_data) == 0:
            raise ParsingError("Trying to import an fSpy project with no image data")
        if state.get("cameraParameters") is None:
            raise ParsingError("Trying to import an fSpy project with no camera parameters")
        self.reference_distance_unit = state["calibrationSettingsBase"]["referenceDistanceUnit"]
        self.images = [ProjectImage(
            image_id=None,
            name=self.name,
            file_name=None,
            camera_parameters=CameraParameters(state["cameraParameters"]),
            image_data=image_data,
            alignment_status=None
        )]
        self.active_image_index = 0
        self.markers = []

    def _read_version_2(self, state, data, offset, image_count):
        # Image data: image_count entries of a uint32 size followed by the data
        image_blobs = []
        for _ in range(image_count):
            if offset + 4 > len(data):
                raise ParsingError("The project file is truncated")
            size = struct.unpack_from('<I', data, offset)[0]
            offset += 4
            if offset + size > len(data):
                raise ParsingError("The project file is truncated")
            image_blobs.append(data[offset:offset + size])
            offset += size

        saved_images = state.get("images", [])
        if len(saved_images) == 0:
            raise ParsingError("Trying to import an fSpy project with no images")
        self.reference_distance_unit = saved_images[0]["calibrationSettingsBase"]["referenceDistanceUnit"]
        self.active_image_index = state.get("activeImageIndex", 0)

        self.images = []
        used_names = set()
        for index, saved in enumerate(saved_images):
            file_name = saved.get("fileName")
            base = os.path.splitext(file_name)[0] if file_name else self.name + " " + str(index + 1)
            name = base
            n = 2
            while name in used_names:
                name = base + " (" + str(n) + ")"
                n += 1
            used_names.add(name)
            parameters = saved.get("cameraParameters")
            self.images.append(ProjectImage(
                image_id=saved.get("id"),
                name=name,
                file_name=file_name,
                camera_parameters=CameraParameters(parameters) if parameters else None,
                image_data=image_blobs[index] if index < len(image_blobs) else b"",
                alignment_status=saved.get("alignmentStatus")
            ))

        world_positions = state.get("markerWorldPositions") or {}
        self.markers = []
        for marker in state.get("markers") or []:
            position = world_positions.get(marker["id"])
            self.markers.append(Marker(
                marker_id=marker["id"],
                name=marker["name"],
                color=marker.get("color", "#FFFFFF"),
                world_position=tuple(position) if position else None
            ))

    # For the original single image importer API
    @property
    def camera_parameters(self):
        return self.active_image.camera_parameters

    @property
    def image_data(self):
        return self.active_image.image_data
