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

import { Dispatch } from 'redux'
import { AppAction, addImage } from '../actions'
import { loadImageAsync } from './util'
import { readExif } from './exif'

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

/**
 * Loads image files and adds each one to the project, in order. The last
 * one added becomes the active image. Files that fail to load are reported
 * in a single error dialog.
 */
export async function addImagesFromPaths(paths: string[], dispatch: Dispatch<AppAction>) {
  const failed: string[] = []
  for (const path of paths) {
    try {
      const data = await window.fspy.readFile(path)
      const { width, height, url } = await loadImageAsync(data)
      dispatch(addImage({ width, height, url, data }, fileName(path), readExif(data)))
    } catch {
      failed.push(fileName(path))
    }
  }

  if (failed.length > 0) {
    window.fspy.showErrorBox(
      'Failed to load image data',
      `Could not load ${failed.join(', ')}. Is ${failed.length > 1 ? 'each' : 'it'} a valid image file?`
    )
  }
}
