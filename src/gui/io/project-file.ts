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
import { StoreState } from '../types/store-state'
import SavedState from './saved-state'
import { AppAction, loadState, setProjectFilePath } from '../actions'
import { Dispatch } from 'redux'
import { loadImage } from './util'
import { defaultResultDisplaySettings } from '../defaults/result-display-settings'
import { cameraPresets } from '../solver/camera-presets'
import { ReferenceDistanceUnit } from '../types/calibration-settings'

// The binary file format itself is handled by src/main/project-file-io.ts,
// accessed through the preload API
export default class ProjectFile {
  static readonly PROJECT_FILE_EXTENSION = 'fspy'

  static getStateToSave(): SavedState {
    let storeState: StoreState = store.getState()
    return {
      globalSettings: storeState.globalSettings,
      calibrationSettingsBase: storeState.calibrationSettingsBase,
      calibrationSettings1VP: storeState.calibrationSettings1VP,
      calibrationSettings2VP: storeState.calibrationSettings2VP,
      controlPointsStateBase: storeState.controlPointsStateBase,
      controlPointsState1VP: storeState.controlPointsState1VP,
      controlPointsState2VP: storeState.controlPointsState2VP,
      cameraParameters: storeState.solverResult.cameraParameters,
      resultDisplaySettings: storeState.resultDisplaySettings
    }
  }

  static async save(path: string, dispatch: Dispatch<AppAction>) {
    if (!path.endsWith('.' + this.PROJECT_FILE_EXTENSION)) {
      path += '.' + this.PROJECT_FILE_EXTENSION
    }

    let storeState: StoreState = store.getState()
    let stateJsonString = JSON.stringify(this.getStateToSave())

    try {
      await window.fspy.writeProjectFile(path, stateJsonString, storeState.image.data)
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
            'Failed to load image data',
            'Could not load the image data contained in the project file'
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

    let loadedState: SavedState = JSON.parse(result.stateJson)
    if (loadedState.cameraParameters === undefined) {
      loadedState.cameraParameters = null
    }
    if (loadedState.resultDisplaySettings === undefined) {
      loadedState.resultDisplaySettings = defaultResultDisplaySettings
    }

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

    const imageData = result.imageData
    if (imageData) {
      // There is image data in the project file. Load the image and then load
      // the state
      loadImage(
        imageData,
        (width: number, height: number, url: string) => {
          dispatch(
            loadState(
              loadedState,
              {
                width: width,
                height: height,
                data: imageData,
                url: url
              },
              path,
              isExampleProject
            )
          )
        },
        () => {
          window.fspy.showErrorBox(
            'Failed to load image data',
            'Could not load the image data contained in the project file'
          )
        }
      )
    } else {
      // There is no image data in the project file. Load the state
      // and blank image data
      dispatch(
        loadState(
          loadedState,
          {
            width: null,
            height: null,
            data: null,
            url: null
          },
          path,
          isExampleProject
        )
      )
    }
  }
}
