/**
 * fSpy
 * Copyright (c) 2020 - Per Gantelius
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

import { ImageDocument } from '../types/image-document'
import { CameraConfig, FocalLengthMode } from '../types/camera-config'
import { PrincipalPointMode1VP, PrincipalPointMode2VP } from '../types/calibration-settings'
import { cameraPresets } from '../solver/camera-presets'

/** The focal length (mm) of the camera's preset, for fixed lens presets such as phones */
export function presetFocalLength(camera: CameraConfig): number | undefined {
  return camera.cameraData.presetId ? cameraPresets[camera.cameraData.presetId]?.focalLength : undefined
}

/**
 * Caches a value derived from a (stored settings object, camera, extra)
 * combination, so the same inputs give the same output object. That keeps
 * connected components from re-rendering when an unrelated part of an
 * image changes, e.g. its control points while dragging.
 */
function memo<K extends object, E, V>(compute: (key: K, camera: CameraConfig, extra: E) => V) {
  const cache = new WeakMap<K, { camera: CameraConfig, extra: E, value: V }>()
  return (key: K, camera: CameraConfig, extra: E): V => {
    const hit = cache.get(key)
    if (hit && hit.camera === camera && hit.extra === extra) {
      return hit.value
    }
    const value = compute(key, camera, extra)
    cache.set(key, { camera, extra, value })
    return value
  }
}

const mergeBase = memo((base: ImageDocument['calibrationSettingsBase'], camera: CameraConfig, _: null) => ({
  ...base,
  cameraData: camera.cameraData
}))

const merge1VP = memo((settings: ImageDocument['calibrationSettings1VP'], camera: CameraConfig, fixedFocalLength: number | null) => ({
  ...settings,
  principalPointMode: camera.principalPointMode == PrincipalPointMode2VP.Manual
    ? PrincipalPointMode1VP.Manual
    : PrincipalPointMode1VP.Default,
  // The photo's EXIF focal length is more specific than a preset's
  absoluteFocalLength: camera.focalLengthMode === FocalLengthMode.FromExif && fixedFocalLength !== null
    ? fixedFocalLength
    : (presetFocalLength(camera) ?? fixedFocalLength ?? settings.absoluteFocalLength)
}))

const merge2VP = memo((settings: ImageDocument['calibrationSettings2VP'], camera: CameraConfig, _: null) => ({
  ...settings,
  principalPointMode: camera.principalPointMode
}))

const mergeControlPoints = memo((controlPoints: ImageDocument['controlPointsStateBase'], camera: CameraConfig, _: null) => ({
  ...controlPoints,
  principalPoint: camera.principalPoint
}))

/**
 * An image's settings with its camera's settings merged in, i.e. what the
 * panels show and the solver uses. Settings objects that didn't change
 * keep their identity between calls.
 *
 * @param fixedFocalLength focal length in mm to use for 1VP images: the
 *   camera's shared focal length, or the photo's EXIF focal length
 */
export function mergeCameraSettings(
  image: ImageDocument,
  camera: CameraConfig,
  fixedFocalLength: number | null
): ImageDocument {
  return {
    ...image,
    calibrationSettingsBase: mergeBase(image.calibrationSettingsBase, camera, null),
    calibrationSettings1VP: merge1VP(image.calibrationSettings1VP, camera, fixedFocalLength),
    calibrationSettings2VP: merge2VP(image.calibrationSettings2VP, camera, null),
    controlPointsStateBase: mergeControlPoints(image.controlPointsStateBase, camera, null)
  }
}
