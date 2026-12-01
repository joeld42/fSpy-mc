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
import { FocalLengthMode } from '../types/camera-config'
import { structurallyEqual } from '../store/structurally-equal'

function mapStateToProps(state: StoreState) {
  const camera = activeCamera(state)
  let sharedInfo: SharedFocalLengthInfo | null = null
  const focalLength = sharedFocalLength(state, camera)
  if (focalLength !== null) {
    const sourceImageIds = state.cameraSolveInfo[camera.id]?.sourceImageIds ?? []
    sharedInfo = {
      focalLength,
      source: presetFocalLength(camera) !== undefined ? 'preset' : (sourceImageIds.length > 0 ? 'images' : 'manual'),
      sourceImageNumbers: state.images.flatMap((image, index) => sourceImageIds.includes(image.id) ? [index + 1] : [])
    }
  }
  return {
    cameras: state.cameras,
    activeCamera: camera,
    imageNumbers: imageNumbersForCamera(state, camera.id),
    sharedFocalLength: sharedInfo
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
