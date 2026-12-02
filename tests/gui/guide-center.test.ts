import { describe, test, expect } from 'vitest'
import { join } from 'path'
import { readProjectFile } from '../../src/main/project-file-io'
import SavedState from '../../src/gui/io/saved-state'
import Solver from '../../src/gui/solver/solver'
import { guideCenter } from '../../src/gui/solver/guide-center'
import MathUtil from '../../src/gui/solver/math-util'
import CoordinatesUtil, { ImageCoordinateFrame } from '../../src/gui/solver/coordinates-util'

function exampleCamera() {
  const file = readProjectFile(join(__dirname, '../../assets/electron/example.fspy'))
  if (!file.ok) throw new Error('failed to read example')
  const saved: SavedState = JSON.parse(file.stateJson)
  const { cameraParameters } = Solver.solve2VP(
    saved.calibrationSettingsBase, saved.calibrationSettings2VP, saved.controlPointsStateBase, saved.controlPointsState2VP,
    { width: saved.cameraParameters!.imageWidth, height: saved.cameraParameters!.imageHeight, url: null, data: null }
  )
  return { cameraParameters: cameraParameters!, origin: saved.controlPointsStateBase.origin }
}

describe('3D guide center', () => {
  test('a solved marker position is used as is', () => {
    const { cameraParameters } = exampleCamera()
    const center = guideCenter(cameraParameters, { x: 0.1, y: 0.2 }, [1, 2, 3])
    expect([center.x, center.y, center.z]).toEqual([1, 2, 3])
  })

  test('otherwise it is where the marker is in the image, as far from the camera as the origin', () => {
    const { cameraParameters, origin } = exampleCamera()
    const { viewTransform, principalPoint, horizontalFieldOfView, imageWidth, imageHeight } = cameraParameters
    for (const position of [{ x: 0.2, y: 0.7 }, { x: 0.9, y: 0.1 }, origin]) {
      const center = guideCenter(cameraParameters, position, null)
      const projected = CoordinatesUtil.convert(
        MathUtil.perspectiveProject(center, viewTransform, principalPoint, horizontalFieldOfView),
        ImageCoordinateFrame.ImagePlane, ImageCoordinateFrame.Relative, imageWidth, imageHeight
      )
      expect(projected.x).toBeCloseTo(position.x, 8)
      expect(projected.y).toBeCloseTo(position.y, 8)
      expect(viewTransform.transformedVector(center).z).toBeCloseTo(viewTransform.matrix[2][3], 8)
    }
    // At the origin's image position, it is the origin
    const atOrigin = guideCenter(cameraParameters, origin, null)
    expect(atOrigin.length).toBeLessThan(1e-8)
  })
})
