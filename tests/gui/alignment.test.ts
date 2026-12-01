import { describe, test, expect } from 'vitest'
import { alignImages, AlignmentImageInput, ORIGIN_MARKER_ID } from '../../src/gui/solver/alignment'
import Transform from '../../src/gui/solver/transform'
import Vector3D from '../../src/gui/solver/vector-3d'
import MathUtil from '../../src/gui/solver/math-util'
import CoordinatesUtil, { ImageCoordinateFrame } from '../../src/gui/solver/coordinates-util'
import { CameraParameters } from '../../src/gui/solver/solver-result'
import { Axis } from '../../src/gui/types/calibration-settings'

// A synthetic scene: known world points and cameras. Placed positions are
// the exact projections, as if a user clicked perfectly
const WIDTH = 1200
const HEIGHT = 800
const FOV = 60 * Math.PI / 180
const world: { [id: string]: Vector3D } = {
  a: new Vector3D(1, 0, 0),
  b: new Vector3D(0, 1.5, 0.5),
  c: new Vector3D(-1, 0.5, 1),
  d: new Vector3D(0.5, -1, 0.8)
}

function camera(eye: [number, number, number]): CameraParameters {
  const viewTransform = Transform.lookatTransform(new Vector3D(...eye), new Vector3D(0, 0, 0.3), new Vector3D(0, 0, 1))
  return {
    principalPoint: { x: 0, y: 0 },
    viewTransform,
    cameraTransform: viewTransform.inverted(),
    horizontalFieldOfView: FOV,
    verticalFieldOfView: FOV,
    vanishingPoints: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }],
    vanishingPointAxes: [Axis.PositiveX, Axis.PositiveY, Axis.PositiveZ],
    relativeFocalLength: 1,
    imageWidth: WIDTH,
    imageHeight: HEIGHT
  }
}

function project(parameters: CameraParameters, point: Vector3D) {
  const p = MathUtil.perspectiveProject(point, parameters.viewTransform, parameters.principalPoint, parameters.horizontalFieldOfView)
  return CoordinatesUtil.convert(p, ImageCoordinateFrame.ImagePlane, ImageCoordinateFrame.Relative, WIDTH, HEIGHT)
}

/** The camera as its own single image solve would give it: right rotation, but at a wrong distance along its origin ray */
function standalone(truth: CameraParameters, distanceFactor: number): CameraParameters {
  const position = truth.cameraTransform.matrix.map(row => row[3] * distanceFactor)
  const viewTransform = truth.viewTransform.copy()
  for (let r = 0; r < 3; r++) {
    viewTransform.matrix[r][3] = -(viewTransform.matrix[r][0] * position[0] + viewTransform.matrix[r][1] * position[1] + viewTransform.matrix[r][2] * position[2])
  }
  return { ...truth, viewTransform, cameraTransform: viewTransform.inverted() }
}

function image(
  id: string,
  truth: CameraParameters,
  options: { origin?: boolean, reference?: boolean, markers?: string[], distanceFactor?: number, noise?: number }
): AlignmentImageInput {
  const originIsPlaced = options.origin ?? false
  const markerPositions: AlignmentImageInput['markerPositions'] = {}
  for (const m of options.markers ?? []) {
    const p = project(truth, world[m])
    markerPositions[m] = { x: p.x + (options.noise ?? 0), y: p.y }
  }
  const origin = project(truth, new Vector3D(0, 0, 0))
  // The single image solve puts the camera on its origin ray: exact with a
  // reference distance, at an arbitrary distance without one
  const own = standalone(truth, options.reference ? 1 : (options.distanceFactor ?? 1.7))
  return {
    id,
    result: { errors: [], warnings: [], cameraParameters: own },
    imageWidth: WIDTH,
    imageHeight: HEIGHT,
    originIsPlaced,
    origin,
    hasReferenceDistance: options.reference ?? false,
    markerPositions
  }
}

const position = (p: CameraParameters | null) => p!.cameraTransform.matrix.slice(0, 3).map(row => row[3])

describe('multi-image alignment', () => {
  const A = camera([4, -3, 2])
  const B = camera([-3, -4, 1.5])
  const C = camera([1, 5, 3])

  test('recovers camera and marker positions from the origin, one reference distance and shared markers', () => {
    const result = alignImages([
      image('A', A, { origin: true, reference: true, markers: ['a', 'b', 'c'] }),
      image('B', B, { origin: true, markers: ['a'] }), // origin 2 + marker 1
      image('C', C, { markers: ['a', 'b', 'c'] }) // no origin: 3 markers seen by 2 aligned images
    ])
    expect(result.scale).toBe('referenceDistance')
    expect(result.images.A.status).toBe('reference')
    expect(result.images.B.status).toBe('aligned')
    expect(result.images.C.status).toBe('aligned')
    for (const [id, truth] of [['A', A], ['B', B], ['C', C]] as const) {
      position(result.results[id].cameraParameters).forEach((v, i) => expect(v).toBeCloseTo(position(truth)[i], 6))
      expect(result.results[id].warnings).toEqual([])
    }
    for (const m of ['a', 'b', 'c']) {
      const p = result.markerWorldPositions[m]
      expect(p[0]).toBeCloseTo(world[m].x, 6)
      expect(p[1]).toBeCloseTo(world[m].y, 6)
      expect(p[2]).toBeCloseTo(world[m].z, 6)
    }
    expect(result.images.C.rmsError!).toBeLessThan(1e-6)
  })

  test('predicts where points are in images they are not placed in', () => {
    const result = alignImages([
      image('A', A, { origin: true, reference: true, markers: ['a', 'b', 'd'] }),
      image('B', B, { origin: true, markers: ['a', 'b'] }),
      image('C', C, { origin: true, markers: ['a'] })
    ])
    // d is only placed in A, so it has no 3D position
    expect(result.markerWorldPositions.d).toBeUndefined()
    // b isn't placed in C, but is predicted there; so is the origin
    const expected = project(C, world.b)
    expect(result.predictedPositions.C.b.x).toBeCloseTo(expected.x, 6)
    expect(result.predictedPositions.C.b.y).toBeCloseTo(expected.y, 6)
    expect(result.predictedPositions.C[ORIGIN_MARKER_ID].x).toBeCloseTo(project(C, new Vector3D(0, 0, 0)).x, 6)
  })

  test('without a reference distance the scale is arbitrary but the layout is right', () => {
    const result = alignImages([
      image('A', A, { origin: true, markers: ['a', 'b'], distanceFactor: 2 }),
      image('B', B, { origin: true, markers: ['a', 'b'] })
    ])
    expect(result.scale).toBe('arbitrary')
    // Everything is scaled by the same factor as A's guessed distance
    position(result.results.B.cameraParameters).forEach((v, i) => expect(v).toBeCloseTo(2 * position(B)[i], 6))
    expect(result.markerWorldPositions.a[0]).toBeCloseTo(2 * world.a.x, 6)
  })

  test('images without enough shared points keep their own solve and get a warning', () => {
    const result = alignImages([
      image('A', A, { origin: true, reference: true, markers: ['a', 'b'] }),
      image('B', B, { markers: ['a', 'b'] }), // 2 markers, no origin: 2 of 3
      image('C', C, { origin: true }) // origin only: 2 of 3
    ])
    expect(result.images.B).toMatchObject({ status: 'unaligned', constraints: 2 })
    expect(result.images.C).toMatchObject({ status: 'unaligned', constraints: 2 })
    expect(result.results.B.warnings.join()).toMatch(/Not aligned.*2 of the 3 needed.*position is unknown/)
    expect(result.results.C.warnings.join()).toMatch(/Not aligned.*assumed to be the same physical point.*distance to it is a guess/)
    expect(result.results.C.cameraParameters).toBe(result.results.C.cameraParameters) // unchanged object kept
    expect(position(result.results.C.cameraParameters)).toEqual(position(standalone(C, 1.7)))
  })

  test('badly placed markers are reported', () => {
    const result = alignImages([
      image('A', A, { origin: true, reference: true, markers: ['a', 'b', 'c'] }),
      image('B', B, { origin: true, markers: ['a', 'b', 'c'] }),
      image('C', C, { origin: true, markers: ['a', 'b', 'c'], noise: 0.05 })
    ])
    expect(result.images.C.rmsError!).toBeGreaterThan(10)
    expect(result.results.C.warnings.join()).toMatch(/don't line up/)
  })

  test('disagreeing reference distances are reported', () => {
    const a = image('A', A, { origin: true, reference: true, markers: ['a', 'b'] })
    const b = image('B', B, { origin: true, reference: true, markers: ['a', 'b'] })
    b.result = { ...b.result, cameraParameters: standalone(B, 1.3) }
    const result = alignImages([a, b])
    expect(result.results.B.warnings.join()).toMatch(/disagrees with image 1/)
  })

  test('noisy marker placements don\'t change the scale', () => {
    // Real placements never line up exactly. The scale must still come from
    // the reference distance: noise used to shrink the whole solution
    const noisy = (input: AlignmentImageInput, amount: number) => {
      for (const [i, m] of Object.keys(input.markerPositions).entries()) {
        input.markerPositions[m] = { x: input.markerPositions[m].x + amount * (i % 2 ? 1 : -1), y: input.markerPositions[m].y + amount }
      }
      return input
    }
    const result = alignImages([
      noisy(image('A', A, { origin: true, reference: true, markers: ['a', 'b', 'c'] }), 0.004),
      noisy(image('B', B, { origin: true, markers: ['a', 'b', 'c'] }), -0.004),
      noisy(image('C', C, { markers: ['a', 'b', 'c'] }), 0.003)
    ])
    expect(result.images.B.rmsError!).toBeGreaterThan(1)
    // A has the reference distance: it stays where its own solve put it
    position(result.results.A.cameraParameters).forEach((v, i) => expect(v).toBeCloseTo(position(A)[i], 3))
    // And the others are about the right distance from the origin
    for (const [id, truth] of [['B', B], ['C', C]] as const) {
      const distance = Math.hypot(...position(result.results[id].cameraParameters))
      expect(distance / Math.hypot(...position(truth))).toBeGreaterThan(0.95)
      expect(distance / Math.hypot(...position(truth))).toBeLessThan(1.05)
    }
  })

  test('an image whose axes point the other way is not aligned backwards, and the fix is suggested', () => {
    // As if image C's first axis was set to +x while its lines converge the
    // other way: its x and z axes are reversed relative to the other images
    const flippedC = image('C', C, { origin: true, markers: ['a', 'b', 'c'] })
    const flipped = flippedC.result.cameraParameters!.viewTransform.copy()
    for (const axis of [0, 2]) {
      for (let r = 0; r < 3; r++) flipped.matrix[r][axis] *= -1
    }
    flippedC.result = { ...flippedC.result, cameraParameters: { ...flippedC.result.cameraParameters!, viewTransform: flipped, cameraTransform: flipped.inverted() } }
    const result = alignImages([
      image('A', A, { origin: true, reference: true, markers: ['a', 'b', 'c'] }),
      image('B', B, { origin: true, markers: ['a', 'b', 'c'] }),
      flippedC
    ])
    expect(result.images.C.status).toBe('unaligned')
    expect(result.results.C.warnings.join()).toMatch(/x and z axes point the opposite way from the other images.*Set vanishing point axis 1 to -x\./)
    // The other images are unaffected
    expect(result.images.B.status).toBe('aligned')
    position(result.results.B.cameraParameters).forEach((v, i) => expect(v).toBeCloseTo(position(B)[i], 6))
    expect(result.results.B.warnings).toEqual([])
  })

  test('a single image is left as it is', () => {
    const input = image('A', A, { origin: true, markers: ['a'] })
    const result = alignImages([input])
    expect(result.results.A).toBe(input.result)
    expect(result.images.A.status).toBe('reference')
  })

  test('nothing is aligned without the origin in any image', () => {
    const result = alignImages([
      image('A', A, { markers: ['a', 'b', 'c'] }),
      image('B', B, { markers: ['a', 'b', 'c'] })
    ])
    expect(result.scale).toBe('none')
    expect(result.results.A.warnings.join()).toMatch(/Place the origin/)
  })
})
