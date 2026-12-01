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

// Reading and writing of the binary .fspy container format. See
// project_file_format.md. Runs in the main process; the renderer
// reaches it through the preload API.

import { openSync, readSync, closeSync, readFileSync, writeFileSync } from 'fs'
import { ReadProjectFileResult } from '../shared/fspy-api'

export const PROJECT_FILE_ID = 'fspy'
export const PROJECT_FILE_VERSION = 1
export const EXAMPLE_PROJECT_FILENAME = 'example.fspy'

const HEADER_SIZE = 16

export function isProjectFile(path: string): boolean {
  let file: number
  try {
    file = openSync(path, 'r')
  } catch {
    return false
  }

  const buffer = Buffer.alloc(4)
  try {
    readSync(file, buffer, 0, 4, 0)
  } finally {
    closeSync(file)
  }
  return buffer.toString('latin1') === PROJECT_FILE_ID
}

export function readProjectFile(path: string): ReadProjectFileResult {
  if (!isProjectFile(path)) {
    return { ok: false, error: 'notProjectFile' }
  }

  let buffer: Buffer
  try {
    buffer = readFileSync(path)
  } catch {
    return { ok: false, error: 'readFailed' }
  }

  const version = buffer.readUInt32LE(4)
  if (version !== PROJECT_FILE_VERSION) {
    return { ok: false, error: 'unsupportedVersion', version }
  }

  const stateSize = buffer.readUInt32LE(8)
  const imageSize = buffer.readUInt32LE(12)
  const stateJson = buffer.subarray(HEADER_SIZE, HEADER_SIZE + stateSize).toString()
  const imageData = imageSize > 0 ? new Uint8Array(buffer.subarray(HEADER_SIZE + stateSize)) : null
  return { ok: true, stateJson, imageData }
}

export function writeProjectFile(path: string, stateJson: string, imageData: Uint8Array | null) {
  const stateBuffer = Buffer.from(stateJson)
  const header = Buffer.alloc(HEADER_SIZE)
  header.write(PROJECT_FILE_ID, 0, 'latin1')
  header.writeUInt32LE(PROJECT_FILE_VERSION, 4)
  header.writeUInt32LE(stateBuffer.length, 8)
  header.writeUInt32LE(imageData ? imageData.length : 0, 12)

  const parts: Uint8Array[] = [header, stateBuffer]
  if (imageData) {
    parts.push(imageData)
  }
  writeFileSync(path, Buffer.concat(parts))
}
