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

import { StoreState } from '../types/store-state'

/** One line describing how an image is aligned with the others, for display. null for single image projects */
export function alignmentDescription(state: StoreState, imageId: string): string | null {
  if (state.images.length < 2) {
    return null
  }
  const alignment = state.alignment.images[imageId]
  if (!alignment) {
    return null
  }
  const error = alignment.rmsError !== null ? `, error ${alignment.rmsError.toFixed(1)} px` : ''
  switch (alignment.status) {
    case 'reference':
      return state.alignment.scale === 'referenceDistance'
        ? `Positioned by its origin and reference distance, which set the scale${error}`
        : `Positioned by its origin. Sets the scale, which is arbitrary without a reference distance${error}`
    case 'aligned':
      return `Aligned through shared points (${alignment.constraints} constraints, 3 needed)${error}`
    case 'unaligned':
      return `Not aligned: needs more shared points (${alignment.constraints} constraints, 3 needed)`
    case 'unsolved':
      return 'Not solved'
  }
}
