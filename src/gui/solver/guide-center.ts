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

import { CameraParameters } from './solver-result'
import Vector3D from './vector-3d'
import CoordinatesUtil, { ImageCoordinateFrame } from './coordinates-util'
import Point2D from './point-2d'

/**
 * Where to center the 3D guide (the grid or box and the axes), in world
 * coordinates, so it can be drawn at a marker instead of the origin, e.g.
 * when the origin is off screen.
 *
 * At the marker's solved world position if there is one (the image must be
 * aligned with the others, so its camera is in the same world frame). Else
 * on the line of sight through where the marker is in the image, as far from
 * the camera as the origin: the guide's depth is a guess then, but it shows
 * the axes' directions there all the same
 *
 * @param imagePosition The marker's position in the image, relative (0 to 1)
 */
export function guideCenter(
  cameraParameters: CameraParameters,
  imagePosition: Point2D,
  worldPosition: [number, number, number] | null
): Vector3D {
  if (worldPosition) {
    return new Vector3D(...worldPosition)
  }
  const { viewTransform, principalPoint, horizontalFieldOfView, imageWidth, imageHeight } = cameraParameters
  const point = CoordinatesUtil.convert(
    imagePosition,
    ImageCoordinateFrame.Relative,
    ImageCoordinateFrame.ImagePlane,
    imageWidth,
    imageHeight
  )
  // As in Solver.computeTranslationVector: the camera looks down -z
  const k = Math.tan(0.5 * horizontalFieldOfView)
  const m = viewTransform.matrix
  const originDepth = -m[2][3]
  const depth = originDepth > 0 ? originDepth : new Vector3D(m[0][3], m[1][3], m[2][3]).length
  const inCamera = new Vector3D(k * (point.x - principalPoint.x), k * (point.y - principalPoint.y), -1).multipliedByScalar(depth)
  return viewTransform.inverted().transformedVector(inCamera)
}
