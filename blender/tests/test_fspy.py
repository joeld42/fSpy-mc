"""
Tests for reading fSpy project files (fspy_blender/fspy.py). Plain Python, no Blender:

    cd blender && python3 -m unittest discover tests
"""

import os
import shutil
import struct
import tempfile
import unittest

from fspy_blender import fspy

HERE = os.path.dirname(os.path.abspath(__file__))
TEST_DATA = os.path.join(HERE, '..', 'test_data')
# The example project bundled with the fSpy app (a large version 1 file)
APP_EXAMPLE = os.path.join(HERE, '..', '..', 'assets', 'electron', 'example.fspy')


def project_path(name):
    return os.path.join(TEST_DATA, name)


class TestVersion1(unittest.TestCase):
    def test_single_image_project(self):
        project = fspy.Project(project_path('shifted_landscape.fspy'))
        self.assertEqual(project.project_version, 1)
        self.assertEqual(len(project.images), 1)
        image = project.images[0]
        self.assertEqual(image.name, 'shifted_landscape')
        self.assertIsNone(image.alignment_status)
        self.assertEqual((image.camera_parameters.image_width, image.camera_parameters.image_height), (2592, 1728))
        self.assertGreater(len(image.image_data), 0)
        self.assertEqual(project.markers, [])
        self.assertIs(project.active_image, image)
        # The original single image API
        self.assertIs(project.camera_parameters, image.camera_parameters)

    def test_app_example(self):
        project = fspy.Project(APP_EXAMPLE)
        self.assertEqual(project.camera_parameters.image_width, 5184)

    def test_no_camera_parameters(self):
        with self.assertRaises(fspy.ParsingError):
            fspy.Project(project_path('no_camera_parameters.fspy'))


class TestVersion2(unittest.TestCase):
    def test_multi_image_project(self):
        project = fspy.Project(project_path('multi_image.fspy'))
        self.assertEqual(project.project_version, 2)
        self.assertEqual(project.reference_distance_unit, 'Meters')
        self.assertEqual([i.name for i in project.images], ['multi_image 1', 'landscape'])
        self.assertEqual([i.file_name for i in project.images], [None, 'landscape.jpg'])
        self.assertEqual([i.alignment_status for i in project.images], ['reference', 'aligned'])
        for image in project.images:
            self.assertIsNotNone(image.id)
            self.assertIsNotNone(image.camera_parameters)
            self.assertGreater(len(image.image_data), 1000)
        self.assertEqual(project.images[0].image_data, project.images[1].image_data)

    def test_markers(self):
        project = fspy.Project(project_path('multi_image.fspy'))
        markers = {m.name: m for m in project.markers}
        self.assertEqual(set(markers), {'Door corner', 'Lamp', 'Step', 'Only in one image'})
        for name in ['Door corner', 'Lamp', 'Step']:
            self.assertEqual(len(markers[name].world_position), 3)
            self.assertTrue(markers[name].color.startswith('#'))
        # Placed in only one image: no 3D position
        self.assertIsNone(markers['Only in one image'].world_position)

    def test_duplicate_file_names_get_unique_camera_names(self):
        path = self.copy_with_state_edit(lambda state: [i.update(fileName='same.jpg') for i in state['images']])
        project = fspy.Project(path)
        self.assertEqual([i.name for i in project.images], ['same', 'same (2)'])

    def test_unsolved_image(self):
        path = self.copy_with_state_edit(lambda state: state['images'][1].update(cameraParameters=None, alignmentStatus='unsolved'))
        project = fspy.Project(path)
        self.assertIsNone(project.images[1].camera_parameters)
        self.assertIsNotNone(project.images[0].camera_parameters)

    def test_truncated_file(self):
        path = os.path.join(self.tmp, 'truncated.fspy')
        with open(project_path('multi_image.fspy'), 'rb') as f:
            data = f.read()
        with open(path, 'wb') as f:
            f.write(data[:len(data) // 2])
        with self.assertRaises(fspy.ParsingError):
            fspy.Project(path)

    def setUp(self):
        self.tmp = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def copy_with_state_edit(self, edit):
        """A copy of multi_image.fspy with its JSON state changed by edit(state)"""
        import json
        with open(project_path('multi_image.fspy'), 'rb') as f:
            data = f.read()
        state_size = struct.unpack_from('<I', data, 8)[0]
        state = json.loads(data[16:16 + state_size])
        edit(state)
        new_state = json.dumps(state).encode('utf-8')
        header = data[:8] + struct.pack('<I', len(new_state)) + data[12:16]
        path = os.path.join(self.tmp, 'edited.fspy')
        with open(path, 'wb') as f:
            f.write(header + new_state + data[16 + state_size:])
        return path


class TestInvalidFiles(unittest.TestCase):
    def test_wrong_project_version(self):
        with self.assertRaises(fspy.ParsingError):
            fspy.Project(project_path('invalid_project_version.fspy'))

    def test_not_a_project(self):
        with self.assertRaises(fspy.ParsingError):
            fspy.Project(project_path('json_export.json'))


if __name__ == '__main__':
    unittest.main()
