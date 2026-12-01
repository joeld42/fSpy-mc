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
import { ActionTypes, AppAction, setOrigin } from '../actions'
import { emptyAlignment } from '../types/store-state'
import { ControlPointState } from '../types/control-points-state'
import { calibrationSettingsBase } from './calibration-settings-base'
import { calibrationSettings1VP } from './calibration-settings-1-vp'
import { calibrationSettings2VP } from './calibration-settings-2-vp'
import { controlPointsStateBase } from './control-points-base'
import { controlPointsState1VP } from './control-points-1-vp'
import { controlPointsState2VP } from './control-points-2-vp'
import { resultDisplaySettings } from './result-display-settings'
import { globalSettings } from './global-settings'
import { uiState } from './ui-state'
import { createImageDocument, createCameraConfig, createCameraFromExif } from '../defaults/image-document'
import { exifCameraKey } from '../io/exif'
import { cameraConfig } from './camera-config'
import { createMarker, freeMarkerPosition } from './markers'
import { CameraConfig, FocalLengthMode } from '../types/camera-config'

/**
 * Applies an action to one image's calibration state. The slice reducers
 * are the same ones that handled the whole project before multi-image
 * support, so they don't know which image they operate on.
 */
function imageDocument(doc: ImageDocument, action: AppAction): ImageDocument {
  const next: ImageDocument = {
    ...doc,
    globalSettings: globalSettings(doc.globalSettings, action),
    calibrationSettingsBase: calibrationSettingsBase(doc.calibrationSettingsBase, action),
    calibrationSettings1VP: calibrationSettings1VP(doc.calibrationSettings1VP, action),
    calibrationSettings2VP: calibrationSettings2VP(doc.calibrationSettings2VP, action),
    controlPointsStateBase: controlPointsStateBase(doc.controlPointsStateBase, action),
    controlPointsState1VP: controlPointsState1VP(doc.controlPointsState1VP, action),
    controlPointsState2VP: controlPointsState2VP(doc.controlPointsState2VP, action)
  }
  // Keep the same object when nothing changed so connected components
  // don't re-render needlessly
  const changed = (Object.keys(next) as (keyof ImageDocument)[]).some(key => next[key] !== doc[key])
  return changed ? next : doc
}

// View settings that are kept the same for all images
const actionsAppliedToAllImages = new Set<ActionTypes>([
  ActionTypes.SET_IMAGE_OPACITY,
  ActionTypes.SET_OVERLAY_3D_GUIDE,
  // The project has one unit: images are measured in the same world
  ActionTypes.SET_REFERENCE_DISTANCE_UNIT
])

// Settings stored in the active image's camera, see reducers/camera-config.ts
const cameraSettingActions = new Set<ActionTypes>([
  ActionTypes.SET_CAMERA_PRESET,
  ActionTypes.SET_CAMERA_SENSOR_SIZE,
  ActionTypes.SET_PRINCIPAL_POINT_MODE_1VP,
  ActionTypes.SET_PRINCIPAL_POINT_MODE_2VP,
  ActionTypes.SET_PRINCIPAL_POINT
])

type ProjectState = Pick<StoreState, 'images' | 'activeImageId' | 'cameras' | 'cameraSolveInfo' | 'markers' | 'alignment'>

function project(state: StoreState, action: AppAction): ProjectState {
  const { images, activeImageId, cameras, cameraSolveInfo, markers, alignment } = state
  const unchanged: ProjectState = { images, activeImageId, cameras, cameraSolveInfo, markers, alignment }
  const active = images.find(image => image.id === activeImageId) ?? null
  const activeCamera = active ? (cameras.find(camera => camera.id === active.cameraId) ?? null) : null

  switch (action.type) {
    case ActionTypes.LOAD_DEFAULT_STATE:
      return { images: [], activeImageId: null, cameras: [], cameraSolveInfo: {}, markers: [], alignment: emptyAlignment }
    case ActionTypes.LOAD_PROJECT:
      return {
        images: action.images,
        activeImageId: action.images.some(image => image.id === action.activeImageId)
          ? action.activeImageId
          : (action.images[0]?.id ?? null),
        cameras: action.cameras,
        cameraSolveInfo: {},
        markers: action.markers,
        alignment: emptyAlignment
      }
    case ActionTypes.ADD_IMAGE: {
      // Photos with EXIF camera information use the camera created for that
      // camera and lens, or a new one. Others use the active image's camera,
      // or a new default camera
      let nextCameras = cameras
      const exifKey = exifCameraKey(action.exif)
      let camera: CameraConfig | undefined = exifKey ? cameras.find(c => c.exifKey === exifKey) : undefined
      if (!camera && exifKey) {
        // A camera from before cameras were matched by EXIF, whose photos are all from this camera and lens
        const existing = cameras.find(c => {
          const photos = images.filter(image => image.cameraId === c.id)
          return !c.exifKey && photos.length > 0 && photos.every(image => exifCameraKey(image.exif) === exifKey)
        })
        if (existing) {
          camera = { ...existing, exifKey }
          nextCameras = cameras.map(c => c === existing ? camera! : c)
        }
      }
      if (!camera && exifKey) {
        camera = createCameraFromExif(action.exif!, exifKey, cameras, action.image.width, action.image.height)
        nextCameras = [...cameras, camera]
      }
      camera = camera ?? activeCamera ?? cameras[0]
      if (!camera) {
        camera = createCameraConfig(cameras)
        nextCameras = [...cameras, camera]
      }
      const added = { ...createImageDocument(action.image, action.fileName, camera.id, active), exif: action.exif }
      return { ...unchanged, images: [...images, added], activeImageId: added.id, cameras: nextCameras }
    }
    case ActionTypes.REMOVE_IMAGE: {
      const index = images.findIndex(image => image.id === action.imageId)
      if (index < 0) {
        return unchanged
      }
      const remaining = images.filter(image => image.id !== action.imageId)
      // If the active image was removed, activate its neighbor
      const nextActive = activeImageId !== action.imageId
        ? activeImageId
        : (remaining[Math.min(index, remaining.length - 1)]?.id ?? null)
      return { ...unchanged, images: remaining, activeImageId: nextActive }
    }
    case ActionTypes.SET_ACTIVE_IMAGE:
      return {
        ...unchanged,
        activeImageId: images.some(image => image.id === action.imageId) ? action.imageId : activeImageId
      }
    case ActionTypes.SET_SOLVER_RESULTS:
      return {
        ...unchanged,
        images: images.map(image => {
          const result = action.results[image.id]
          return result ? { ...image, solverResult: result } : image
        }),
        cameraSolveInfo: action.cameraSolveInfo,
        alignment: action.alignment
      }
    case ActionTypes.ADD_CAMERA: {
      if (!active) {
        return unchanged
      }
      const camera = createCameraConfig(cameras, activeCamera ?? undefined)
      return {
        ...unchanged,
        cameras: [...cameras, camera],
        images: images.map(image => image === active ? { ...image, cameraId: camera.id } : image)
      }
    }
    case ActionTypes.REMOVE_CAMERA: {
      const remaining = cameras.filter(camera => camera.id !== action.cameraId)
      if (remaining.length === 0 || remaining.length === cameras.length) {
        return unchanged
      }
      return {
        ...unchanged,
        cameras: remaining,
        images: images.map(image => image.cameraId === action.cameraId ? { ...image, cameraId: remaining[0].id } : image)
      }
    }
    case ActionTypes.SET_IMAGE_CAMERA:
      if (!active || !cameras.some(camera => camera.id === action.cameraId)) {
        return unchanged
      }
      return {
        ...unchanged,
        images: images.map(image => image === active ? { ...image, cameraId: action.cameraId } : image)
      }
    case ActionTypes.ADD_MARKER: {
      if (!active) {
        return unchanged
      }
      const marker = createMarker(action.markerId, markers)
      return {
        ...unchanged,
        markers: [...markers, marker],
        images: images.map(image => image === active ? withMarkerPlaced(image, marker.id) : image)
      }
    }
    case ActionTypes.REMOVE_MARKER:
      return {
        ...unchanged,
        markers: markers.filter(marker => marker.id !== action.markerId),
        images: images.map(image => withoutMarker(image, action.markerId))
      }
    case ActionTypes.RENAME_MARKER:
      return {
        ...unchanged,
        markers: markers.map(marker => marker.id === action.markerId ? { ...marker, name: action.name } : marker)
      }
    case ActionTypes.PLACE_MARKER:
      if (!active || active.markerPositions[action.markerId] || !markers.some(m => m.id === action.markerId)) {
        return unchanged
      }
      return { ...unchanged, images: images.map(image => image === active ? withMarkerPlaced(image, action.markerId, action.position) : image) }
    case ActionTypes.SET_ORIGIN_PLACED:
      if (!active || active.originIsPlaced === action.placed) {
        return unchanged
      }
      return {
        ...unchanged,
        images: images.map(image => image !== active
          ? image
          : {
              ...image,
              originIsPlaced: action.placed,
              controlPointsStateBase: action.placed && action.position
                ? controlPointsStateBase(image.controlPointsStateBase, setOrigin(action.position))
                : image.controlPointsStateBase
            })
      }
    case ActionTypes.UNPLACE_MARKER:
      return active
        ? { ...unchanged, images: images.map(image => image === active ? withoutMarker(image, action.markerId) : image) }
        : unchanged
    case ActionTypes.MOVE_MARKER:
      if (!active || !active.markerPositions[action.markerId]) {
        return unchanged
      }
      return {
        ...unchanged,
        images: images.map(image => image === active
          ? { ...image, markerPositions: { ...image.markerPositions, [action.markerId]: action.position } }
          : image)
      }
    case ActionTypes.RENAME_CAMERA:
    case ActionTypes.SET_CAMERA_FOCAL_LENGTH_MODE:
      return { ...unchanged, cameras: cameras.map(camera => cameraConfig(camera, action)) }
  }

  // Camera settings edit the active image's camera, shared by its other images
  const isCameraSetting = cameraSettingActions.has(action.type) || (
    action.type === ActionTypes.SET_ABSOLUTE_FOCAL_LENGTH_1VP &&
    activeCamera?.focalLengthMode === FocalLengthMode.Shared
  )
  if (isCameraSetting) {
    return activeCamera
      ? { ...unchanged, cameras: cameras.map(camera => camera === activeCamera ? cameraConfig(camera, action) : camera) }
      : unchanged
  }

  // Any other action edits the active image, or all images for view settings
  const appliesToAll = actionsAppliedToAllImages.has(action.type)
  let changed = false
  const updated = images.map(image => {
    if (!appliesToAll && image.id !== activeImageId) {
      return image
    }
    const next = imageDocument(image, action)
    changed = changed || next !== image
    return next
  })
  return changed ? { ...unchanged, images: updated } : unchanged
}

function withMarkerPlaced(image: ImageDocument, markerId: string, at?: ControlPointState): ImageDocument {
  const position = at ?? freeMarkerPosition(Object.values(image.markerPositions))
  return { ...image, markerPositions: { ...image.markerPositions, [markerId]: position } }
}

function withoutMarker(image: ImageDocument, markerId: string): ImageDocument {
  if (!image.markerPositions[markerId]) {
    return image
  }
  const { [markerId]: _, ...rest } = image.markerPositions
  return { ...image, markerPositions: rest }
}

export default function rootReducer(state: StoreState | undefined, action: AppAction): StoreState {
  if (state === undefined) {
    return {
      images: [],
      activeImageId: null,
      cameras: [],
      cameraSolveInfo: {},
      markers: [],
      alignment: emptyAlignment,
      resultDisplaySettings: resultDisplaySettings(undefined, action),
      uiState: uiState(undefined, action)
    }
  }

  const next: StoreState = {
    ...project(state, action),
    resultDisplaySettings: resultDisplaySettings(state.resultDisplaySettings, action),
    uiState: uiState(state.uiState, action)
  }
  const changed = (Object.keys(next) as (keyof StoreState)[]).some(key => next[key] !== state[key])
  return changed ? next : state
}
