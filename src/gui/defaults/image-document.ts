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

import { ImageDocument, ImageDocumentSlices } from '../types/image-document'
import { ImageState } from '../types/image-state'
import { defaultGlobalSettings } from './global-settings'
import { defaultCalibrationSettingsBase, defaultCalibrationSettings1VP, defaultCalibrationSettings2VP } from './calibration-settings'
import { defaultControlPointsStateBase, defaultControlPointsState1VP, defaultControlPointsState2VP } from './control-points-state'
import { defaultSolverResult } from './solver-result'
import { defaultImageState } from './image-state'
import { CameraConfig, FocalLengthMode } from '../types/camera-config'
import { CalibrationMode } from '../types/global-settings'
import { PrincipalPointMode1VP, PrincipalPointMode2VP } from '../types/calibration-settings'
import { cameraPresets } from '../solver/camera-presets'

export function newImageId(): string {
  return crypto.randomUUID()
}

export const newCameraId = newImageId

export const defaultCameraConfig: CameraConfig = {
  id: '',
  name: 'Camera',
  cameraData: defaultCalibrationSettingsBase.cameraData,
  principalPointMode: PrincipalPointMode2VP.Default,
  principalPoint: defaultControlPointsStateBase.principalPoint,
  focalLengthMode: FocalLengthMode.PerImage,
  sharedFocalLength: defaultCalibrationSettings1VP.absoluteFocalLength
}

/** A default name for a camera: its preset's name, or "Camera N" */
export function defaultCameraName(camera: Pick<CameraConfig, 'cameraData'>, existing: CameraConfig[]): string {
  const presetName = camera.cameraData.presetId ? cameraPresets[camera.cameraData.presetId]?.displayName : undefined
  const taken = new Set(existing.map(c => c.name))
  if (presetName && !taken.has(presetName)) {
    return presetName
  }
  let n = existing.length + 1
  while (taken.has(`Camera ${n}`)) {
    n++
  }
  return `Camera ${n}`
}

/**
 * Creates a camera. Settings are copied from template if given (e.g. the
 * active image's camera, when adding a camera for a new image)
 */
export function createCameraConfig(existing: CameraConfig[], template?: CameraConfig): CameraConfig {
  const settings = structuredClone(template ?? defaultCameraConfig)
  return { ...settings, id: newCameraId(), name: defaultCameraName(settings, existing) }
}

/**
 * The camera settings of an image stored the way fSpy stored them before
 * cameras existed (in the image's own settings). Used to load older files
 */
export function cameraSettingsFromImage(
  image: Pick<ImageDocumentSlices, 'globalSettings' | 'calibrationSettingsBase' | 'calibrationSettings1VP' | 'calibrationSettings2VP' | 'controlPointsStateBase'>
): Omit<CameraConfig, 'id' | 'name'> {
  const is1VP = image.globalSettings.calibrationMode == CalibrationMode.OneVanishingPoint
  const principalPointMode = is1VP
    ? (image.calibrationSettings1VP.principalPointMode == PrincipalPointMode1VP.Manual ? PrincipalPointMode2VP.Manual : PrincipalPointMode2VP.Default)
    : image.calibrationSettings2VP.principalPointMode
  return structuredClone({
    cameraData: image.calibrationSettingsBase.cameraData,
    principalPointMode,
    principalPoint: image.controlPointsStateBase.principalPoint,
    focalLengthMode: FocalLengthMode.PerImage,
    sharedFocalLength: image.calibrationSettings1VP.absoluteFocalLength
  })
}

/**
 * Default slices for a new image. Deep copied so documents never share
 * nested objects with each other or with the default constants.
 */
export function defaultImageDocumentSlices(): ImageDocumentSlices {
  return structuredClone({
    globalSettings: defaultGlobalSettings,
    calibrationSettingsBase: defaultCalibrationSettingsBase,
    calibrationSettings1VP: defaultCalibrationSettings1VP,
    calibrationSettings2VP: defaultCalibrationSettings2VP,
    controlPointsStateBase: defaultControlPointsStateBase,
    controlPointsState1VP: defaultControlPointsState1VP,
    controlPointsState2VP: defaultControlPointsState2VP,
    solverResult: defaultSolverResult
  })
}

/**
 * Creates a document for a newly added image. If a template is given
 * (typically the image being edited), its settings and control points are
 * copied, like fSpy always did when opening a new image: images in a
 * project usually share settings, and the control points must match them
 * (e.g. rectangle mode needs a valid rectangle) for the image to solve.
 */
export function createImageDocument(
  image: ImageState,
  fileName: string | null,
  cameraId: string,
  template: ImageDocument | null
): ImageDocument {
  const slices = defaultImageDocumentSlices()
  if (template) {
    Object.assign(slices, structuredClone({
      globalSettings: template.globalSettings,
      calibrationSettingsBase: template.calibrationSettingsBase,
      calibrationSettings1VP: template.calibrationSettings1VP,
      calibrationSettings2VP: template.calibrationSettings2VP,
      controlPointsStateBase: template.controlPointsStateBase,
      controlPointsState1VP: template.controlPointsState1VP,
      controlPointsState2VP: template.controlPointsState2VP
    }))
  }
  // Marker positions are specific to each photo, so they're never copied
  return { id: newImageId(), cameraId, fileName, image, markerPositions: {}, originIsPlaced: true, ...slices }
}

/**
 * Stand-in for the active image when a project has no images, so that
 * the panels can render their defaults
 */
export const emptyImageDocument: ImageDocument = {
  id: '',
  cameraId: '',
  fileName: null,
  image: defaultImageState,
  markerPositions: {},
  originIsPlaced: true,
  ...defaultImageDocumentSlices()
}
