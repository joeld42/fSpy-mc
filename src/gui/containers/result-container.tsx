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

import * as React from 'react'
import { connect } from 'react-redux'

import { AppAction, setCameraPreset, setCameraSensorSize, setFieldOfViewDisplayFormat, setOrientationDisplayFormat, setPrincipalPointDisplayFormat, SetDisplayAbsoluteFocalLength } from '../actions'

import { ImageState } from '../types/image-state'
import { StoreState } from '../types/store-state'
import { activeImage, rawActiveImage, activeCamera } from '../store/selectors'
import { exifRelativeFocalLength } from '../solver/project-solver'
import { focalLength35mmFromRelative } from '../io/exif'
import ResultPanel from '../components/result-panel/result-panel'
import { SolverResult } from '../solver/solver-result'
import { CalibrationSettingsBase } from '../types/calibration-settings'
import { GlobalSettings } from '../types/global-settings'
import { FieldOfViewFormat, OrientationFormat, PrincipalPointFormat, ResultDisplaySettings } from '../types/result-display-settings'
import { Dispatch } from 'redux'

interface ResultContainerProps {
  isVisible: boolean
  globalSettings: GlobalSettings
  calibrationSettings: CalibrationSettingsBase
  solverResult: SolverResult
  resultDisplaySettings: ResultDisplaySettings
  image: ImageState
  exifFocalLength35mm: number | null

  onCameraPresetChange(cameraPreset: string | null): void
  onSensorSizeChange(width: number | undefined, height: number | undefined): void
  onFieldOfViewDisplayFormatChanged(displayFormat: FieldOfViewFormat): void
  onOrientationDisplayFormatChanged(displayFormat: OrientationFormat): void
  onPrincipalPointDisplayFormatChanged(displayFormat: PrincipalPointFormat): void
  onDisplayAbsoluteFocalLengthChanged(enabled: boolean): void
}

class ResultContainer extends React.PureComponent<ResultContainerProps> {
  render() {
    if (!this.props.isVisible) {
      return null
    }

    return (
      <ResultPanel
        globalSettings={this.props.globalSettings}
        calibrationSettings={this.props.calibrationSettings}
        solverResult={this.props.solverResult}
        resultDisplaySettings={this.props.resultDisplaySettings}
        image={this.props.image}
        exifFocalLength35mm={this.props.exifFocalLength35mm}
        onCameraPresetChange={this.props.onCameraPresetChange}
        onSensorSizeChange={this.props.onSensorSizeChange}
        onFieldOfViewDisplayFormatChanged={this.props.onFieldOfViewDisplayFormatChanged}
        onOrientationDisplayFormatChanged={this.props.onOrientationDisplayFormatChanged}
        onPrincipalPointDisplayFormatChanged={this.props.onPrincipalPointDisplayFormatChanged}
        onDisplayAbsoluteFocalLengthChanged={this.props.onDisplayAbsoluteFocalLengthChanged}
      />
    )
  }
}

/** The active photo's EXIF focal length as a 35 mm equivalent, if known */
function exifFocalLength35mm(state: StoreState): number | null {
  const image = rawActiveImage(state)
  if (!image || !image.image.width || !image.image.height) {
    return null
  }
  const relative = exifRelativeFocalLength(image, activeCamera(state))
  return relative !== null ? focalLength35mmFromRelative(relative, image.image.width, image.image.height) : null
}

export function mapStateToProps(state: StoreState) {
  const image = activeImage(state)
  return {
    globalSettings: image.globalSettings,
    calibrationSettings: image.calibrationSettingsBase,
    calibrationMode: image.globalSettings.calibrationMode,
    solverResult: image.solverResult,
    resultDisplaySettings: state.resultDisplaySettings,
    image: image.image,
    exifFocalLength35mm: exifFocalLength35mm(state)
  }
}

export function mapDispatchToProps(dispatch: Dispatch<AppAction>) {
  return {
    onCameraPresetChange: (cameraPreset: string | null) => {
      dispatch(setCameraPreset(cameraPreset))
    },
    onSensorSizeChange: (width: number | undefined, height: number | undefined) => {
      dispatch(setCameraSensorSize(width, height))
    },
    onFieldOfViewDisplayFormatChanged: (displayFormat: FieldOfViewFormat) => {
      dispatch(setFieldOfViewDisplayFormat(displayFormat))
    },
    onOrientationDisplayFormatChanged: (displayFormat: OrientationFormat) => {
      dispatch(setOrientationDisplayFormat(displayFormat))
    },
    onPrincipalPointDisplayFormatChanged: (displayFormat: PrincipalPointFormat) => {
      dispatch(setPrincipalPointDisplayFormat(displayFormat))
    },
    onDisplayAbsoluteFocalLengthChanged: (enabled: boolean) => {
      dispatch(SetDisplayAbsoluteFocalLength(enabled))
    }
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(ResultContainer)
