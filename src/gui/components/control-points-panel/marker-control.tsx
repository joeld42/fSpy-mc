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
import ControlPoint from './control-point'
import { Marker } from '../../types/marker'

interface MarkerControlProps {
  marker: Marker
  absolutePosition: Point2D
  isSelected: boolean
  onDrag(absolutePosition: Point2D): void
  onPress(): void
}

const RING_RADIUS = 7
const CROSS_GAP = 3

/**
 * A marker on the image: a ring with a crosshair, so the exact point stays
 * visible, and the marker's name
 */
export default function MarkerControl(props: MarkerControlProps) {
  const { x, y } = props.absolutePosition
  const { color, name } = props.marker
  const strokeWidth = props.isSelected ? 2.5 : 1.5
  const crossLength = RING_RADIUS + (props.isSelected ? 6 : 3)
  const shadow = { shadowColor: 'black', shadowBlur: 2, shadowOpacity: 0.9, shadowOffset: { x: 0, y: 0 } }
  return (
    <Group>
      <Circle listening={false} x={x} y={y} radius={RING_RADIUS} stroke={color} strokeWidth={strokeWidth} {...shadow} />
      {[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => (
        <Line
          key={`${dx},${dy}`}
          listening={false}
          points={[x + dx * CROSS_GAP, y + dy * CROSS_GAP, x + dx * crossLength, y + dy * crossLength]}
          stroke={color}
          strokeWidth={props.isSelected ? 1.5 : 1}
        />
      ))}
      <Text
        listening={false}
        x={x + RING_RADIUS + 4}
        y={y - RING_RADIUS - 12}
        text={name}
        fontSize={11}
        fontStyle={props.isSelected ? 'bold' : 'normal'}
        fill={color}
        {...shadow}
      />
      {/* No fill or stroke: the crosshair's open center shows the exact point */}
      <ControlPoint
        absolutePosition={props.absolutePosition}
        onControlPointDrag={props.onDrag}
        onPress={props.onPress}
      />
    </Group>
  )
}
