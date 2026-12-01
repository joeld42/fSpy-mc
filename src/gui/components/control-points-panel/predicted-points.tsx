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

import { Circle, Group, Line, Text } from 'react-konva'
import Point2D from '../../solver/point-2d'

export interface PredictedPoint {
  id: string
  name: string
  color: string
  /** Where the alignment says the point is in this image */
  predicted: Point2D
  /** Where it's placed in this image, if it is */
  placed: Point2D | null
}

// Show the error line once placed and predicted differ by this many pixels
const MIN_ERROR_LINE_LENGTH = 2

/**
 * What the alignment of the images says about points in this image:
 * dashed rings where points not placed here should be, and lines from
 * placed points to where the solution puts them (the error)
 */
export default function PredictedPoints(props: { points: PredictedPoint[] }) {
  return (
    <Group listening={false}>
      {props.points.map(point => {
        const { predicted, placed, color } = point
        if (placed) {
          if (Math.hypot(placed.x - predicted.x, placed.y - predicted.y) < MIN_ERROR_LINE_LENGTH) {
            return null
          }
          return (
            <Group key={point.id}>
              <Line points={[placed.x, placed.y, predicted.x, predicted.y]} stroke={color} strokeWidth={1} opacity={0.9} />
              <Circle x={predicted.x} y={predicted.y} radius={1.5} fill={color} />
            </Group>
          )
        }
        return (
          <Group key={point.id} opacity={0.75}>
            <Circle x={predicted.x} y={predicted.y} radius={7} stroke={color} strokeWidth={1} dash={[3, 3]} />
            <Circle x={predicted.x} y={predicted.y} radius={1} fill={color} />
            <Text
              x={predicted.x + 11}
              y={predicted.y - 19}
              text={point.name + '?'}
              fontSize={11}
              fill={color}
              shadowColor='black'
              shadowBlur={2}
              shadowOpacity={0.9}
            />
          </Group>
        )
      })}
    </Group>
  )
}
