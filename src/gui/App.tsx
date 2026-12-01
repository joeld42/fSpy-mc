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
import ControlPointsContainer from './containers/control-points-container'
import ResultContainer from './containers/result-container'
import SettingsContainer from './containers/settings-container'

import { StoreState } from './types/store-state'
import { connect } from 'react-redux'
import { AppAction, loadDefaultState, setSidePanelVisibility } from './actions'
import { UIState } from './types/ui-state'
import ImageStripContainer from './containers/image-strip-container'
import { activeImage, hasImages } from './store/selectors'
import { addImagesFromPaths } from './io/add-images'
import { NewProjectMessage, OpenProjectMessage, SaveProjectMessage, SaveProjectAsMessage, OpenImageMessage, ExportMessage, ExportType, SetSidePanelVisibilityMessage } from '../main/ipc-messages'
import ProjectFile from './io/project-file'
import { SpecifyProjectPathMessage, OpenDroppedProjectMessage, SpecifyExportPathMessage } from './ipc-messages'
import store from './store/store'
import SplashScreen from './components/splash-screen'
import { Dispatch } from 'redux'

interface AppProps {
  uiState: UIState,
  hasImages: boolean,
  onImageFilesDropped(imagePaths: string[]): void
  onProjectFileDropped(imagePath: string): void
  onOpenExampleProjectPressed(): void

  onNewProjectIPCMessage(): void
  onOpenProjectIPCMessage(filePath: string, isExampleProject: boolean): void
  onSaveProjectAsIPCMessage(filePath: string): void
  onOpenImageIPCMessage(imagePaths: string[]): void
  onExportIPCMessage(exportType: ExportType): void
  onSetSidePanelVisibilityIPCMessage(panelsAreVisible: boolean): void
}

class App extends React.PureComponent<AppProps> {

  constructor(props: AppProps) {
    super(props)
  }

  componentDidMount() {
    this.registerIPCHandlers()

    document.ondragover = (ev) => {
      ev.preventDefault()
      return false
    }

    document.ondragenter = (ev) => {
      ev.preventDefault()
      return false
    }

    document.ondragleave = (ev) => {
      ev.preventDefault()
      return false
    }

    document.ondrop = (ev) => {
      if (ev.dataTransfer != null) {
        const filePaths = [...ev.dataTransfer.files].map(file => window.fspy.getPathForFile(file))
        this.handleDroppedFiles(filePaths).catch(console.error)
        ev.preventDefault()
        return false
      }
      return true
    }
  }

  // A dropped project file opens that project. Otherwise all dropped
  // files are added to the current project as images
  private async handleDroppedFiles(filePaths: string[]) {
    for (const filePath of filePaths) {
      if (await window.fspy.isProjectFile(filePath)) {
        this.props.onProjectFileDropped(filePath)
        return
      }
    }
    if (filePaths.length > 0) {
      this.props.onImageFilesDropped(filePaths)
    }
  }

  render() {
    const panelsAreVisible = this.props.uiState.sidePanelsAreVisible
    return (
      <div id='app-container'>
        <SettingsContainer isVisible={panelsAreVisible} />
        <div id='center-column'>
          <ControlPointsContainer />
          {panelsAreVisible && this.props.hasImages ? <ImageStripContainer /> : null}
        </div>
        <ResultContainer isVisible={panelsAreVisible} />
        { !this.props.hasImages ? (<SplashScreen onClickedLoadExampleProject={this.props.onOpenExampleProjectPressed} />) : null }
      </div>
    )
  }

  private registerIPCHandlers() {
    window.fspy.on(NewProjectMessage.type, (_: NewProjectMessage) => {
      this.props.onNewProjectIPCMessage()
    })

    window.fspy.on(OpenProjectMessage.type, (message: OpenProjectMessage) => {
      this.props.onOpenProjectIPCMessage(message.filePath, message.isExampleProject)
    })

    window.fspy.on(SaveProjectMessage.type, (_: SaveProjectMessage) => {
      if (this.props.uiState.projectFilePath) {
        this.props.onSaveProjectAsIPCMessage(this.props.uiState.projectFilePath)
      } else {
        window.fspy.send(SpecifyProjectPathMessage.type, new SpecifyProjectPathMessage())
      }
    })

    window.fspy.on(SaveProjectAsMessage.type, (message: SaveProjectAsMessage) => {
      this.props.onSaveProjectAsIPCMessage(message.filePath)
    })

    window.fspy.on(OpenImageMessage.type, (message: OpenImageMessage) => {
      this.props.onOpenImageIPCMessage(message.filePaths)
    })

    window.fspy.on(ExportMessage.type, (message: ExportMessage) => {
      this.props.onExportIPCMessage(message.exportType)
    })

    window.fspy.on(SetSidePanelVisibilityMessage.type, (message: SetSidePanelVisibilityMessage) => {
      this.props.onSetSidePanelVisibilityIPCMessage(message.panelsAreVisible)
    })
  }
}

export function mapStateToProps(state: StoreState) {
  return {
    uiState: state.uiState,
    hasImages: hasImages(state)
  }
}

export function mapDispatchToProps(dispatch: Dispatch<AppAction>) {
  return {
    onImageFilesDropped: (imagePaths: string[]) => {
      addImagesFromPaths(imagePaths, dispatch).catch(console.error)
    },
    onProjectFileDropped: (projectPath: string) => {
      window.fspy.send(
        OpenDroppedProjectMessage.type,
        new OpenDroppedProjectMessage(projectPath)
      )
    },
    onOpenExampleProjectPressed: () => {
      ProjectFile.loadExample(dispatch).catch(console.error)
    },
    onNewProjectIPCMessage: () => {
      dispatch(loadDefaultState())
    },
    onOpenProjectIPCMessage: (filePath: string, isExampleProject: boolean) => {
      ProjectFile.load(filePath, dispatch, isExampleProject).catch(console.error)
    },
    onSaveProjectAsIPCMessage: (filePath: string) => {
      ProjectFile.save(filePath, dispatch).catch(console.error)
    },
    onOpenImageIPCMessage: (imagePaths: string[]) => {
      addImagesFromPaths(imagePaths, dispatch).catch(console.error)
    },
    onOpenExampleProjectIPCMessage: () => {
      ProjectFile.loadExample(dispatch).catch(console.error)
    },
    onExportIPCMessage: (exportType: ExportType) => {
      let dataToExport: any | null = null
      // TODO: export all images (new multi-image export format)
      const image = activeImage(store.getState())
      switch (exportType) {
        case ExportType.CameraParametersJSON:
          const cameraParameters = image.solverResult.cameraParameters
          if (cameraParameters) {
            dataToExport = JSON.stringify(cameraParameters, null, 2)
          }
          break
        case ExportType.ProjectImage:
          dataToExport = image.image.data
          break
      }

      if (dataToExport) {
        window.fspy.send(
          SpecifyExportPathMessage.type,
          new SpecifyExportPathMessage(exportType, dataToExport)
        )
      }
    },
    onSetSidePanelVisibilityIPCMessage: (panelsAreVisible: boolean) => {
      dispatch(setSidePanelVisibility(panelsAreVisible))
    }
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(App)
