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
import { CameraConfig } from '../types/camera-config'
import { PrincipalPointMode1VP, PrincipalPointMode2VP } from '../types/calibration-settings'
import { cameraPresets } from '../solver/camera-presets'

/** The focal length (mm) of the camera's preset, for fixed lens presets such as phones */
export function presetFocalLength(camera: CameraConfig): number | undefined {
  return camera.cameraData.presetId ? cameraPresets[camera.cameraData.presetId]?.focalLength : undefined
}

/**
 * An image's settings with its camera's settings merged in, i.e. what the
 * panels show and the solver uses.
 *
 * @param fixedFocalLength focal length in mm to use for 1VP images, from
 *   the camera's shared focal length. Ignored if the preset has a focal length
 */
export function mergeCameraSettings(
  image: ImageDocument,
  camera: CameraConfig,
  fixedFocalLength: number | null
): ImageDocument {
  const principalPointMode1VP = camera.principalPointMode == PrincipalPointMode2VP.Manual
    ? PrincipalPointMode1VP.Manual
    : PrincipalPointMode1VP.Default
  const focalLength1VP = presetFocalLength(camera) ?? fixedFocalLength ?? image.calibrationSettings1VP.absoluteFocalLength

  return {
    ...image,
    calibrationSettingsBase: {
      ...image.calibrationSettingsBase,
      cameraData: camera.cameraData
    },
    calibrationSettings1VP: {
      ...image.calibrationSettings1VP,
      principalPointMode: principalPointMode1VP,
      absoluteFocalLength: focalLength1VP
    },
    calibrationSettings2VP: {
      ...image.calibrationSettings2VP,
      principalPointMode: camera.principalPointMode
    },
    controlPointsStateBase: {
      ...image.controlPointsStateBase,
      principalPoint: camera.principalPoint
    }
  }
}
