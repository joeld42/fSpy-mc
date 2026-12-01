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

import { ActionTypes, AppAction } from '../actions'
import { CameraConfig, FocalLengthMode } from '../types/camera-config'
import { PrincipalPointMode1VP, PrincipalPointMode2VP } from '../types/calibration-settings'
import { cameraPresets } from '../solver/camera-presets'

/**
 * Applies a camera setting action (sensor, principal point, shared focal
 * length) to a camera. The root reducer sends these to the active image's camera
 */
export function cameraConfig(camera: CameraConfig, action: AppAction): CameraConfig {
  switch (action.type) {
    case ActionTypes.SET_CAMERA_PRESET: {
      // Also store the preset data. Not accessed by fSpy internally
      // but may come in handy for importers etc
      const preset = action.cameraPresetId ? cameraPresets[action.cameraPresetId] : undefined
      return {
        ...camera,
        cameraData: {
          ...camera.cameraData,
          presetId: action.cameraPresetId,
          presetData: preset ?? null
        }
      }
    }
    case ActionTypes.SET_CAMERA_SENSOR_SIZE:
      return {
        ...camera,
        cameraData: {
          ...camera.cameraData,
          customSensorWidth: action.width ?? camera.cameraData.customSensorWidth,
          customSensorHeight: action.height ?? camera.cameraData.customSensorHeight
        }
      }
    case ActionTypes.SET_PRINCIPAL_POINT_MODE_1VP:
      return {
        ...camera,
        principalPointMode: action.principalPointMode == PrincipalPointMode1VP.Manual
          ? PrincipalPointMode2VP.Manual
          : PrincipalPointMode2VP.Default
      }
    case ActionTypes.SET_PRINCIPAL_POINT_MODE_2VP:
      return { ...camera, principalPointMode: action.principalPointMode }
    case ActionTypes.SET_PRINCIPAL_POINT:
      return { ...camera, principalPoint: action.position }
    case ActionTypes.SET_ABSOLUTE_FOCAL_LENGTH_1VP:
      // In per image mode the focal length belongs to the image
      return camera.focalLengthMode === FocalLengthMode.Shared
        ? { ...camera, sharedFocalLength: action.absoluteFocalLength }
        : camera
    case ActionTypes.RENAME_CAMERA:
      return action.cameraId === camera.id ? { ...camera, name: action.name } : camera
    case ActionTypes.SET_CAMERA_FOCAL_LENGTH_MODE:
      return action.cameraId === camera.id ? { ...camera, focalLengthMode: action.focalLengthMode } : camera
  }
  return camera
}
