import { describe, test, expect } from 'vitest'
import { flippedAxes, AxisName } from '../../src/gui/solver/axis-flip'
import { Axis } from '../../src/gui/types/calibration-settings'

type Vec = [number, number, number]
const VECTORS: { [axis in Axis]: Vec } = {
  [Axis.PositiveX]: [1, 0, 0],
  [Axis.NegativeX]: [-1, 0, 0],
  [Axis.PositiveY]: [0, 1, 0],
  [Axis.NegativeY]: [0, -1, 0],
  [Axis.PositiveZ]: [0, 0, 1],
  [Axis.NegativeZ]: [0, 0, -1]
}
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// Where the camera sees each world axis, as a signed index into the assignment
// [first, second, first × second], like the solver's axis assignment matrix
function directions(first: Axis, second: Axis): { [name in AxisName]: number } {
  const rows = [VECTORS[first], VECTORS[second], cross(VECTORS[first], VECTORS[second])]
  const result: any = {}
  ;(['x', 'y', 'z'] as AxisName[]).forEach((name, i) => {
    const row = rows.findIndex(r => r[i] !== 0)
    result[name] = (row + 1) * rows[row][i]
  })
  return result
}

describe('flippedAxes', () => {
  const axes = Object.values(Axis)
  for (const first of axes) {
    for (const second of axes) {
      if (first.charAt(0) === second.charAt(0)) continue
      for (const keep of ['x', 'y', 'z'] as AxisName[]) {
        test(`${first}, ${second}: keep ${keep}`, () => {
          const flipped = flippedAxes(first, second, keep)
          const before = directions(first, second)
          const after = directions(flipped.first, flipped.second)
          for (const name of ['x', 'y', 'z'] as AxisName[]) {
            expect(after[name]).toBe(name === keep ? before[name] : -before[name])
          }
        })
      }
    }
  }
})
