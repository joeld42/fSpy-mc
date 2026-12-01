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

import { Marker, markerColors } from '../types/marker'
import { ControlPointState } from '../types/control-points-state'

/** A new marker with the first unused "Marker N" name and color */
export function createMarker(id: string, existing: Marker[]): Marker {
  const names = new Set(existing.map(m => m.name))
  let n = 1
  while (names.has(`Marker ${n}`)) {
    n++
  }
  const usedColors = new Set(existing.map(m => m.color))
  const color = markerColors.find(c => !usedColors.has(c)) ?? markerColors[existing.length % markerColors.length]
  return { id, name: `Marker ${n}`, color }
}

/**
 * Where to put a marker newly placed in an image: the middle of the image,
 * or the closest spot around it not taken by another marker
 */
export function freeMarkerPosition(placed: ControlPointState[]): ControlPointState {
  const minDistance = 0.04
  const isFree = (p: ControlPointState) => placed.every(q => Math.hypot(p.x - q.x, p.y - q.y) >= minDistance)
  const center = { x: 0.5, y: 0.5 }
  if (isFree(center)) {
    return center
  }
  for (let ring = 1; ring <= 6; ring++) {
    const radius = ring * 0.05
    const count = 8 * ring
    for (let i = 0; i < count; i++) {
      const angle = 2 * Math.PI * i / count
      const candidate = { x: 0.5 + radius * Math.cos(angle), y: 0.5 + radius * Math.sin(angle) }
      if (isFree(candidate)) {
        return candidate
      }
    }
  }
  return center
}
