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

import { contextBridge, ipcRenderer, webUtils, IpcRendererEvent } from 'electron'
import { FspyAPI, IpcChannel, AppInfo } from '../shared/fspy-api'
import {
  SpecifyProjectPathMessage,
  RequestAddImagesMessage,
  SpecifyExportPathMessage,
  OpenDroppedProjectMessage,
  SetDocumentStateMessage
} from '../gui/ipc-messages'
import {
  NewProjectMessage,
  OpenProjectMessage,
  SaveProjectMessage,
  SaveProjectAsMessage,
  OpenImageMessage,
  SetSidePanelVisibilityMessage,
  ExportMessage
} from '../main/ipc-messages'

// Only these message types may cross the bridge
const rendererToMainChannels = new Set<string>([
  SpecifyProjectPathMessage.type,
  RequestAddImagesMessage.type,
  SpecifyExportPathMessage.type,
  OpenDroppedProjectMessage.type,
  SetDocumentStateMessage.type
])

const mainToRendererChannels = new Set<string>([
  NewProjectMessage.type,
  OpenProjectMessage.type,
  SaveProjectMessage.type,
  SaveProjectAsMessage.type,
  OpenImageMessage.type,
  SetSidePanelVisibilityMessage.type,
  ExportMessage.type
])

const appInfo: AppInfo = ipcRenderer.sendSync(IpcChannel.getAppInfo)

const api: FspyAPI = {
  appInfo,
  getPathForFile: (file) => webUtils.getPathForFile(file),
  readFile: (path) => ipcRenderer.invoke(IpcChannel.readFile, path),
  isProjectFile: (path) => ipcRenderer.invoke(IpcChannel.isProjectFile, path),
  readProjectFile: (path) => ipcRenderer.invoke(IpcChannel.readProjectFile, path),
  writeProjectFile: (path, stateJson, images) =>
    ipcRenderer.invoke(IpcChannel.writeProjectFile, path, stateJson, images),
  showErrorBox: (title, content) => ipcRenderer.send(IpcChannel.showErrorBox, title, content),
  writeClipboardText: (text) => ipcRenderer.send(IpcChannel.writeClipboardText, text),
  send: (channel, message) => {
    if (!rendererToMainChannels.has(channel)) {
      throw new Error(`fspy.send: unknown channel '${channel}'`)
    }
    ipcRenderer.send(channel, message)
  },
  on: (channel, listener) => {
    if (!mainToRendererChannels.has(channel)) {
      throw new Error(`fspy.on: unknown channel '${channel}'`)
    }
    const wrapped = (_: IpcRendererEvent, message: unknown) => listener(message)
    ipcRenderer.on(channel, wrapped)
    return () => { ipcRenderer.removeListener(channel, wrapped) }
  }
}

contextBridge.exposeInMainWorld('fspy', api)
