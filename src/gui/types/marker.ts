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

/**
 * A point in the scene that can be placed in several images, marking the
 * same physical point in each. Where it is in each image is stored in
 * ImageDocument.markerPositions
 */
export interface Marker {
  id: string
  name: string
  /** CSS color, for drawing */
  color: string
}

// Distinct from the axis (red, green, blue), principal point (orange) and
// reference distance (yellow) colors
export const markerColors = [
  '#E040FB', // magenta
  '#00E5FF', // cyan
  '#B388FF', // violet
  '#FF6FAE', // pink
  '#1DE9B6', // teal
  '#C6FF00', // lime
  '#FF9E80', // salmon
  '#82B1FF' // light blue
]
