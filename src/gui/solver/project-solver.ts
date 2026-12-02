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
export const MAX_EXIF_FOCAL_LENGTH_DIFFERENCE = 0.1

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

/** The median of a non-empty list of numbers */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/**
 * Whether a shared focal length was estimated from at least two images whose
 * lines agree on it (so if it differs from the EXIF one, the EXIF is off)
 */
export function sharedFocalLengthIsAgreedOn(info: CameraSolveInfo | undefined): boolean {
  return !!info && info.sourceImageIds.length - info.disagreeingImageIds.length >= 2
}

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
 * length: the camera preset's, else the median of what the camera's 2VP
 * images give when solved on their own (so one image with poorly placed lines
 * doesn't pull it off), else the camera's manually entered value.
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
      focalLength = median(estimates.map(e => e.focalLength))
      sourceImageIds = estimates.map(e => e.imageId)
    } else {
      focalLength = camera.sharedFocalLength
    }

    // How the estimates compare to the focal length used. If a few images
    // are far from it while most agree with it, those images' lines are
    // likely off. If they are all over the place, the lens may be a zoom
    const isFar = (e: { focalLength: number }) => Math.abs(e.focalLength - focalLength) / focalLength > MAX_FOCAL_LENGTH_SPREAD
    const far = estimates.filter(isFar)
    const agreeing = estimates.filter(e => !isFar(e))
    const fewDisagree = far.length > 0 && agreeing.length >= 2 && agreeing.length > far.length
    const disagreeingImageIds = fewDisagree ? far.map(e => e.imageId) : []
    const spread = estimates.length > 1
      ? (Math.max(...estimates.map(e => e.focalLength)) - Math.min(...estimates.map(e => e.focalLength))) / focalLength
      : 0
    cameraSolveInfo[camera.id] = { focalLength, sourceImageIds, disagreeingImageIds }

    const fixedRelativeFocalLength = Solver.relativeFocalLength(focalLength, camera.cameraData)
    for (const image of cameraImages) {
      const result = solveImage(mergeCameraSettings(image, camera, focalLength), fixedRelativeFocalLength)
      const own = far.find(e => e.imageId === image.id)
      if (fewDisagree) {
        if (own) {
          // Says the same as the solver's "doesn't fit the shared focal length" warning, without suggesting a per image focal length
          result.warnings = result.warnings.filter(w => !w.startsWith(Solver.SHARED_FOCAL_LENGTH_MISFIT_WARNING))
          const { width, height } = image.image
          const mm = (millimeters: number) => {
            const eq = width && height
              ? ` (${focalLength35mmFromRelative(Solver.relativeFocalLength(millimeters, camera.cameraData), width, height).toFixed(1)} mm, 35 mm equivalent)`
              : ''
            return `${millimeters.toFixed(2)} mm${eq}`
          }
          result.warnings.push(
            `This image's lines give a focal length of ${mm(own.focalLength)}, but ${agreeing.length} of the other images ` +
            `using camera "${camera.name}" agree on about ${mm(focalLength)}, which was used. Check this image's lines: ` +
            'lines near the edges of the photo, where lens distortion is strongest, or a vanishing point far outside the photo make the estimate less reliable.'
          )
        }
      } else if (spread > MAX_FOCAL_LENGTH_SPREAD) {
        result.warnings.push(
          `The images using camera "${camera.name}" give focal lengths that differ by ${(spread * 100).toFixed(0)}%. ` +
          'If it has a zoom lens, use a per-image focal length.'
        )
      }
      results[image.id] = result
    }
  }

  // Where a photo's EXIF focal length is known but not used, check that the
  // focal length solved from the lines agrees. If not, either the lines are
  // off or the EXIF is: the nominal 35 mm equivalent of a phone's wide angle
  // lens is often well off the real one, after distortion correction and
  // cropping. When several images agree on a shared focal length, it's the
  // EXIF, and the camera panel says so instead (see sharedExifNote in
  // camera-selector-container.tsx)
  for (const image of images) {
    const camera = cameraOf(image)
    const result = results[image.id]
    if (!camera || camera.focalLengthMode === FocalLengthMode.FromExif || !result?.cameraParameters ||
        image.globalSettings.calibrationMode == CalibrationMode.OneVanishingPoint ||
        (camera.focalLengthMode === FocalLengthMode.Shared && sharedFocalLengthIsAgreedOn(cameraSolveInfo[camera.id]))) {
      continue
    }
    const exif = exifRelativeFocalLength(image, camera)
    const solved = result.cameraParameters.relativeFocalLength
    if (exif !== null && Math.abs(solved - exif) / exif > MAX_EXIF_FOCAL_LENGTH_DIFFERENCE) {
      const { width, height } = result.cameraParameters.imageWidth ? { width: result.cameraParameters.imageWidth, height: result.cameraParameters.imageHeight } : { width: 1, height: 1 }
      const mm = (relative: number) => focalLength35mmFromRelative(relative, width, height).toFixed(1)
      result.warnings.push(
        `The focal length solved from the lines (${mm(solved)} mm, 35 mm equivalent) differs from the photo's EXIF data ` +
        `(${mm(exif)} mm) by ${(Math.abs(solved - exif) / exif * 100).toFixed(0)}%. Either the vanishing point lines are imprecise, ` +
        'or the EXIF value is off, as the nominal focal lengths of phone wide angle lenses often are. With several photos from ' +
        'this camera, the Shared focal length mode tells which: it checks the images\' lines against each other.'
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
