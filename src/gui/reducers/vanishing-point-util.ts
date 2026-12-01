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

import { VanishingPointControlState, ControlPointState, ControlPointPairState } from '../types/control-points-state'

/**
 * Returns a copy of a vanishing point control state with one control point
 * moved. Never modifies the input, which may be shared with other images.
 */
export function withAdjustedVanishingPoint(
  vanishingPoint: VanishingPointControlState,
  lineSegmentIndex: number,
  controlPointIndex: number,
  position: ControlPointState
): VanishingPointControlState {
  const lineSegments = vanishingPoint.lineSegments.map((segment, i) => {
    if (i !== lineSegmentIndex) {
      return segment
    }
    const adjusted: ControlPointPairState = [segment[0], segment[1]]
    adjusted[controlPointIndex] = position
    return adjusted
  }) as [ControlPointPairState, ControlPointPairState]
  return { ...vanishingPoint, lineSegments }
}
