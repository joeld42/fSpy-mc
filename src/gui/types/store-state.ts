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

import { UIState } from './ui-state'
import { ResultDisplaySettings } from './result-display-settings'
import { ImageDocument } from './image-document'
import { CameraConfig, CameraSolveInfo } from './camera-config'
import { Marker } from './marker'
import { AlignmentResult } from '../solver/alignment'

export interface StoreState {
  /** The project's images, in display order */
  images: ImageDocument[]
  /** The image being edited. null only when there are no images */
  activeImageId: string | null
  /** Cameras used by the images. Never empty while there are images */
  cameras: CameraConfig[]
  /** Shared focal length solver output, by camera id (shared mode cameras only) */
  cameraSolveInfo: { [cameraId: string]: CameraSolveInfo }
  /** Markers, in list order. Their positions are stored per image */
  markers: Marker[]
  /** How the images are aligned with each other, from the solver */
  alignment: ProjectAlignment
  resultDisplaySettings: ResultDisplaySettings
  uiState: UIState
}

export type ProjectAlignment = Pick<AlignmentResult, 'images' | 'markerWorldPositions' | 'predictedPositions' | 'scale'>

export const emptyAlignment: ProjectAlignment = { images: {}, markerWorldPositions: {}, predictedPositions: {}, scale: 'none' }
