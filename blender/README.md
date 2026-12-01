# fSpy importer for Blender

A Blender add-on that imports fSpy projects: a camera for each image (with the image as its background), and an empty for each marker.

Based on the official [fSpy-Blender](https://github.com/stuffmatic/fSpy-Blender) importer (commit `eec40b0`), updated for Blender 4.2+ (tested with 5.2) and for multi-image projects.

## Installing

Build the extension zip:

```
cd blender
python3 build.py
```

Then in Blender: Edit > Preferences > Get Extensions > ⌄ (top right) > Install from Disk, and pick `blender/dist/fspy_importer-<version>.zip`.

## Importing

File > Import > fSpy (.fspy), or drag a `.fspy` file onto the 3D viewport. The import creates a collection named after the project file, with:

* **A camera for each image**, named after the image file, with the image as its background image (packed into the .blend). With several images, the cameras are positioned in one shared world coordinate system, as aligned by fSpy. Images fSpy could not solve are skipped with a warning, and cameras fSpy could not align with the others get a warning.
* **An empty for each marker** at its 3D position, named after the marker and colored like it in fSpy (visible with Object color shading). The origin is the world origin and gets no empty. Markers without a 3D position (placed in fewer than two aligned images) are skipped with a warning.

The scene camera and render resolution are set from the image that was being edited in fSpy. A scene has one render resolution, so if the images have different sizes, use View > Cameras > Use fSpy Camera Resolution after switching cameras.

With *Update existing import* checked (the default), importing a project again updates the cameras, background images and empties from the earlier import instead of creating new ones, even if they were renamed.

The scene units are set from the project's reference distance unit.

## Tests

Reading project files, with plain Python:

```
cd blender
python3 -m unittest discover tests
```

Importing in Blender (no UI). Each point placed in fSpy must project through the imported camera to where it was placed in the image:

```
BLENDER=/path/to/Blender ./run_blender_tests.sh
```

To check a project of your own (prints the errors without failing, since hand-placed markers never line up exactly):

```
/path/to/Blender -b --factory-startup --python tests/blender_import_test.py -- my_project.fspy --report-only
```

`test_data/multi_image.fspy` was made with fSpy: the same photo twice, with markers placed at the same positions in both, so everything lines up exactly.
