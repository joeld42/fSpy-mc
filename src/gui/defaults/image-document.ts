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
import { ExifInfo, cameraPresetForExif, exifCameraName } from '../io/exif'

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
 * A camera for photos with this EXIF camera information: named after the
 * lens, using the photos' EXIF focal lengths, and with the sensor size of
 * the matching camera preset if there is one
 */
export function createCameraFromExif(
  exif: ExifInfo,
  exifKey: string,
  existing: CameraConfig[],
  imageWidth: number | null,
  imageHeight: number | null
): CameraConfig {
  const camera = createCameraConfig(existing)
  const presetId = cameraPresetForExif(exif)
  const taken = new Set(existing.map(c => c.name))
  const base = exifCameraName(exif) ?? camera.name
  let name = base
  for (let n = 2; taken.has(name); n++) {
    name = `${base} (${n})`
  }
  return {
    ...camera,
    name,
    exifKey,
    focalLengthMode: FocalLengthMode.FromExif,
    cameraData: presetId
      ? { ...camera.cameraData, presetId, presetData: cameraPresets[presetId] ?? null }
      : { ...camera.cameraData, ...sensorSizeFromExif(exif, imageWidth, imageHeight) }
  }
}

/**
 * The sensor size implied by a photo's actual and 35 mm equivalent focal
 * lengths (their ratio is the crop factor) and its proportions, e.g. for
 * phones, which have no preset. Rounded to 0.01 mm. Empty if not known
 */
function sensorSizeFromExif(exif: ExifInfo, width: number | null, height: number | null) {
  if (!exif.focalLength || !exif.focalLengthIn35mmFilm || !width || !height) {
    return {}
  }
  const diagonal = Math.hypot(36, 24) * exif.focalLength / exif.focalLengthIn35mmFilm
  const imageDiagonal = Math.hypot(width, height)
  const round = (mm: number) => Math.round(mm * 100) / 100
  // Landscape: the sensor's width is its larger side
  return {
    customSensorWidth: round(diagonal * Math.max(width, height) / imageDiagonal),
    customSensorHeight: round(diagonal * Math.min(width, height) / imageDiagonal)
  }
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
 * (typically the image being edited), only its setup is copied: the number
 * of vanishing points, their axes, the focal length, and the view settings
 * shared by all images. Control points (vanishing lines, origin, reference
 * distance) and marker positions belong to one photo, so the new image gets
 * the defaults, which are valid for any calibration mode. Its origin starts
 * unplaced, so the other images' markers aren't predicted onto it through
 * default lines that don't match the photo.
 */
export function createImageDocument(
  image: ImageState,
  fileName: string | null,
  cameraId: string,
  template: ImageDocument | null
): ImageDocument {
  const slices = defaultImageDocumentSlices()
  if (template) {
    slices.globalSettings = { ...template.globalSettings }
    slices.calibrationSettingsBase = {
      ...slices.calibrationSettingsBase,
      firstVanishingPointAxis: template.calibrationSettingsBase.firstVanishingPointAxis,
      secondVanishingPointAxis: template.calibrationSettingsBase.secondVanishingPointAxis,
      // The project has one unit (see actionsAppliedToAllImages)
      referenceDistanceUnit: template.calibrationSettingsBase.referenceDistanceUnit
    }
    slices.calibrationSettings1VP = {
      ...slices.calibrationSettings1VP,
      absoluteFocalLength: template.calibrationSettings1VP.absoluteFocalLength
    }
  }
  return { id: newImageId(), cameraId, fileName, image, markerPositions: {}, originIsPlaced: !template, exif: null, ...slices }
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
  exif: null,
  ...defaultImageDocumentSlices()
}
