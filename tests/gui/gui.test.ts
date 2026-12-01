import { describe, test, expect } from 'vitest'
import { join } from 'path'
import { readProjectFile } from '../../src/main/project-file-io'
import SavedState from '../../src/gui/io/saved-state'
import Solver from '../../src/gui/solver/solver'

describe('solver', () => {
  test('reproduces the camera parameters stored in the example project', () => {
    const result = readProjectFile(join(__dirname, '../../assets/electron/example.fspy'))
    if (!result.ok) throw new Error('failed to read example')
    const state: SavedState = JSON.parse(result.stateJson)
    const expected = state.cameraParameters!

    const solverResult = Solver.solve2VP(
      state.calibrationSettingsBase,
      state.calibrationSettings2VP,
      state.controlPointsStateBase,
      state.controlPointsState2VP,
      { width: expected.imageWidth, height: expected.imageHeight, url: null, data: null }
    )

    expect(solverResult.errors).toEqual([])
    const actual = solverResult.cameraParameters!
    expect(actual.horizontalFieldOfView).toBeCloseTo(expected.horizontalFieldOfView, 10)
    expect(actual.verticalFieldOfView).toBeCloseTo(expected.verticalFieldOfView, 10)
    expect(actual.relativeFocalLength).toBeCloseTo(expected.relativeFocalLength, 10)
    // The saved state is plain JSON, so the transform is { rows } rather than a Transform instance
    const expectedRows = (expected.cameraTransform as unknown as { rows: number[][] }).rows
    actual.cameraTransform.matrix.forEach((row, i) => {
      row.forEach((value, j) => {
        expect(value).toBeCloseTo(expectedRows[i][j], 8)
      })
    })
  })
})
