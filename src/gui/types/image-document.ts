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

import { GlobalSettings } from './global-settings'
import { CalibrationSettingsBase, CalibrationSettings1VP, CalibrationSettings2VP } from './calibration-settings'
import { ControlPointsStateBase, ControlPointsState1VP, ControlPointsState2VP } from './control-points-state'
import { ImageState } from './image-state'
import { SolverResult } from '../solver/solver-result'
import { ControlPointState } from './control-points-state'
import { ExifInfo } from '../io/exif'

/**
 * The calibration state of one image in a project. This is what a whole
 * fSpy project used to be: one image, its control points and settings,
 * and the solver result.
 *
 * Settings that belong to the image's camera (sensor, principal point and,
 * in shared mode, focal length) are stored in its CameraConfig. The copies
 * in these slices are not used; read images through the selectors in
 * store/selectors.ts, which merge in the camera settings.
 */
export interface ImageDocumentSlices {
  // calibrationMode is per image. overlay3DGuide and imageOpacity are
  // view settings, kept the same for all images (see reducers/root.ts)
  globalSettings: GlobalSettings
  calibrationSettingsBase: CalibrationSettingsBase
  calibrationSettings1VP: CalibrationSettings1VP
  calibrationSettings2VP: CalibrationSettings2VP
  controlPointsStateBase: ControlPointsStateBase
  controlPointsState1VP: ControlPointsState1VP
  controlPointsState2VP: ControlPointsState2VP
  solverResult: SolverResult
}

export interface ImageDocument extends ImageDocumentSlices {
  id: string
  /** The camera the image was taken with, see StoreState.cameras */
  cameraId: string
  /** The name of the file the image was loaded from, for display */
  fileName: string | null
  image: ImageState
  /** Where markers (StoreState.markers) are in this image, relative image coordinates. Absent = not placed */
  markerPositions: { [markerId: string]: ControlPointState }
  /**
   * Whether the origin is visible in this image. The origin is the point at
   * (0, 0, 0), the same physical point in every image it's placed in. Its
   * position is controlPointsStateBase.origin
   */
  originIsPlaced: boolean
  /** Camera information from the photo's EXIF metadata, if it has any */
  exif: ExifInfo | null
}
