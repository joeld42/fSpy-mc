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
  /** Called when the point is pressed, before any drag */
  onPress?(): void
}

export default class ControlPoint extends React.Component<ControlPointProps> {
  readonly HIT_RADIUS = 8
  readonly RADIUS = 3
  readonly SHIFT_DRAG_DAMING = 0.1

  // Drag tracking. Not React state: it is only read in the event handlers,
  // and must be up to date for the very next drag event.
  //
  // The drag is computed from the pointer position, not from the dragged
  // node's position. Konva moves the node to the pointer, but React also
  // sets it (to the point's stored position) whenever it renders, and with
  // React's scheduled rendering that can land between two drag events.
  // Reading the node's position then gives jumps. With shift held, the
  // stored position deliberately differs from the pointer, which made it
  // much worse.
  private dragPosition: Point2D = { x: 0, y: 0 }
  private previousPointer: Point2D | null = null

  render() {
    if (this.props.hidden) {
      return null
    }

    return (
      <Group>
        <Circle
          draggable={!this.props.isDragDisabled}
          // Start dragging right away (Konva's default waits for 3px of movement)
          dragDistance={0}
          radius={this.HIT_RADIUS}
          x={this.props.absolutePosition.x}
          y={this.props.absolutePosition.y}
          onMouseDown={this.recordPressPointer}
          onTouchStart={this.recordPressPointer}
          onDragStart={(event: KonvaEventObject<DragEvent>) => {
            this.dragPosition = { ...this.props.absolutePosition }
            // Count the movement from the press, which happened before the drag started
            this.previousPointer = this.pressPointer ?? this.pointer(event)
            this.trackPointer(event)
            this.onDragPositionChanged()
          }}
          onDragMove={(event: KonvaEventObject<DragEvent>) => {
            this.trackPointer(event)
            this.onDragPositionChanged()
          }}
          onDragEnd={(event: KonvaEventObject<DragEvent>) => {
            this.trackPointer(event)
            this.previousPointer = null
            this.pressPointer = null
            // Konva leaves the node under the pointer. Put it back under the
            // drawn point (they differ after a shift drag) so it can be grabbed
            event.target.position(this.dragPosition)
            this.onDragPositionChanged()
          }}
        />
        {this.renderVisualRepresentation()}
      </Group>
    )
  }

  private pressPointer: Point2D | null = null

  private recordPressPointer = (event: KonvaEventObject<MouseEvent | TouchEvent>) => {
    this.pressPointer = event.target.getStage()?.getPointerPosition() ?? null
    this.props.onPress?.()
  }

  private pointer(event: KonvaEventObject<DragEvent>): Point2D | null {
    return event.target.getStage()?.getPointerPosition() ?? null
  }

  // Moves the drag position by how far the pointer moved since the last
  // event, scaled down while shift is held for fine adjustments
  private trackPointer(event: KonvaEventObject<DragEvent>) {
    const pointer = this.pointer(event)
    if (!pointer || !this.previousPointer) {
      this.previousPointer = pointer
      return
    }
    const damping = event.evt?.shiftKey ? this.SHIFT_DRAG_DAMING : 1
    this.dragPosition = {
      x: this.dragPosition.x + damping * (pointer.x - this.previousPointer.x),
      y: this.dragPosition.y + damping * (pointer.y - this.previousPointer.y)
    }
    this.previousPointer = pointer
  }

  private renderVisualRepresentation() {
    let normal = this.props.lineNormal
    if (normal) {
      normal = MathUtil.normalized(normal)
      const width = 6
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
