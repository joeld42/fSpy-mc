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

import { Axis } from '../types/calibration-settings'

export type AxisName = 'x' | 'y' | 'z'

const NEGATED: { [axis in Axis]: Axis } = {
  [Axis.PositiveX]: Axis.NegativeX,
  [Axis.NegativeX]: Axis.PositiveX,
  [Axis.PositiveY]: Axis.NegativeY,
  [Axis.NegativeY]: Axis.PositiveY,
  [Axis.PositiveZ]: Axis.NegativeZ,
  [Axis.NegativeZ]: Axis.PositiveZ
}

function axisName(axis: Axis): AxisName {
  return axis.charAt(0) as AxisName
}

/**
 * The vanishing point axes that turn the scene 180° about the axis kept,
 * flipping the other two. One axis alone can't be flipped: the third axis is
 * the cross product of the two vanishing point axes, so flipping one would
 * mirror the scene, which no camera can see. Flipping the axis of one
 * vanishing point also flips the third axis; flipping both flips just them
 */
export function flippedAxes(first: Axis, second: Axis, keep: AxisName): { first: Axis, second: Axis } {
  if (axisName(first) === keep) {
    return { first, second: NEGATED[second] }
  }
  if (axisName(second) === keep) {
    return { first: NEGATED[first], second }
  }
  return { first: NEGATED[first], second: NEGATED[second] }
}
