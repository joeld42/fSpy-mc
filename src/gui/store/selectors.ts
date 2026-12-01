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

import { StoreState } from '../types/store-state'
import { ImageDocument } from '../types/image-document'
import { CameraConfig, FocalLengthMode } from '../types/camera-config'
import { emptyImageDocument, defaultCameraConfig } from '../defaults/image-document'
import { mergeCameraSettings } from './effective-image'
import { exifRelativeFocalLength } from '../solver/project-solver'
import Solver from '../solver/solver'

/** The image being edited, as stored (without its camera's settings merged in) */
export function rawActiveImage(state: StoreState): ImageDocument | null {
  return state.images.find(image => image.id === state.activeImageId) ?? null
}

export function hasImages(state: StoreState): boolean {
  return state.images.length > 0
}

export function cameraForImage(state: StoreState, image: ImageDocument): CameraConfig {
  return state.cameras.find(camera => camera.id === image.cameraId) ?? state.cameras[0] ?? defaultCameraConfig
}

export function activeCamera(state: StoreState): CameraConfig {
  const image = rawActiveImage(state)
  return image ? cameraForImage(state, image) : (state.cameras[0] ?? defaultCameraConfig)
}

/** The camera's shared focal length in mm, or null if it's in per image mode */
export function sharedFocalLength(state: StoreState, camera: CameraConfig): number | null {
  if (camera.focalLengthMode !== FocalLengthMode.Shared) {
    return null
  }
  return state.cameraSolveInfo[camera.id]?.focalLength ?? camera.sharedFocalLength
}

// Cache merged images so connected components see the same object until
// the image or its camera changes
const mergedImages = new WeakMap<ImageDocument, { camera: CameraConfig, focalLength: number | null, merged: ImageDocument }>()

/**
 * The focal length in mm an image uses instead of its own setting: its
 * camera's shared focal length, or its photo's EXIF focal length
 */
export function fixedFocalLength(state: StoreState, image: ImageDocument, camera: CameraConfig): number | null {
  if (camera.focalLengthMode === FocalLengthMode.FromExif) {
    const relative = exifRelativeFocalLength(image, camera)
    return relative !== null ? Solver.absoluteFocalLength(relative, camera.cameraData) : null
  }
  return sharedFocalLength(state, camera)
}

/** An image with its camera's settings merged in. Use this for display */
export function effectiveImage(state: StoreState, image: ImageDocument): ImageDocument {
  const camera = cameraForImage(state, image)
  const focalLength = fixedFocalLength(state, image, camera)
  const cached = mergedImages.get(image)
  if (cached && cached.camera === camera && cached.focalLength === focalLength) {
    return cached.merged
  }
  const merged = mergeCameraSettings(image, camera, focalLength)
  mergedImages.set(image, { camera, focalLength, merged })
  return merged
}

/**
 * The image being edited, with its camera's settings merged in. When the
 * project has no images, a default document is returned so panels can
 * still render.
 */
export function activeImage(state: StoreState): ImageDocument {
  const image = rawActiveImage(state)
  return image ? effectiveImage(state, image) : emptyImageDocument
}

/** 1-based positions of the images using a camera, for display */
export function imageNumbersForCamera(state: StoreState, cameraId: string): number[] {
  return state.images.flatMap((image, index) => image.cameraId === cameraId ? [index + 1] : [])
}
