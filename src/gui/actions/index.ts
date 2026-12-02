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

import { CalibrationMode, Overlay3DGuide } from '../types/global-settings'
import { ControlPointPairIndex } from '../types/control-points-state'
import { PrincipalPointMode1VP, PrincipalPointMode2VP, Axis, ReferenceDistanceUnit } from '../types/calibration-settings'
import Point2D from '../solver/point-2d'
import { StoreState, ProjectAlignment, emptyAlignment } from '../types/store-state'
import { ThunkAction, ThunkDispatch } from 'redux-thunk'
import { solveProject } from '../solver/project-solver'
import { CameraConfig, CameraSolveInfo, FocalLengthMode } from '../types/camera-config'
import { Marker } from '../types/marker'
import { ExifInfo } from '../io/exif'
import { ControlPointState } from '../types/control-points-state'
import { SolverResult } from '../solver/solver-result'
import { ImageState } from '../types/image-state'
import { ImageDocument } from '../types/image-document'
import { ResultDisplaySettings } from '../types/result-display-settings'
import { OrientationFormat, PrincipalPointFormat, FieldOfViewFormat } from '../types/result-display-settings'

export enum ActionTypes {
  // IO actions
  LOAD_DEFAULT_STATE = 'LOAD_DEFAULT_STATE',
  LOAD_PROJECT = 'LOAD_PROJECT',
  SET_PROJECT_HAS_UNSAVED_CHANGES = 'SET_PROJECT_HAS_UNSAVED_CHANGES',
  SET_PROJECT_FILE_PATH = 'SET_PROJECT_FILE_PATH',

  // Global settings actions
  SET_CALIBRATION_MODE = 'SET_CALIBRATION_MODE',
  SET_IMAGE_OPACITY = 'SET_IMAGE_OPACITY',
  SET_OVERLAY_3D_GUIDE = 'SET_OVERLAY_3D_GUIDE',

  // Project image actions
  ADD_IMAGE = 'ADD_IMAGE',
  REMOVE_IMAGE = 'REMOVE_IMAGE',
  SET_ACTIVE_IMAGE = 'SET_ACTIVE_IMAGE',

  // Camera actions
  ADD_CAMERA = 'ADD_CAMERA',
  REMOVE_CAMERA = 'REMOVE_CAMERA',
  RENAME_CAMERA = 'RENAME_CAMERA',
  SET_IMAGE_CAMERA = 'SET_IMAGE_CAMERA',
  SET_CAMERA_FOCAL_LENGTH_MODE = 'SET_CAMERA_FOCAL_LENGTH_MODE',

  // Marker actions
  ADD_MARKER = 'ADD_MARKER',
  REMOVE_MARKER = 'REMOVE_MARKER',
  RENAME_MARKER = 'RENAME_MARKER',
  PLACE_MARKER = 'PLACE_MARKER',
  UNPLACE_MARKER = 'UNPLACE_MARKER',
  MOVE_MARKER = 'MOVE_MARKER',
  SELECT_MARKER = 'SELECT_MARKER',
  SET_ORIGIN_PLACED = 'SET_ORIGIN_PLACED',

  // Calibration settings actions
  SET_QUAD_MODE_ENABLED = 'SET_QUAD_MODE_ENABLED',
  SET_REFERENCE_DISTANCE = 'SET_REFERENCE_DISTANCE',
  SET_REFERENCE_DISTANCE_UNIT = 'SET_REFERENCE_DISTANCE_UNIT',
  SET_REFERENCE_DISTANCE_AXIS = 'SET_REFERENCE_DISTANCE_AXIS',
  SET_CAMERA_PRESET = 'SET_CAMERA_PRESET',
  SET_CAMERA_SENSOR_SIZE = 'SET_CAMERA_SENSOR_SIZE',

  SET_PRINCIPAL_POINT_MODE_1VP = 'SET_PRINCIPAL_POINT_MODE_1VP',
  SET_PRINCIPAL_POINT_MODE_2VP = 'SET_PRINCIPAL_POINT_MODE_2VP',
  SET_FIRST_VANISHING_POINT_AXIS = 'SET_FIRST_VANISHING_POINT_AXIS',
  SET_VANISHING_POINT_AXES = 'SET_VANISHING_POINT_AXES',
  SET_SECOND_VANISHING_POINT_AXIS = 'SET_SECOND_VANISHING_POINT_AXIS',

  SET_ABSOLUTE_FOCAL_LENGTH_1VP = 'SET_RELATIVE_FOCAL_LENGTH_1VP',

  // Control point actions
  SET_PRINCIPAL_POINT = 'SET_PRINCIPAL_POINT',
  SET_ORIGIN = 'SET_ORIGIN',
  SET_REFERENCE_DISTANCE_ANCHOR = 'SET_REFERENCE_DISTANCE_ANCHOR',
  ADJUST_HORIZON = 'ADJUST_HORIZON',
  ADJUST_FIRST_VANISHING_POINT = 'ADJUST_FIRST_VANISHING_POINT',
  ADJUST_SECOND_VANISHING_POINT = 'ADJUST_SECOND_VANISHING_POINT',
  ADJUST_THIRD_VANISHING_POINT = 'ADJUST_THIRD_VANISHING_POINT',
  ADJUST_REFERENCE_DISTANCE_HANDLE = 'ADJUST_REFERENCE_DISTANCE_HANDLE',

  //
  SET_SOLVER_RESULTS = 'SET_SOLVER_RESULTS',

  // Result display settings
  SET_ORIENTATION_DISPLAY_FORMAT = 'SET_ORIENTATION_DISPLAY_FORMAT',
  SET_PRINCIPAL_POINT_DISPLAY_FORMAT = 'SET_PRINCIPAL_POINT_DISPLAY_FORMAT',
  SET_FOV_DISPLAY_FORMAT = 'SET_FOV_DISPLAY_FORMAT',
  SET_DISPLAY_ABSOLUTE_FOCAL_LENGTH = 'SET_DISPLAY_ABSOLUTE_FOCAL_LENGTH',
  SET_SIDE_PANEL_VISIBILITY = 'SET_SIDE_PANEL_VISIBILITY'
}

export function recalculateCalibrationResult(): ThunkAction<void, StoreState, void, AppAction> {
  return (dispatch: ThunkDispatch<StoreState, void, AppAction>, getState: () => StoreState) => {
    // Solving is cheap, so all images are re-solved rather than tracking
    // which ones changed
    const state = getState()
    const { results, cameraSolveInfo, alignment } = solveProject(state.images, state.cameras)
    dispatch(setSolverResults(results, cameraSolveInfo, alignment))
  }
}

//
export interface LoadDefaultState {
  type: ActionTypes.LOAD_DEFAULT_STATE
}

export function loadDefaultState(): LoadDefaultState {
  return {
    type: ActionTypes.LOAD_DEFAULT_STATE
  }
}

//
export interface LoadProject {
  type: ActionTypes.LOAD_PROJECT,
  images: ImageDocument[],
  activeImageId: string | null,
  cameras: CameraConfig[],
  markers: Marker[],
  resultDisplaySettings: ResultDisplaySettings,
  projectFilePath: string,
  isExampleProject: boolean
}

export function loadProject(
  images: ImageDocument[],
  activeImageId: string | null,
  cameras: CameraConfig[],
  markers: Marker[],
  resultDisplaySettings: ResultDisplaySettings,
  projectFilePath: string,
  isExampleProject: boolean
): LoadProject {
  return {
    type: ActionTypes.LOAD_PROJECT,
    images,
    activeImageId,
    cameras,
    markers,
    resultDisplaySettings,
    projectFilePath,
    isExampleProject
  }
}

//
export interface SetProjectHasUnsavedChanged {
  type: ActionTypes.SET_PROJECT_HAS_UNSAVED_CHANGES
}

export function setProjectHasUnsavedChanges(): SetProjectHasUnsavedChanged {
  return {
    type: ActionTypes.SET_PROJECT_HAS_UNSAVED_CHANGES
  }
}

//
export interface SetProjectFilePath {
  type: ActionTypes.SET_PROJECT_FILE_PATH
  projectFilePath: string
}

export function setProjectFilePath(projectFilePath: string): SetProjectFilePath {
  return {
    type: ActionTypes.SET_PROJECT_FILE_PATH,
    projectFilePath: projectFilePath
  }
}

// Set active calibration mode
export interface SetCalibrationMode {
  type: ActionTypes.SET_CALIBRATION_MODE
  calibrationMode: CalibrationMode
}

export function setCalibrationMode(calibrationMode: CalibrationMode): SetCalibrationMode {
  return {
    type: ActionTypes.SET_CALIBRATION_MODE,
    calibrationMode: calibrationMode
  }
}

// Set image opacity
export interface SetImageOpacity {
  type: ActionTypes.SET_IMAGE_OPACITY
  opacity: number
}

export function setImageOpacity(opacity: number): SetImageOpacity {
  return {
    type: ActionTypes.SET_IMAGE_OPACITY,
    opacity: opacity
  }
}

// Set overlay 3D guide type
export interface SetOverlay3DGuide {
  type: ActionTypes.SET_OVERLAY_3D_GUIDE
  overlay3DGuide: Overlay3DGuide
}

export function setOverlay3DGuide(overlay3DGuide: Overlay3DGuide): SetOverlay3DGuide {
  return {
    type: ActionTypes.SET_OVERLAY_3D_GUIDE,
    overlay3DGuide: overlay3DGuide
  }
}

//
export interface AddImage {
  type: ActionTypes.ADD_IMAGE
  image: ImageState
  fileName: string | null
  exif: ExifInfo | null
}

/**
 * Adds an image to the project and makes it the active image. Photos with
 * EXIF camera information get a camera for it (see reducers/root.ts)
 */
export function addImage(image: ImageState, fileName: string | null, exif: ExifInfo | null = null): AddImage {
  return {
    type: ActionTypes.ADD_IMAGE,
    image,
    fileName,
    exif
  }
}

export interface RemoveImage {
  type: ActionTypes.REMOVE_IMAGE
  imageId: string
}

export function removeImage(imageId: string): RemoveImage {
  return {
    type: ActionTypes.REMOVE_IMAGE,
    imageId
  }
}

/** Adds a camera, copying the active image's camera, and assigns it to the active image */
export interface AddCamera {
  type: ActionTypes.ADD_CAMERA
}

export function addCamera(): AddCamera {
  return { type: ActionTypes.ADD_CAMERA }
}

/** Removes a camera. Its images switch to the first remaining camera */
export interface RemoveCamera {
  type: ActionTypes.REMOVE_CAMERA
  cameraId: string
}

export function removeCamera(cameraId: string): RemoveCamera {
  return { type: ActionTypes.REMOVE_CAMERA, cameraId }
}

export interface RenameCamera {
  type: ActionTypes.RENAME_CAMERA
  cameraId: string
  name: string
}

export function renameCamera(cameraId: string, name: string): RenameCamera {
  return { type: ActionTypes.RENAME_CAMERA, cameraId, name }
}

/** Sets the camera of the active image */
export interface SetImageCamera {
  type: ActionTypes.SET_IMAGE_CAMERA
  cameraId: string
}

export function setImageCamera(cameraId: string): SetImageCamera {
  return { type: ActionTypes.SET_IMAGE_CAMERA, cameraId }
}

export interface SetCameraFocalLengthMode {
  type: ActionTypes.SET_CAMERA_FOCAL_LENGTH_MODE
  cameraId: string
  focalLengthMode: FocalLengthMode
}

export function setCameraFocalLengthMode(cameraId: string, focalLengthMode: FocalLengthMode): SetCameraFocalLengthMode {
  return { type: ActionTypes.SET_CAMERA_FOCAL_LENGTH_MODE, cameraId, focalLengthMode }
}

/** Creates a marker, places it in the active image and selects it */
export interface AddMarker {
  type: ActionTypes.ADD_MARKER
  markerId: string
}

export function addMarker(markerId: string = crypto.randomUUID()): AddMarker {
  return { type: ActionTypes.ADD_MARKER, markerId }
}

/** Deletes a marker from the project, including its positions in all images */
export interface RemoveMarker {
  type: ActionTypes.REMOVE_MARKER
  markerId: string
}

export function removeMarker(markerId: string): RemoveMarker {
  return { type: ActionTypes.REMOVE_MARKER, markerId }
}

export interface RenameMarker {
  type: ActionTypes.RENAME_MARKER
  markerId: string
  name: string
}

export function renameMarker(markerId: string, name: string): RenameMarker {
  return { type: ActionTypes.RENAME_MARKER, markerId, name }
}

/**
 * Places a marker in the active image and selects it. At the given position
 * (e.g. where the other images predict it is), or else near the middle
 */
export interface PlaceMarker {
  type: ActionTypes.PLACE_MARKER
  markerId: string
  position?: ControlPointState
}

export function placeMarker(markerId: string, position?: ControlPointState): PlaceMarker {
  return { type: ActionTypes.PLACE_MARKER, markerId, position }
}

/**
 * Sets whether the origin is visible in the active image. When placing it,
 * an optional position (e.g. where the other images predict it is)
 */
export interface SetOriginPlaced {
  type: ActionTypes.SET_ORIGIN_PLACED
  placed: boolean
  position?: ControlPointState
}

export function setOriginPlaced(placed: boolean, position?: ControlPointState): SetOriginPlaced {
  return { type: ActionTypes.SET_ORIGIN_PLACED, placed, position }
}

/** Removes a marker from the active image (it stays in the project) */
export interface UnplaceMarker {
  type: ActionTypes.UNPLACE_MARKER
  markerId: string
}

export function unplaceMarker(markerId: string): UnplaceMarker {
  return { type: ActionTypes.UNPLACE_MARKER, markerId }
}

/** Moves a marker in the active image. Position in relative image coordinates */
export interface MoveMarker {
  type: ActionTypes.MOVE_MARKER
  markerId: string
  position: ControlPointState
}

export function moveMarker(markerId: string, position: ControlPointState): MoveMarker {
  return { type: ActionTypes.MOVE_MARKER, markerId, position }
}

export interface SelectMarker {
  type: ActionTypes.SELECT_MARKER
  markerId: string | null
}

export function selectMarker(markerId: string | null): SelectMarker {
  return { type: ActionTypes.SELECT_MARKER, markerId }
}

export interface SetActiveImage {
  type: ActionTypes.SET_ACTIVE_IMAGE
  imageId: string
}

export function setActiveImage(imageId: string): SetActiveImage {
  return {
    type: ActionTypes.SET_ACTIVE_IMAGE,
    imageId
  }
}

//
export interface SetQuadModeEnabled {
  type: ActionTypes.SET_QUAD_MODE_ENABLED
  quadModeEnabled: boolean
}

export function setQuadModeEnabled(quadModeEnabled: boolean): SetQuadModeEnabled {
  return {
    type: ActionTypes.SET_QUAD_MODE_ENABLED,
    quadModeEnabled: quadModeEnabled
  }
}

//
export interface SetPrincipalPointMode1VP {
  type: ActionTypes.SET_PRINCIPAL_POINT_MODE_1VP
  principalPointMode: PrincipalPointMode1VP
}

export function setPrincipalPointMode1VP(principalPointMode: PrincipalPointMode1VP): SetPrincipalPointMode1VP {
  return {
    type: ActionTypes.SET_PRINCIPAL_POINT_MODE_1VP,
    principalPointMode: principalPointMode
  }
}

//
export interface SetPrincipalPointMode2VP {
  type: ActionTypes.SET_PRINCIPAL_POINT_MODE_2VP
  principalPointMode: PrincipalPointMode2VP
}

export function setPrincipalPointMode2VP(principalPointMode: PrincipalPointMode2VP): SetPrincipalPointMode2VP {
  return {
    type: ActionTypes.SET_PRINCIPAL_POINT_MODE_2VP,
    principalPointMode: principalPointMode
  }
}

//
export interface SetFirstVanishingPointAxis {
  type: ActionTypes.SET_FIRST_VANISHING_POINT_AXIS
  axis: Axis
}

export function setFirstVanishingPointAxis(axis: Axis): SetFirstVanishingPointAxis {
  return {
    type: ActionTypes.SET_FIRST_VANISHING_POINT_AXIS,
    axis: axis
  }
}

//
export interface SetSecondVanishingPointAxis {
  type: ActionTypes.SET_SECOND_VANISHING_POINT_AXIS,
  axis: Axis
}

export function setSecondVanishingPointAxis(axis: Axis): SetSecondVanishingPointAxis {
  return {
    type: ActionTypes.SET_SECOND_VANISHING_POINT_AXIS,
    axis: axis
  }
}

//
export interface SetVanishingPointAxes {
  type: ActionTypes.SET_VANISHING_POINT_AXES,
  first: Axis
  second: Axis
}

/** Sets both vanishing point axes at once, e.g. to flip two of them (see flippedAxes) */
export function setVanishingPointAxes(first: Axis, second: Axis): SetVanishingPointAxes {
  return {
    type: ActionTypes.SET_VANISHING_POINT_AXES,
    first,
    second
  }
}

//

export interface SetAbsoluteFocalLength1VP {
  type: ActionTypes.SET_ABSOLUTE_FOCAL_LENGTH_1VP,
  absoluteFocalLength: number
}

export function setAbsoluteFocalLength1VP(absoluteFocalLength: number): SetAbsoluteFocalLength1VP {
  return {
    type: ActionTypes.SET_ABSOLUTE_FOCAL_LENGTH_1VP,
    absoluteFocalLength: absoluteFocalLength
  }
}

//
export interface SetReferenceDistance {
  type: ActionTypes.SET_REFERENCE_DISTANCE,
  distance: number
}

export function setReferenceDistance(distance: number): SetReferenceDistance {
  return {
    type: ActionTypes.SET_REFERENCE_DISTANCE,
    distance: distance
  }
}

//
export interface SetReferenceDistanceUnit {
  type: ActionTypes.SET_REFERENCE_DISTANCE_UNIT,
  unit: ReferenceDistanceUnit
}

export function setReferenceDistanceUnit(unit: ReferenceDistanceUnit): SetReferenceDistanceUnit {
  return {
    type: ActionTypes.SET_REFERENCE_DISTANCE_UNIT,
    unit: unit
  }
}

//
export interface SetReferenceDistanceAxis {
  type: ActionTypes.SET_REFERENCE_DISTANCE_AXIS,
  axis: Axis | null
}

export function setReferenceDistanceAxis(axis: Axis | null): SetReferenceDistanceAxis {
  return {
    type: ActionTypes.SET_REFERENCE_DISTANCE_AXIS,
    axis: axis
  }
}

//
export interface SetCameraPreset {
  type: ActionTypes.SET_CAMERA_PRESET,
  cameraPresetId: string | null
}

export function setCameraPreset(cameraPresetId: string | null): SetCameraPreset {
  return {
    type: ActionTypes.SET_CAMERA_PRESET,
    cameraPresetId: cameraPresetId
  }
}

//
export interface SetCameraSensorSize {
  type: ActionTypes.SET_CAMERA_SENSOR_SIZE,
  width: number | undefined
  height: number | undefined
}

export function setCameraSensorSize(width: number | undefined, height: number | undefined): SetCameraSensorSize {
  return {
    type: ActionTypes.SET_CAMERA_SENSOR_SIZE,
    width: width,
    height: height
  }
}

// Set principal point
export interface SetPrincipalPoint {
  type: ActionTypes.SET_PRINCIPAL_POINT
  position: Point2D
}

export function setPrincipalPoint(position: Point2D): SetPrincipalPoint {
  return {
    type: ActionTypes.SET_PRINCIPAL_POINT,
    position: position
  }
}

// Set origin
export interface SetOrigin {
  type: ActionTypes.SET_ORIGIN
  position: Point2D
}

export function setOrigin(position: Point2D): SetOrigin {
  return {
    type: ActionTypes.SET_ORIGIN,
    position: position
  }
}

// Set reference distance anchor
export interface SetReferenceDistanceAnchor {
  type: ActionTypes.SET_REFERENCE_DISTANCE_ANCHOR
  position: Point2D
}

export function setReferenceDistanceAnchor(position: Point2D): SetReferenceDistanceAnchor {
  return {
    type: ActionTypes.SET_REFERENCE_DISTANCE_ANCHOR,
    position: position
  }
}

// Adjust horizon (i.e set the position one endpoint of the horizon line)
export interface AdjustHorizon {
  type: ActionTypes.ADJUST_HORIZON,
  controlPointIndex: ControlPointPairIndex,
  position: Point2D
}

export function adjustHorizon(
  controlPointIndex: ControlPointPairIndex,
  position: Point2D
): AdjustHorizon {
  return {
    type: ActionTypes.ADJUST_HORIZON,
    controlPointIndex: controlPointIndex,
    position: position
  }
}

//
export interface AdjustFirstVanishingPoint {
  type: ActionTypes.ADJUST_FIRST_VANISHING_POINT,
  lineSegmentIndex: number,
  controlPointIndex: ControlPointPairIndex,
  position: Point2D
}

export function adjustFirstVanishingPoint(
  lineSegmentIndex: number,
  controlPointIndex: ControlPointPairIndex,
  position: Point2D
): AdjustFirstVanishingPoint {
  return {
    type: ActionTypes.ADJUST_FIRST_VANISHING_POINT,
    lineSegmentIndex: lineSegmentIndex,
    controlPointIndex: controlPointIndex,
    position: position
  }
}

//
export interface AdjustSecondVanishingPoint {
  type: ActionTypes.ADJUST_SECOND_VANISHING_POINT
  lineSegmentIndex: number
  controlPointIndex: ControlPointPairIndex
  position: Point2D
}

export function adjustSecondVanishingPoint(
  lineSegmentIndex: number,
  controlPointIndex: ControlPointPairIndex,
  position: Point2D
): AdjustSecondVanishingPoint {
  return {
    type: ActionTypes.ADJUST_SECOND_VANISHING_POINT,
    lineSegmentIndex: lineSegmentIndex,
    controlPointIndex: controlPointIndex,
    position: position
  }
}

//
export interface AdjustThirdVanishingPoint {
  type: ActionTypes.ADJUST_THIRD_VANISHING_POINT
  lineSegmentIndex: number
  controlPointIndex: ControlPointPairIndex
  position: Point2D
}

export function adjustThirdVanishingPoint(
  lineSegmentIndex: number,
  controlPointIndex: ControlPointPairIndex,
  position: Point2D
): AdjustThirdVanishingPoint {
  return {
    type: ActionTypes.ADJUST_THIRD_VANISHING_POINT,
    lineSegmentIndex: lineSegmentIndex,
    controlPointIndex: controlPointIndex,
    position: position
  }
}

//

export interface AdjustReferenceDistanceHandle {
  type: ActionTypes.ADJUST_REFERENCE_DISTANCE_HANDLE,
  handleIndex: number,
  position: number
}

export function adjustReferenceDistanceHandle(
  handleIndex: number,
  position: number
): AdjustReferenceDistanceHandle {
  return {
    type: ActionTypes.ADJUST_REFERENCE_DISTANCE_HANDLE,
    handleIndex: handleIndex,
    position: position
  }
}

// Set calibration result
export interface SetSolverResults {
  type: ActionTypes.SET_SOLVER_RESULTS,
  results: { [imageId: string]: SolverResult }
  cameraSolveInfo: { [cameraId: string]: CameraSolveInfo }
  alignment: ProjectAlignment
}

export function setSolverResults(
  results: { [imageId: string]: SolverResult },
  cameraSolveInfo: { [cameraId: string]: CameraSolveInfo } = {},
  alignment: ProjectAlignment = emptyAlignment
): SetSolverResults {
  return {
    type: ActionTypes.SET_SOLVER_RESULTS,
    results,
    cameraSolveInfo,
    alignment
  }
}

// Result display settings
export interface SetOrientationDisplayFormat {
  type: ActionTypes.SET_ORIENTATION_DISPLAY_FORMAT,
  displayFormat: OrientationFormat
}

export function setOrientationDisplayFormat(displayFormat: OrientationFormat): SetOrientationDisplayFormat {
  return {
    type: ActionTypes.SET_ORIENTATION_DISPLAY_FORMAT,
    displayFormat: displayFormat
  }
}

export interface SetPrincipalPointDisplayFormat {
  type: ActionTypes.SET_PRINCIPAL_POINT_DISPLAY_FORMAT,
  displayFormat: PrincipalPointFormat
}

export function setPrincipalPointDisplayFormat(displayFormat: PrincipalPointFormat): SetPrincipalPointDisplayFormat {
  return {
    type: ActionTypes.SET_PRINCIPAL_POINT_DISPLAY_FORMAT,
    displayFormat: displayFormat
  }
}

export interface SetFieldOfViewDisplayFormat {
  type: ActionTypes.SET_FOV_DISPLAY_FORMAT,
  displayFormat: FieldOfViewFormat
}

export function setFieldOfViewDisplayFormat(displayFormat: FieldOfViewFormat): SetFieldOfViewDisplayFormat {
  return {
    type: ActionTypes.SET_FOV_DISPLAY_FORMAT,
    displayFormat: displayFormat
  }
}

export interface SetDisplayAbsoluteFocalLength {
  type: ActionTypes.SET_DISPLAY_ABSOLUTE_FOCAL_LENGTH,
  displayAbsoluteFocalLength: boolean
}

export function SetDisplayAbsoluteFocalLength(displayAbsoluteFocalLength: boolean): SetDisplayAbsoluteFocalLength {
  return {
    type: ActionTypes.SET_DISPLAY_ABSOLUTE_FOCAL_LENGTH,
    displayAbsoluteFocalLength: displayAbsoluteFocalLength
  }
}

export interface SetSidePanelVisibility {
  type: ActionTypes.SET_SIDE_PANEL_VISIBILITY,
  panelsAreVisible: boolean
}

export function setSidePanelVisibility(panelsAreVisible: boolean): SetSidePanelVisibility {
  return {
    type: ActionTypes.SET_SIDE_PANEL_VISIBILITY,
    panelsAreVisible: panelsAreVisible
  }
}

// Define a type covering all actions
export type AppAction =
  LoadProject |
  LoadDefaultState |
  SetProjectFilePath |
  SetProjectHasUnsavedChanged |
  SetCalibrationMode |
  SetImageOpacity |
  SetOverlay3DGuide |
  AddImage |
  RemoveImage |
  SetActiveImage |
  AddCamera |
  RemoveCamera |
  RenameCamera |
  SetImageCamera |
  SetCameraFocalLengthMode |
  AddMarker |
  RemoveMarker |
  RenameMarker |
  PlaceMarker |
  UnplaceMarker |
  MoveMarker |
  SelectMarker |
  SetOriginPlaced |
  SetQuadModeEnabled |
  SetPrincipalPointMode1VP |
  SetPrincipalPointMode2VP |
  SetFirstVanishingPointAxis |
  SetSecondVanishingPointAxis |
  SetVanishingPointAxes |
  SetAbsoluteFocalLength1VP |
  SetReferenceDistanceAxis |
  SetReferenceDistanceUnit |
  SetCameraPreset |
  SetCameraSensorSize |
  SetReferenceDistance |
  SetOrigin |
  SetReferenceDistanceAnchor |
  SetPrincipalPoint |
  AdjustHorizon |
  AdjustReferenceDistanceHandle |
  AdjustFirstVanishingPoint |
  AdjustSecondVanishingPoint |
  AdjustThirdVanishingPoint |
  SetSolverResults |
  SetOrientationDisplayFormat |
  SetFieldOfViewDisplayFormat |
  SetPrincipalPointDisplayFormat |
  SetDisplayAbsoluteFocalLength |
  SetSidePanelVisibility

// A list of action types that trigger calibration result calculation
export const actionTypesTriggeringRecalculation: ActionTypes[] = [
  ActionTypes.LOAD_DEFAULT_STATE,
  ActionTypes.LOAD_PROJECT,

  ActionTypes.ADD_IMAGE,
  ActionTypes.REMOVE_IMAGE,
  ActionTypes.ADD_CAMERA,
  ActionTypes.REMOVE_CAMERA,
  ActionTypes.RENAME_CAMERA,
  ActionTypes.SET_IMAGE_CAMERA,
  ActionTypes.SET_CAMERA_FOCAL_LENGTH_MODE,
  ActionTypes.ADD_MARKER,
  ActionTypes.REMOVE_MARKER,
  ActionTypes.PLACE_MARKER,
  ActionTypes.UNPLACE_MARKER,
  ActionTypes.MOVE_MARKER,
  ActionTypes.SET_ORIGIN_PLACED,
  ActionTypes.SET_CALIBRATION_MODE,

  ActionTypes.SET_QUAD_MODE_ENABLED,
  ActionTypes.SET_REFERENCE_DISTANCE,
  ActionTypes.SET_REFERENCE_DISTANCE_UNIT,
  ActionTypes.SET_REFERENCE_DISTANCE_AXIS,
  ActionTypes.SET_CAMERA_PRESET,
  ActionTypes.SET_CAMERA_SENSOR_SIZE,

  ActionTypes.SET_PRINCIPAL_POINT_MODE_1VP,
  ActionTypes.SET_PRINCIPAL_POINT_MODE_2VP,
  ActionTypes.SET_FIRST_VANISHING_POINT_AXIS,
  ActionTypes.SET_SECOND_VANISHING_POINT_AXIS,
  ActionTypes.SET_VANISHING_POINT_AXES,

  ActionTypes.SET_ABSOLUTE_FOCAL_LENGTH_1VP,
  ActionTypes.SET_PRINCIPAL_POINT,
  ActionTypes.SET_ORIGIN,
  ActionTypes.SET_REFERENCE_DISTANCE_ANCHOR,
  ActionTypes.ADJUST_HORIZON,
  ActionTypes.ADJUST_FIRST_VANISHING_POINT,
  ActionTypes.ADJUST_SECOND_VANISHING_POINT,
  ActionTypes.ADJUST_THIRD_VANISHING_POINT,
  ActionTypes.ADJUST_REFERENCE_DISTANCE_HANDLE
]

export const actionTypesSettingNeedsSaveFlag: ActionTypes[] = [
  ActionTypes.SET_CALIBRATION_MODE,
  ActionTypes.SET_IMAGE_OPACITY,
  ActionTypes.SET_OVERLAY_3D_GUIDE,

  ActionTypes.ADD_IMAGE,
  ActionTypes.REMOVE_IMAGE,
  ActionTypes.ADD_CAMERA,
  ActionTypes.REMOVE_CAMERA,
  ActionTypes.RENAME_CAMERA,
  ActionTypes.SET_IMAGE_CAMERA,
  ActionTypes.SET_CAMERA_FOCAL_LENGTH_MODE,
  ActionTypes.ADD_MARKER,
  ActionTypes.REMOVE_MARKER,
  ActionTypes.RENAME_MARKER,
  ActionTypes.PLACE_MARKER,
  ActionTypes.UNPLACE_MARKER,
  ActionTypes.MOVE_MARKER,
  ActionTypes.SET_ORIGIN_PLACED,

  ActionTypes.SET_QUAD_MODE_ENABLED,
  ActionTypes.SET_REFERENCE_DISTANCE,
  ActionTypes.SET_REFERENCE_DISTANCE_UNIT,
  ActionTypes.SET_REFERENCE_DISTANCE_AXIS,
  ActionTypes.SET_CAMERA_PRESET,
  ActionTypes.SET_CAMERA_SENSOR_SIZE,

  ActionTypes.SET_PRINCIPAL_POINT_MODE_1VP,
  ActionTypes.SET_PRINCIPAL_POINT_MODE_2VP,
  ActionTypes.SET_FIRST_VANISHING_POINT_AXIS,
  ActionTypes.SET_SECOND_VANISHING_POINT_AXIS,
  ActionTypes.SET_VANISHING_POINT_AXES,

  ActionTypes.SET_ABSOLUTE_FOCAL_LENGTH_1VP,

  ActionTypes.SET_PRINCIPAL_POINT,
  ActionTypes.SET_ORIGIN,
  ActionTypes.SET_REFERENCE_DISTANCE_ANCHOR,
  ActionTypes.ADJUST_HORIZON,
  ActionTypes.ADJUST_FIRST_VANISHING_POINT,
  ActionTypes.ADJUST_SECOND_VANISHING_POINT,
  ActionTypes.ADJUST_THIRD_VANISHING_POINT,
  ActionTypes.ADJUST_REFERENCE_DISTANCE_HANDLE,

  ActionTypes.SET_PRINCIPAL_POINT_DISPLAY_FORMAT,
  ActionTypes.SET_FOV_DISPLAY_FORMAT,
  ActionTypes.SET_ORIENTATION_DISPLAY_FORMAT,
  ActionTypes.SET_DISPLAY_ABSOLUTE_FOCAL_LENGTH
]
