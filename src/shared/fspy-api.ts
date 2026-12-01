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

// The API the preload script exposes to the renderer as `window.fspy`.
// The renderer runs sandboxed with context isolation, so everything that
// needs Node or Electron main process APIs goes through here.

export interface AppInfo {
  version: string
  exampleProjectPath: string
}

export type ReadProjectFileResult =
  // version is the file format version; images holds the image data in project order
  | { ok: true, version: number, stateJson: string, images: Uint8Array[] }
  | { ok: false, error: 'notProjectFile' | 'readFailed' }
  | { ok: false, error: 'unsupportedVersion', version: number }

export interface FspyAPI {
  readonly appInfo: AppInfo
  /** The file system path of a File, e.g. one that was dropped on the window */
  getPathForFile(file: File): string
  readFile(path: string): Promise<Uint8Array>
  isProjectFile(path: string): Promise<boolean>
  readProjectFile(path: string): Promise<ReadProjectFileResult>
  writeProjectFile(path: string, stateJson: string, images: Uint8Array[]): Promise<void>
  showErrorBox(title: string, content: string): void
  writeClipboardText(text: string): void
  /** Send a message from ../gui/ipc-messages to the main process */
  send(channel: string, message?: unknown): void
  /** Listen for a message from ../main/ipc-messages. Returns an unsubscribe function */
  on(channel: string, listener: (message: any) => void): () => void
}

// Channels used by the request/response style calls above
export const IpcChannel = {
  getAppInfo: 'fspy:getAppInfo',
  readFile: 'fspy:readFile',
  isProjectFile: 'fspy:isProjectFile',
  readProjectFile: 'fspy:readProjectFile',
  writeProjectFile: 'fspy:writeProjectFile',
  showErrorBox: 'fspy:showErrorBox',
  writeClipboardText: 'fspy:writeClipboardText'
} as const
