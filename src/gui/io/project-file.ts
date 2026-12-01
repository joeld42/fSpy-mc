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

import store from '../store/store'
import SavedState from './saved-state'
import { SavedProject, SavedImage } from './saved-project'
import { AppAction, loadProject, setProjectFilePath } from '../actions'
import { Dispatch } from 'redux'
import { loadImageAsync } from './util'
import { defaultResultDisplaySettings } from '../defaults/result-display-settings'
import { defaultSolverResult } from '../defaults/solver-result'
import { defaultImageState } from '../defaults/image-state'
import { newImageId, cameraSettingsFromImage, defaultCameraName, newCameraId } from '../defaults/image-document'
import { effectiveImage } from '../store/selectors'
import { CameraConfig } from '../types/camera-config'
import { readExif } from './exif'
import { cameraPresets } from '../solver/camera-presets'
import { ReferenceDistanceUnit } from '../types/calibration-settings'
import { ImageDocument } from '../types/image-document'
import { ImageState } from '../types/image-state'

// The binary file format itself is handled by src/main/project-file-io.ts,
// accessed through the preload API
export default class ProjectFile {
  static readonly PROJECT_FILE_EXTENSION = 'fspy'

  static getStateToSave(): { project: SavedProject, imageData: Uint8Array[] } {
    const state = store.getState()
    const project: SavedProject = {
      activeImageIndex: Math.max(0, state.images.findIndex(image => image.id === state.activeImageId)),
      resultDisplaySettings: state.resultDisplaySettings,
      cameras: state.cameras,
      markers: state.markers,
      markerWorldPositions: state.alignment.markerWorldPositions,
      // Saved with the camera settings merged in
      images: state.images.map(stored => effectiveImage(state, stored)).map((image): SavedImage => ({
        id: image.id,
        cameraId: image.cameraId,
        fileName: image.fileName,
        markerPositions: image.markerPositions,
        originIsPlaced: image.originIsPlaced,
        exif: image.exif,
        alignmentStatus: state.alignment.images[image.id]?.status,
        imageWidth: image.image.width,
        imageHeight: image.image.height,
        globalSettings: image.globalSettings,
        calibrationSettingsBase: image.calibrationSettingsBase,
        calibrationSettings1VP: image.calibrationSettings1VP,
        calibrationSettings2VP: image.calibrationSettings2VP,
        controlPointsStateBase: image.controlPointsStateBase,
        controlPointsState1VP: image.controlPointsState1VP,
        controlPointsState2VP: image.controlPointsState2VP,
        cameraParameters: image.solverResult.cameraParameters
      }))
    }
    const imageData = state.images.map(image => image.image.data ?? new Uint8Array(0))
    return { project, imageData }
  }

  static async save(path: string, dispatch: Dispatch<AppAction>) {
    if (!path.endsWith('.' + this.PROJECT_FILE_EXTENSION)) {
      path += '.' + this.PROJECT_FILE_EXTENSION
    }

    const { project, imageData } = this.getStateToSave()
    try {
      await window.fspy.writeProjectFile(path, JSON.stringify(project), imageData)
    } catch (error) {
      window.fspy.showErrorBox('Failed to save project', String(error))
      return
    }
    dispatch(setProjectFilePath(path))
  }

  static loadExample(dispatch: Dispatch<AppAction>) {
    return this.load(window.fspy.appInfo.exampleProjectPath, dispatch, true)
  }

  static async load(path: string, dispatch: Dispatch<AppAction>, isExampleProject: boolean) {
    const result = await window.fspy.readProjectFile(path)
    if (!result.ok) {
      switch (result.error) {
        case 'notProjectFile':
          window.fspy.showErrorBox(// TODO: proper modal
            'Failed to load project',
            'This does not appear to be a valid project file'
          )
          break
        case 'readFailed':
          window.fspy.showErrorBox(// TODO: proper modal
            'Failed to load project',
            'Could not read the project file. It may be damaged.'
          )
          break
        case 'unsupportedVersion':
          window.fspy.showErrorBox(// TODO: proper modal
            'Failed to load project',
            'Version ' + result.version + ' project files are not compatible with this version of fSpy.'
          )
          break
      }
      return
    }

    let project: SavedProject
    try {
      project = result.version === 1
        ? this.projectFromVersion1(JSON.parse(result.stateJson), result.images.length > 0)
        : JSON.parse(result.stateJson)
    } catch {
      window.fspy.showErrorBox('Failed to load project', 'The project data could not be read')
      return
    }

    const savedImages = project.images.map(saved => this.migrate(saved))
    const cameras = project.cameras?.length
      ? project.cameras.map(camera => this.migrateCamera(camera))
      : this.camerasFromImageSettings(savedImages)

    let images: ImageDocument[]
    try {
      images = await Promise.all(savedImages.map(async (saved, i) => {
        return this.imageDocument(saved, await this.imageState(result.images[i]))
      }))
    } catch {
      window.fspy.showErrorBox(
        'Failed to load image data',
        'Could not load the image data contained in the project file'
      )
      return
    }

    // The project has one unit (older files could have one per image)
    const unit = images[0]?.calibrationSettingsBase.referenceDistanceUnit
    if (unit) {
      images = images.map(image => image.calibrationSettingsBase.referenceDistanceUnit === unit
        ? image
        : { ...image, calibrationSettingsBase: { ...image.calibrationSettingsBase, referenceDistanceUnit: unit } })
    }

    dispatch(loadProject(
      images,
      images[project.activeImageIndex]?.id ?? null,
      cameras,
      project.markers ?? [],
      { ...defaultResultDisplaySettings, ...project.resultDisplaySettings },
      path,
      isExampleProject
    ))
  }

  /** A version 1 file holds a single image project */
  private static projectFromVersion1(state: SavedState, hasImageData: boolean): SavedProject {
    return {
      activeImageIndex: 0,
      resultDisplaySettings: state.resultDisplaySettings,
      images: hasImageData
        ? [{
            ...state,
            id: newImageId(),
            fileName: null,
            imageWidth: null,
            imageHeight: null
          }]
        : []
    }
  }

  private static async imageState(data: Uint8Array | undefined): Promise<ImageState> {
    if (!data || data.length === 0) {
      return defaultImageState
    }
    const { width, height, url } = await loadImageAsync(data)
    return { width, height, url, data }
  }

  /**
   * Files saved before cameras existed store camera settings in each image.
   * Create a camera for each distinct set of settings, and assign the images
   * to them (sets cameraId)
   */
  private static camerasFromImageSettings(images: SavedImage[]): CameraConfig[] {
    const cameras: CameraConfig[] = []
    const cameraIdBySettings = new Map<string, string>()
    for (const image of images) {
      const settings = cameraSettingsFromImage(image)
      const key = JSON.stringify(settings)
      let cameraId = cameraIdBySettings.get(key)
      if (!cameraId) {
        cameraId = newCameraId()
        cameras.push({ ...settings, id: cameraId, name: defaultCameraName(settings, cameras) })
        cameraIdBySettings.set(key, cameraId)
      }
      image.cameraId = cameraId
    }
    return cameras
  }

  private static migrateCamera(camera: CameraConfig): CameraConfig {
    // Make sure the preset still exists
    const presetId = camera.cameraData.presetId
    if (presetId && cameraPresets[presetId] === undefined) {
      return { ...camera, cameraData: { ...camera.cameraData, presetId: null, presetData: null } }
    }
    return camera
  }

  private static imageDocument(saved: SavedImage, image: ImageState): ImageDocument {
    return {
      id: saved.id || newImageId(),
      cameraId: saved.cameraId ?? '',
      markerPositions: saved.markerPositions ?? {},
      originIsPlaced: saved.originIsPlaced ?? true,
      // Older files don't have it: read it from the image data
      exif: saved.exif !== undefined ? saved.exif : (image.data ? readExif(image.data) : null),
      fileName: saved.fileName ?? null,
      image,
      globalSettings: saved.globalSettings,
      calibrationSettingsBase: saved.calibrationSettingsBase,
      calibrationSettings1VP: saved.calibrationSettings1VP,
      calibrationSettings2VP: saved.calibrationSettings2VP,
      controlPointsStateBase: saved.controlPointsStateBase,
      controlPointsState1VP: saved.controlPointsState1VP,
      controlPointsState2VP: saved.controlPointsState2VP,
      // Recomputed by the solver once loaded
      solverResult: defaultSolverResult
    }
  }

  /** Upgrades per-image state saved by older versions of fSpy */
  private static migrate(saved: SavedImage): SavedImage {
    const loadedState = structuredClone(saved)

    // Earlier versions had yards as a reference distance unit. Switch to feet
    // if that's the case
    const distanceUnitString = loadedState.calibrationSettingsBase.referenceDistanceUnit.toString()
    if (distanceUnitString == 'Yards') {
      loadedState.calibrationSettingsBase.referenceDistanceUnit = ReferenceDistanceUnit.Feet
      loadedState.calibrationSettingsBase.referenceDistance *= 3.0 // 3 feet per yard
    }

    // Make sure the stored camera preset still exists. If not, fall back to
    // custom camera preset
    const cameraPresetId = loadedState.calibrationSettingsBase.cameraData.presetId
    if (cameraPresetId) {
      if (cameraPresets[cameraPresetId] === undefined) {
        loadedState.calibrationSettingsBase.cameraData.presetId = null
      }
    }

    // Fix old files not storing camera preset data
    if (loadedState.calibrationSettingsBase.cameraData.presetData === undefined) {
      loadedState.calibrationSettingsBase.cameraData.presetData = null
      const presetId = loadedState.calibrationSettingsBase.cameraData.presetId
      if (presetId) {
        const preset = cameraPresets[presetId]
        if (preset) {
          loadedState.calibrationSettingsBase.cameraData.presetData = preset
        }
      }
    }

    return loadedState
  }
}
