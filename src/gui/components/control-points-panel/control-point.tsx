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

import * as React from 'react'
import Point2D from '../../solver/point-2d'
import { Circle, Group } from 'react-konva'
import { KonvaEventObject } from 'konva/lib/Node'
import ControlPolyline from './control-polyline'
import MathUtil from '../../solver/math-util'

interface ControlPointProps {
  hidden?: boolean
  absolutePosition: Point2D
  fill?: string | undefined
  stroke?: string | undefined
  isDragDisabled?: boolean
  lineNormal?: Point2D // TODO: less cryptic API to draw line control points
  onControlPointDrag(absolutePosition: Point2D): void
}

export default class ControlPoint extends React.Component<ControlPointProps> {

  readonly HIT_RADIUS = 8
  readonly RADIUS = 3
  readonly SHIFT_DRAG_DAMING = 0.1

  // Drag tracking. Not React state: it is only read in the event handlers,
  // and must be up to date for the very next drag event (React batches
  // state updates, so this.state could lag behind)
  private dragPosition: Point2D = { x: 0, y: 0 }
  private previousDragPosition: Point2D = { x: 0, y: 0 }
  private dragDamping = 1

  componentDidMount() {
    document.addEventListener('keydown', this.handleKeyDown)
    document.addEventListener('keyup', this.handleKeyUp)
  }

  componentWillUnmount() {
    document.removeEventListener('keydown', this.handleKeyDown)
    document.removeEventListener('keyup', this.handleKeyUp)
  }

  handleKeyDown = (event: KeyboardEvent) => {
    if (event.key == 'Shift') {
      this.dragDamping = this.SHIFT_DRAG_DAMING
    }
  }

  handleKeyUp = (event: KeyboardEvent) => {
    if (event.key == 'Shift') {
      this.dragDamping = 1
    }
  }

  render() {
    if (this.props.hidden) {
      return null
    }

    return (
      <Group>
        <Circle
          draggable={!this.props.isDragDisabled}
          radius={this.HIT_RADIUS}
          x={this.props.absolutePosition.x}
          y={this.props.absolutePosition.y}
          onDragStart={(event: KonvaEventObject<DragEvent>) => {
            const position = { x: event.target.x(), y: event.target.y() }
            this.dragPosition = position
            this.previousDragPosition = position
            this.onDragPositionChanged()
          }}
          onDragMove={(event: KonvaEventObject<DragEvent>) => {
            // Compute the drag delta
            const dx = event.target.x() - this.previousDragPosition.x
            const dy = event.target.y() - this.previousDragPosition.y
            // Compute the new drag position by adding the delta multiplied
            // by the damping factor
            this.dragPosition = {
              x: this.dragPosition.x + this.dragDamping * dx,
              y: this.dragPosition.y + this.dragDamping * dy
            }
            this.previousDragPosition = { x: event.target.x(), y: event.target.y() }
            this.onDragPositionChanged()
          }}
          onDragEnd={(event: KonvaEventObject<DragEvent>) => {
            this.previousDragPosition = { x: event.target.x(), y: event.target.y() }
            this.onDragPositionChanged()
          }}
        />
        {this.renderVisualRepresentation()}
      </Group>
    )
  }

  private renderVisualRepresentation() {
    let normal = this.props.lineNormal
    if (normal) {
      normal = MathUtil.normalized(normal)
      let width = 6
      return (
        <ControlPolyline
          color={this.props.stroke}
          points={[
            {
              x: this.props.absolutePosition.x + width * normal.x,
              y: this.props.absolutePosition.y + width * normal.y
            },
            {
              x: this.props.absolutePosition.x - width * normal.x,
              y: this.props.absolutePosition.y - width * normal.y
            }
          ]}
        />
      )
    } else {
      return (
        <Circle
          listening={false}
          radius={this.RADIUS}
          strokeWidth={1.5}
          fill={this.props.fill}
          stroke={this.props.stroke}
          x={this.props.absolutePosition.x}
          y={this.props.absolutePosition.y}
        />
      )
    }
  }

  private onDragPositionChanged() {
    this.props.onControlPointDrag(this.dragPosition)
  }
}
