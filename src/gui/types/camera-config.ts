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

import { CameraData, PrincipalPointMode2VP } from './calibration-settings'
import { ControlPointState } from './control-points-state'

export enum FocalLengthMode {
  /** Each image has its own focal length (e.g. a zoom lens) */
  PerImage = 'PerImage',
  /** All images using the camera share one focal length (e.g. a prime lens) */
  Shared = 'Shared',
  /**
   * Each image uses the focal length from its photo's EXIF metadata. Images
   * without it are solved from their lines, like PerImage
   */
  FromExif = 'FromExif'
}

/**
 * A camera (body + lens) used by one or more images in a project. Settings
 * here apply to every image that uses the camera.
 */
export interface CameraConfig {
  id: string
  name: string
  cameraData: CameraData
  /**
   * Principal point mode. The 2VP enum is a superset of the 1VP one;
   * 1VP images treat FromThirdVanishingPoint as Default
   */
  principalPointMode: PrincipalPointMode2VP
  /** Manual principal point, relative image coordinates */
  principalPoint: ControlPointState
  focalLengthMode: FocalLengthMode
  /**
   * Shared focal length in mm. Only used in shared mode when none of the
   * camera's 2-vanishing-point images can be solved to estimate it
   */
  sharedFocalLength: number
  /**
   * For cameras created from a photo's EXIF metadata: identifies the camera
   * and lens (see exifCameraKey), so later photos from it are assigned to it
   */
  exifKey?: string | null
}

/** Solver output for a camera in shared focal length mode */
export interface CameraSolveInfo {
  /** The focal length in mm used for the camera's images */
  focalLength: number
  /** The 2VP images the focal length was estimated from. Empty if it was entered manually */
  sourceImageIds: string[]
  /**
   * Of sourceImageIds, the images whose own estimate is far from the shared
   * focal length while most of the others agree with it: their lines are
   * likely off
   */
  disagreeingImageIds: string[]
}
