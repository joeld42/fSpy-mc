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

import Solver, { FixedFocalLengthSource } from './solver'
import { SolverResult } from './solver-result'
import { ImageDocument } from '../types/image-document'
import { CameraConfig, CameraSolveInfo, FocalLengthMode } from '../types/camera-config'
import { CalibrationMode } from '../types/global-settings'
import { mergeCameraSettings, presetFocalLength } from '../store/effective-image'
import { alignImages } from './alignment'
import { relativeFocalLengthFrom35mm, focalLength35mmFromRelative } from '../io/exif'
import { ProjectAlignment } from '../types/store-state'

export interface ProjectSolverResult {
  results: { [imageId: string]: SolverResult }
  cameraSolveInfo: { [cameraId: string]: CameraSolveInfo }
  alignment: ProjectAlignment
}

// Warn when the focal length solved from the lines and the EXIF one differ more than this
const MAX_EXIF_FOCAL_LENGTH_DIFFERENCE = 0.1

/**
 * fSpy's relative focal length from an image's EXIF data: from the 35 mm
 * equivalent focal length if there is one (needs no sensor size), else
 * from the actual focal length and the camera's sensor size. null if the
 * EXIF has neither
 */
export function exifRelativeFocalLength(image: ImageDocument, camera: CameraConfig): number | null {
  const { exif } = image
  const { width, height } = image.image
  if (!exif || !width || !height) {
    return null
  }
  if (exif.focalLengthIn35mmFilm) {
    return relativeFocalLengthFrom35mm(exif.focalLengthIn35mmFilm, width, height)
  }
  if (exif.focalLength) {
    return Solver.relativeFocalLength(exif.focalLength, camera.cameraData)
  }
  return null
}

// Warn when a shared focal length camera's per image estimates differ more than this
const MAX_FOCAL_LENGTH_SPREAD = 0.05

/**
 * Solves one image. imageWithCamera must have its camera settings merged
 * in (see mergeCameraSettings)
 */
export function solveImage(imageWithCamera: ImageDocument, fixedRelativeFocalLength?: number, fixedFocalLengthSource?: FixedFocalLengthSource): SolverResult {
  const image = imageWithCamera
  if (image.globalSettings.calibrationMode == CalibrationMode.OneVanishingPoint) {
    return Solver.solve1VP(
      image.calibrationSettingsBase,
      image.calibrationSettings1VP,
      image.controlPointsStateBase,
      image.controlPointsState1VP,
      image.image
    )
  }
  return Solver.solve2VP(
    image.calibrationSettingsBase,
    image.calibrationSettings2VP,
    image.controlPointsStateBase,
    image.controlPointsState2VP,
    image.image,
    fixedRelativeFocalLength,
    fixedFocalLengthSource
  )
}

/**
 * Solves every image in a project. Images are solved independently, except
 * that images whose camera has a shared focal length all use one focal
 * length: the camera preset's, else the mean of what the camera's 2VP images
 * give when solved on their own, else the camera's manually entered value.
 */
export function solveProject(images: ImageDocument[], cameras: CameraConfig[]): ProjectSolverResult {
  const cameraById = new Map(cameras.map(camera => [camera.id, camera]))
  const cameraOf = (image: ImageDocument) => cameraById.get(image.cameraId) ?? cameras[0]

  const results: { [imageId: string]: SolverResult } = {}
  const cameraSolveInfo: { [cameraId: string]: CameraSolveInfo } = {}

  // Images with a per image focal length: from their EXIF, or solved from their lines
  for (const image of images) {
    const camera = cameraOf(image)
    if (camera && camera.focalLengthMode === FocalLengthMode.FromExif) {
      const relative = exifRelativeFocalLength(image, camera)
      if (relative !== null) {
        const millimeters = Solver.absoluteFocalLength(relative, camera.cameraData)
        results[image.id] = solveImage(mergeCameraSettings(image, camera, millimeters), relative, 'exif')
      } else {
        results[image.id] = solveImage(mergeCameraSettings(image, camera, null))
        results[image.id].warnings.push('This photo has no focal length in its EXIF data, so its focal length was solved from its lines.')
      }
    } else if (!camera || camera.focalLengthMode !== FocalLengthMode.Shared) {
      results[image.id] = solveImage(camera ? mergeCameraSettings(image, camera, null) : image)
    }
  }

  // Images sharing a focal length, one camera at a time
  for (const camera of cameras) {
    if (camera.focalLengthMode !== FocalLengthMode.Shared) {
      continue
    }
    const cameraImages = images.filter(image => cameraOf(image) === camera)
    if (cameraImages.length === 0) {
      continue
    }

    // Estimate the focal length from the 2VP images, solved independently
    const estimates: { imageId: string, focalLength: number }[] = []
    for (const image of cameraImages) {
      if (image.globalSettings.calibrationMode != CalibrationMode.TwoVanishingPoints) {
        continue
      }
      const independent = solveImage(mergeCameraSettings(image, camera, null))
      if (independent.cameraParameters && independent.errors.length === 0) {
        estimates.push({
          imageId: image.id,
          focalLength: Solver.absoluteFocalLength(independent.cameraParameters.relativeFocalLength, camera.cameraData)
        })
      }
    }

    const fromPreset = presetFocalLength(camera)
    let focalLength: number
    let sourceImageIds: string[] = []
    if (fromPreset !== undefined) {
      focalLength = fromPreset
    } else if (estimates.length > 0) {
      focalLength = estimates.reduce((sum, e) => sum + e.focalLength, 0) / estimates.length
      sourceImageIds = estimates.map(e => e.imageId)
    } else {
      focalLength = camera.sharedFocalLength
    }
    cameraSolveInfo[camera.id] = { focalLength, sourceImageIds }

    const spread = estimates.length > 1
      ? (Math.max(...estimates.map(e => e.focalLength)) - Math.min(...estimates.map(e => e.focalLength))) / focalLength
      : 0

    const fixedRelativeFocalLength = Solver.relativeFocalLength(focalLength, camera.cameraData)
    for (const image of cameraImages) {
      const result = solveImage(mergeCameraSettings(image, camera, focalLength), fixedRelativeFocalLength)
      if (spread > MAX_FOCAL_LENGTH_SPREAD) {
        result.warnings.push(
          `The images using camera "${camera.name}" give focal lengths that differ by ${(spread * 100).toFixed(0)}%. ` +
          'If it has a zoom lens, use a per-image focal length.'
        )
      }
      results[image.id] = result
    }
  }

  // Where a photo's EXIF focal length is known but not used, check that the
  // focal length solved from the lines agrees: if not, the lines are likely off
  for (const image of images) {
    const camera = cameraOf(image)
    const result = results[image.id]
    if (!camera || camera.focalLengthMode === FocalLengthMode.FromExif || !result?.cameraParameters ||
        image.globalSettings.calibrationMode == CalibrationMode.OneVanishingPoint) {
      continue
    }
    const exif = exifRelativeFocalLength(image, camera)
    const solved = result.cameraParameters.relativeFocalLength
    if (exif !== null && Math.abs(solved - exif) / exif > MAX_EXIF_FOCAL_LENGTH_DIFFERENCE) {
      const { width, height } = result.cameraParameters.imageWidth ? { width: result.cameraParameters.imageWidth, height: result.cameraParameters.imageHeight } : { width: 1, height: 1 }
      const mm = (relative: number) => focalLength35mmFromRelative(relative, width, height).toFixed(1)
      result.warnings.push(
        `The focal length solved from the lines (${mm(solved)} mm, 35 mm equivalent) differs from the photo's EXIF data ` +
        `(${mm(exif)} mm) by ${(Math.abs(solved - exif) / exif * 100).toFixed(0)}%. The vanishing point lines may be imprecise: ` +
        'consider setting the camera\'s focal length to From EXIF.'
      )
    }
  }

  // Position the cameras relative to each other (see alignment.ts)
  const aligned = alignImages(images.map(image => ({
    id: image.id,
    result: results[image.id],
    imageWidth: image.image.width,
    imageHeight: image.image.height,
    originIsPlaced: image.originIsPlaced,
    origin: image.controlPointsStateBase.origin,
    hasReferenceDistance: image.calibrationSettingsBase.referenceDistanceAxis !== null,
    markerPositions: image.markerPositions
  })))
  const { images: imageAlignment, markerWorldPositions, predictedPositions, scale } = aligned
  return {
    results: aligned.results,
    cameraSolveInfo,
    alignment: { images: imageAlignment, markerWorldPositions, predictedPositions, scale }
  }
}
