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

import { connect } from 'react-redux'
import { Dispatch } from 'redux'
import { StoreState } from '../types/store-state'
import {
  AppAction, addCamera, removeCamera, renameCamera, setImageCamera,
  setCameraFocalLengthMode, setAbsoluteFocalLength1VP
} from '../actions'
import CameraSelector, { SharedFocalLengthInfo } from '../components/common/camera-selector'
import { activeCamera, imageNumbersForCamera, sharedFocalLength } from '../store/selectors'
import { presetFocalLength } from '../store/effective-image'
import { FocalLengthMode, CameraConfig } from '../types/camera-config'
import { exifRelativeFocalLength, sharedFocalLengthIsAgreedOn, MAX_EXIF_FOCAL_LENGTH_DIFFERENCE } from '../solver/project-solver'
import Solver from '../solver/solver'
import { focalLength35mmFromRelative } from '../io/exif'
import { structurallyEqual } from '../store/structurally-equal'

/** What the camera's photos' EXIF focal lengths are, for display */
function exifInfo(state: StoreState, camera: CameraConfig) {
  const values: number[] = []
  const missing: number[] = []
  let needsSensorSize = false
  state.images.forEach((image, index) => {
    if (image.cameraId !== camera.id) {
      return
    }
    const relative = exifRelativeFocalLength(image, camera)
    if (relative === null || !image.image.width || !image.image.height) {
      missing.push(index + 1)
      return
    }
    values.push(image.exif?.focalLengthIn35mmFilm ?? focalLength35mmFromRelative(relative, image.image.width, image.image.height))
    if (!image.exif?.focalLengthIn35mmFilm && !camera.cameraData.presetId) {
      needsSensorSize = true
    }
  })
  const format = (mm: number) => (+mm.toFixed(1)).toString()
  const range = values.length === 0
    ? null
    : Math.min(...values) === Math.max(...values) ? format(values[0]) : `${format(Math.min(...values))}–${format(Math.max(...values))}`
  const notes: string[] = []
  if (missing.length > 0 && values.length > 0) {
    notes.push(`${missing.length === 1 ? 'Image' : 'Images'} ${missing.join(', ')} ${missing.length === 1 ? 'has' : 'have'} no EXIF focal length: solved from ${missing.length === 1 ? 'its' : 'their'} lines.`)
  }
  if (needsSensorSize) {
    notes.push('The EXIF has the focal length but not its 35 mm equivalent, so the sensor size below matters: set it if it\'s not right.')
  }
  return {
    summary: range ? `From each photo's EXIF: ${range} mm (35 mm equivalent).` : 'None of this camera\'s photos have an EXIF focal length: they are solved from their lines.',
    notes
  }
}

/**
 * For a shared focal length that the camera's images' lines agree on: the
 * 35 mm equivalent, and a note if it differs from the photos' EXIF one
 */
function sharedExifNote(state: StoreState, camera: CameraConfig, focalLength: number): { focalLength35mm: number | null, exifNote: string | null } {
  const image = state.images.find(image => image.cameraId === camera.id && image.image.width && image.image.height)
  if (!image) {
    return { focalLength35mm: null, exifNote: null }
  }
  const relative = Solver.relativeFocalLength(focalLength, camera.cameraData)
  const focalLength35mm = focalLength35mmFromRelative(relative, image.image.width!, image.image.height!)
  const exif = exifRelativeFocalLength(image, camera)
  if (exif === null || !sharedFocalLengthIsAgreedOn(state.cameraSolveInfo[camera.id]) ||
      Math.abs(relative - exif) / exif <= MAX_EXIF_FOCAL_LENGTH_DIFFERENCE) {
    return { focalLength35mm, exifNote: null }
  }
  const exif35mm = focalLength35mmFromRelative(exif, image.image.width!, image.image.height!)
  return {
    focalLength35mm,
    exifNote: `The photos' EXIF data says ${exif35mm.toFixed(1)} mm (35 mm equivalent), ${(Math.abs(relative - exif) / exif * 100).toFixed(0)}% off ` +
      'what their lines agree on. The EXIF value is likely the one that\'s off, as the nominal focal lengths of phone wide angle lenses ' +
      'often are, after the camera corrects the lens distortion and crops.'
  }
}

function mapStateToProps(state: StoreState) {
  const camera = activeCamera(state)
  let sharedInfo: SharedFocalLengthInfo | null = null
  const focalLength = sharedFocalLength(state, camera)
  if (focalLength !== null) {
    const sourceImageIds = state.cameraSolveInfo[camera.id]?.sourceImageIds ?? []
    const disagreeingImageIds = state.cameraSolveInfo[camera.id]?.disagreeingImageIds ?? []
    sharedInfo = {
      focalLength,
      ...(sourceImageIds.length > 0 ? sharedExifNote(state, camera, focalLength) : { focalLength35mm: null, exifNote: null }),
      source: presetFocalLength(camera) !== undefined ? 'preset' : (sourceImageIds.length > 0 ? 'images' : 'manual'),
      sourceImageNumbers: state.images.flatMap((image, index) => sourceImageIds.includes(image.id) ? [index + 1] : []),
      disagreeingImageNumbers: state.images.flatMap((image, index) => disagreeingImageIds.includes(image.id) ? [index + 1] : [])
    }
  }
  return {
    cameras: state.cameras,
    activeCamera: camera,
    imageNumbers: imageNumbersForCamera(state, camera.id),
    sharedFocalLength: sharedInfo,
    exifFocalLength: camera.focalLengthMode === FocalLengthMode.FromExif ? exifInfo(state, camera) : null
  }
}

function mapDispatchToProps(dispatch: Dispatch<AppAction>) {
  return {
    onSelectCamera: (cameraId: string) => dispatch(setImageCamera(cameraId)),
    onAddCamera: () => dispatch(addCamera()),
    onRemoveCamera: (cameraId: string) => dispatch(removeCamera(cameraId)),
    onRenameCamera: (cameraId: string, name: string) => dispatch(renameCamera(cameraId, name)),
    onFocalLengthModeChange: (cameraId: string, mode: FocalLengthMode) => dispatch(setCameraFocalLengthMode(cameraId, mode)),
    // In shared mode this sets the camera's manually entered focal length
    onSharedFocalLengthChange: (focalLength: number) => dispatch(setAbsoluteFocalLength1VP(focalLength))
  }
}

// Only re-render when what the selector shows changes, not on every solve
export default connect(mapStateToProps, mapDispatchToProps, null, { areStatePropsEqual: structurallyEqual })(CameraSelector)
