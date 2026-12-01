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

import { GlobalSettings } from '../types/global-settings'
import { CalibrationSettingsBase, CalibrationSettings1VP, CalibrationSettings2VP } from '../types/calibration-settings'
import { ControlPointsStateBase, ControlPointsState1VP, ControlPointsState2VP, ControlPointState } from '../types/control-points-state'
import { CameraParameters } from '../solver/solver-result'
import { ResultDisplaySettings } from '../types/result-display-settings'
import { CameraConfig } from '../types/camera-config'
import { Marker } from '../types/marker'
import { ExifInfo } from './exif'

/**
 * The JSON state stored in a version 2 project file. See project_file_format.md
 */
export interface SavedProject {
  /** Index into images of the image that was being edited */
  activeImageIndex: number
  resultDisplaySettings: ResultDisplaySettings
  /** Missing in files saved before cameras were added */
  cameras?: CameraConfig[]
  /** Markers placed in the images. Missing in files saved before markers were added */
  markers?: Marker[]
  /**
   * Solved 3D positions of markers placed in at least two aligned images, in
   * world coordinates (the same coordinate system as the cameras' transforms)
   */
  markerWorldPositions?: { [markerId: string]: [number, number, number] }
  /** images[i] belongs to the i:th image blob in the file */
  images: SavedImage[]
}

export interface SavedImage {
  id: string
  /**
   * The image's camera, see SavedProject.cameras. The camera's settings are
   * also stored in the image's own settings below (cameraData, principal
   * point, focal length), so each image is self contained
   */
  cameraId?: string
  fileName: string | null
  /** Image size in pixels, or null if the image data is missing */
  imageWidth: number | null
  imageHeight: number | null
  globalSettings: GlobalSettings
  calibrationSettingsBase: CalibrationSettingsBase
  calibrationSettings1VP: CalibrationSettings1VP
  calibrationSettings2VP: CalibrationSettings2VP
  controlPointsStateBase: ControlPointsStateBase
  controlPointsState1VP: ControlPointsState1VP
  controlPointsState2VP: ControlPointsState2VP
  /**
   * Where each marker (by marker id) is in this image, in relative image
   * coordinates: x and y from 0 to 1, origin at the top left. Markers not
   * placed in this image are absent
   */
  markerPositions?: { [markerId: string]: ControlPointState }
  /** Camera information from the photo's EXIF metadata (make, model, lens, focal lengths) */
  exif?: ExifInfo | null
  /** Whether the origin is visible in this image. Missing (= true) in older files */
  originIsPlaced?: boolean
  /**
   * How this image's camera was positioned relative to the other images:
   * "reference" (its origin and reference distance), "aligned" (points shared
   * with other images), "unaligned" (not enough shared points: assumed to have
   * the same origin as the others) or "unsolved"
   */
  alignmentStatus?: string
  /** The solved camera, or null if the image could not be solved */
  cameraParameters: CameraParameters | null
}
