# fSpy project file format

fSpy writes version 2 files, which can hold several images. It still reads version 1 (single image) files, which older versions of fSpy wrote.

In both versions, `uint32` is an unsigned 4 byte little endian integer, and the file starts with the same 16 byte header:

| Offset | Type | Field |
|---|---|---|
| 0 | 4 x `uint8` | `file_id`: `0x66 0x73 0x70 0x79` (`fspy` in ASCII) |
| 4 | `uint32` | `project_file_version`: `1` or `2` |
| 8 | `uint32` | `state_size`: the size in bytes of the project state JSON |
| 12 | `uint32` | Version 1: `image_size`, the size in bytes of the image data (may be 0)<br>Version 2: `image_count`, the number of images |

## Version 2

After the header:

* __Project state data__: `state_size` bytes of UTF-8 JSON, described below
* __Images__: `image_count` entries, each consisting of
  * `image_size` - `uint32`, the size in bytes of this image's data (may be 0 if the image data is missing)
  * `image_size` bytes of image data

The images are in the same order as the `images` array of the project state.

### Project state data

See `SavedProject` and `SavedImage` in [src/gui/io/saved-project.ts](src/gui/io/saved-project.ts) for the full definitions.

```js
{
  "activeImageIndex": 0,          // the image that was being edited
  "resultDisplaySettings": { },   // UI settings for the results panel
  "cameras": [                    // see CameraConfig in src/gui/types/camera-config.ts
    {
      "id": "7c41…",
      "name": "Canon 60D",
      "cameraData": { },          // sensor size / preset, same shape as in version 1
      "principalPointMode": "Default",  // "Default" | "Manual" | "FromThirdVanishingPoint"
      "principalPoint": { "x": 0.5, "y": 0.5 },  // relative image coordinates, for "Manual"
      "focalLengthMode": "FromExif",    // "FromExif" | "PerImage" | "Shared"
      "sharedFocalLength": 24,    // mm, used in "Shared" mode if it can't be estimated from the images
      "exifKey": "Google|Pixel 10 Pro|…" // cameras created from photos' EXIF: which camera and lens, or absent
    }
  ],
  "markers": [                    // points marking the same physical point in several images
    { "id": "c09d…", "name": "Door corner", "color": "#E040FB" }
  ],
  "markerWorldPositions": {       // solved 3D positions, world coordinates (same system as the cameras)
    "c09d…": [1.25, -0.4, 0.9]    // only markers placed in at least two aligned images
  },
  "images": [
    {
      "id": "1b0e…",              // stable unique id
      "cameraId": "7c41…",        // the image's camera, in "cameras"
      "fileName": "IMG_1234.jpg", // original file name, or null
      "markerPositions": {        // where markers are in this image; markers not placed in it are absent
        "c09d…": { "x": 0.42, "y": 0.61 }
      },
      "originIsPlaced": true,     // whether the origin (controlPointsStateBase.origin) is visible in this image
      "exif": {                   // camera information from the photo's EXIF, or null. Fields may be absent
        "make": "Google", "model": "Pixel 10 Pro", "lensModel": "Pixel 10 Pro back camera 2.02mm f/1.7",
        "focalLength": 2.02,      // mm
        "focalLengthIn35mmFilm": 12, // mm, 35 mm equivalent
        "orientation": 1          // EXIF orientation: 1 = upright
      },
      "alignmentStatus": "aligned", // how the camera was positioned, see below
      "imageWidth": 5184,         // pixels, or null if the image data is missing
      "imageHeight": 3456,
      "cameraParameters": { },    // the solved camera, or null if the image could not be solved
      // Calibration state, same shape as in version 1:
      "globalSettings": { },
      "calibrationSettingsBase": { },
      "calibrationSettings1VP": { },
      "calibrationSettings2VP": { },
      "controlPointsStateBase": { },
      "controlPointsState1VP": { },
      "controlPointsState2VP": { }
    }
  ]
}
```

Each image's settings are stored with its camera's settings merged in (`calibrationSettingsBase.cameraData`, the principal point mode and position, and the 1VP focal length), so an image can be read on its own without looking up its camera.

Focal length modes: `FromExif` uses each photo's EXIF focal length (its 35 mm equivalent if present, else the actual focal length with the camera's sensor size), falling back to solving from the vanishing point lines for photos without one; `PerImage` solves each image's focal length from its lines; `Shared` uses one focal length for all of the camera's images.

Marker positions, like all control point positions in the file, are relative image coordinates: `x` and `y` go from 0 to 1 across the image's width and height, with the origin at the top left corner.

`cameraParameters` has the same shape as in version 1.

### Camera positions and alignment

With more than one image, the cameras are positioned in one shared world coordinate system: the world origin is the origin point (the same physical point in every image it's placed in), and the scale comes from the reference distance of one (or more) images. Each camera's rotation comes from its own vanishing points; its position is solved from the origin and the markers shared with other images. `cameraParameters.cameraTransform` and `viewTransform` are in this shared system.

`alignmentStatus` says how each image's camera was positioned:

* `reference` - from its own origin and reference distance (these images set the scale). Without any reference distance in the project, the first image with the origin placed sets an arbitrary scale, like fSpy does for a single image
* `aligned` - from points shared with other aligned images
* `unaligned` - not enough shared points. The camera is positioned as if the image were on its own: relative to its origin, assumed to be the same physical point as in the other images, and its reference distance if it has one
* `unsolved` - the image itself could not be solved (`cameraParameters` is null)

## Version 1

After the header:

* __Project state data__: `state_size` bytes of JSON describing the project (`SavedState` in [src/gui/io/saved-state.ts](src/gui/io/saved-state.ts)). Camera parameters are stored under the `cameraParameters` attribute, which can be null, for example if the vanishing points are invalid.
* __Image data__: `image_size` bytes of image data.

## Image data

Image data is the original image file's bytes. The fSpy code is not aware of the format of the data. As long as Electron can load it, it's considered valid.
