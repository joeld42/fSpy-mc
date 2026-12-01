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
//
// Version 1: one image.  Version 2: any number of images.
// Both versions are read; version 2 is always written.

import { openSync, readSync, closeSync, readFileSync, writeFileSync } from 'fs'
import { ReadProjectFileResult } from '../shared/fspy-api'

export const PROJECT_FILE_ID = 'fspy'
export const PROJECT_FILE_VERSION = 2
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

  try {
    const version = buffer.readUInt32LE(4)
    const stateSize = buffer.readUInt32LE(8)
    const stateJson = buffer.subarray(HEADER_SIZE, HEADER_SIZE + stateSize).toString()
    let offset = HEADER_SIZE + stateSize

    if (version === 1) {
      // Header field 3 is the size of the single image (0 = no image)
      const imageSize = buffer.readUInt32LE(12)
      const images = imageSize > 0 ? [copy(buffer.subarray(offset, offset + imageSize))] : []
      return { ok: true, version, stateJson, images }
    }

    if (version === 2) {
      // Header field 3 is the image count; each image is a uint32 size
      // followed by the image data
      const imageCount = buffer.readUInt32LE(12)
      const images: Uint8Array[] = []
      for (let i = 0; i < imageCount; i++) {
        const size = buffer.readUInt32LE(offset)
        offset += 4
        if (offset + size > buffer.length) {
          return { ok: false, error: 'readFailed' }
        }
        images.push(copy(buffer.subarray(offset, offset + size)))
        offset += size
      }
      return { ok: true, version, stateJson, images }
    }

    return { ok: false, error: 'unsupportedVersion', version }
  } catch {
    // Truncated file
    return { ok: false, error: 'readFailed' }
  }
}

export function writeProjectFile(path: string, stateJson: string, images: Uint8Array[]) {
  const stateBuffer = Buffer.from(stateJson)
  const header = Buffer.alloc(HEADER_SIZE)
  header.write(PROJECT_FILE_ID, 0, 'latin1')
  header.writeUInt32LE(PROJECT_FILE_VERSION, 4)
  header.writeUInt32LE(stateBuffer.length, 8)
  header.writeUInt32LE(images.length, 12)

  const parts: Uint8Array[] = [header, stateBuffer]
  for (const image of images) {
    const size = Buffer.alloc(4)
    size.writeUInt32LE(image.length, 0)
    parts.push(size, image)
  }
  writeFileSync(path, Buffer.concat(parts))
}

// Copy out of the file buffer so IPC doesn't serialize the whole file per image
function copy(data: Buffer): Uint8Array {
  return new Uint8Array(data)
}
