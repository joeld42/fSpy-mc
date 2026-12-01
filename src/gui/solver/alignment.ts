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

// Aligns the cameras of a multi-image project in one world coordinate system.
//
// Each image's rotation comes from its own vanishing points and is not
// changed here. What's solved is each camera's position, and the 3D position
// of each marker, from where the origin and the markers were placed in the
// images:
//
//  - A point placed in an image lies on a ray from that image's camera. For
//    a known rotation the constraint "point X is on the ray from camera C in
//    direction d", d x (X - C) = 0, is linear in C and X, so everything is
//    solved at once by linear least squares.
//  - The origin is a point fixed at (0, 0, 0).
//  - Images with the origin placed and a reference distance know their own
//    distance to the origin (the regular single image solve), which sets the
//    scale. Without any reference distance, the first image with the origin
//    sets an arbitrary scale, as fSpy does for a single image.
//
// An image can only be positioned if it has enough of these constraints.
// Images that don't keep their single image solution, which assumes their
// origin is the same physical point as in the other images.

import { SolverResult, CameraParameters } from './solver-result'
import { ControlPointState } from '../types/control-points-state'
import CoordinatesUtil, { ImageCoordinateFrame } from './coordinates-util'
import MathUtil from './math-util'
import Vector3D from './vector-3d'

export const ORIGIN_MARKER_ID = 'origin'

export interface AlignmentImageInput {
  id: string
  /** The image's own solve: rotation, lens, and position relative to its origin */
  result: SolverResult
  imageWidth: number | null
  imageHeight: number | null
  originIsPlaced: boolean
  /** Relative image coordinates */
  origin: ControlPointState
  hasReferenceDistance: boolean
  /** Relative image coordinates, by marker id */
  markerPositions: { [markerId: string]: ControlPointState }
}

export type ImageAlignmentStatus =
  /** Positioned from the origin and its reference distance, which set the project scale */
  | 'reference'
  /** Positioned from points shared with other aligned images */
  | 'aligned'
  /** Not enough shared points: assumed to have the same origin as the other images */
  | 'unaligned'
  /** Couldn't be solved on its own (see its errors) */
  | 'unsolved'

export interface ImageAlignment {
  status: ImageAlignmentStatus
  /**
   * How well the image is pinned down: the origin counts 2, a marker
   * positioned by other images 2, a marker shared with one other image 1.
   * 3 is needed to align an image
   */
  constraints: number
  /** Root mean square distance in pixels between placed points and where the solution puts them */
  rmsError: number | null
}

export interface AlignmentResult {
  /** Solver results with aligned camera positions and alignment warnings */
  results: { [imageId: string]: SolverResult }
  images: { [imageId: string]: ImageAlignment }
  /** World positions of markers placed in at least two aligned images */
  markerWorldPositions: { [markerId: string]: [number, number, number] }
  /** Where solved markers (and the origin) project to in each aligned image, relative coordinates */
  predictedPositions: { [imageId: string]: { [markerId: string]: ControlPointState } }
  /** How the scale was set */
  scale: 'referenceDistance' | 'arbitrary' | 'none'
}

const CONSTRAINTS_NEEDED = 3
// Warn when markers are off by more than this on average: this many pixels,
// or this fraction of the image width for large images (26 px at 5184 px)
const MAX_ERROR_PIXELS = 8
const MAX_ERROR_FRACTION = 0.005
const MAX_REFERENCE_DISAGREEMENT = 0.05
// The first reference image's position is held (nearly) fixed: the ray
// constraints are scale free, so it alone sets the scale. A weak constraint
// would let noise shrink the whole solution, since the ray residuals are
// distances and get smaller with the scene
const ANCHOR_WEIGHT = 1e4

type Vec3 = [number, number, number]

/** The image's camera, from its single image solve */
class ImageCamera {
  /** World to camera rotation, rows */
  readonly rotation: number[][]
  readonly standalonePosition: Vec3
  constructor(readonly input: AlignmentImageInput, readonly parameters: CameraParameters) {
    const m = parameters.viewTransform.matrix
    this.rotation = [0, 1, 2].map(r => [m[r][0], m[r][1], m[r][2]])
    const c = parameters.cameraTransform.matrix
    this.standalonePosition = [c[0][3], c[1][3], c[2][3]]
  }

  get id() { return this.input.id }
  get width() { return this.input.imageWidth! }
  get height() { return this.input.imageHeight! }

  /** Unit direction, in world space, of the ray through a point in the image */
  rayDirection(point: ControlPointState): Vec3 {
    const p = CoordinatesUtil.convert(point, ImageCoordinateFrame.Relative, ImageCoordinateFrame.ImagePlane, this.width, this.height)
    const principalPoint = this.parameters.principalPoint
    const k = Math.tan(0.5 * this.parameters.horizontalFieldOfView)
    const camera: Vec3 = [k * (p.x - principalPoint.x), k * (p.y - principalPoint.y), -1]
    // World direction = transposed rotation * camera direction
    const R = this.rotation
    const world: Vec3 = [0, 1, 2].map(i => R[0][i] * camera[0] + R[1][i] * camera[1] + R[2][i] * camera[2]) as Vec3
    return normalized(world)
  }

  /** Camera parameters with the camera moved to a world position */
  withPosition(position: Vec3): CameraParameters {
    const viewTransform = this.parameters.viewTransform.copy()
    const R = this.rotation
    for (let r = 0; r < 3; r++) {
      viewTransform.matrix[r][3] = -(R[r][0] * position[0] + R[r][1] * position[1] + R[r][2] * position[2])
    }
    return { ...this.parameters, viewTransform, cameraTransform: viewTransform.inverted() }
  }

  /**
   * The same camera with two world axes reversed, as if the image's axis
   * settings had the opposite signs (see AXIS_FLIPS)
   */
  withFlippedAxes(axes: [number, number]): ImageCamera {
    const viewTransform = this.parameters.viewTransform.copy()
    for (const axis of axes) {
      for (let r = 0; r < 3; r++) {
        viewTransform.matrix[r][axis] *= -1
      }
    }
    const flipped = new ImageCamera(this.input, { ...this.parameters, viewTransform, cameraTransform: viewTransform.inverted() })
    return new ImageCamera(this.input, flipped.withPosition(this.standalonePosition))
  }

  /** Where a world point appears in the image, relative coordinates, or null if behind the camera */
  project(parameters: CameraParameters, point: Vec3): ControlPointState | null {
    const v = parameters.viewTransform.transformedVector(new Vector3D(point[0], point[1], point[2]))
    if (v.z >= 0) {
      return null
    }
    const imagePlane = MathUtil.perspectiveProject(
      new Vector3D(point[0], point[1], point[2]),
      parameters.viewTransform,
      parameters.principalPoint,
      parameters.horizontalFieldOfView
    )
    return CoordinatesUtil.convert(imagePlane, ImageCoordinateFrame.ImagePlane, ImageCoordinateFrame.Relative, this.width, this.height)
  }

  /** The points placed in this image that have a world position: [id, world position, placed position] */
  placedPoints(markerWorldPositions: Map<string, Vec3>): [string, Vec3, ControlPointState][] {
    const points: [string, Vec3, ControlPointState][] = []
    if (this.input.originIsPlaced) {
      points.push([ORIGIN_MARKER_ID, [0, 0, 0], this.input.origin])
    }
    for (const [markerId, placed] of Object.entries(this.input.markerPositions)) {
      const world = markerWorldPositions.get(markerId)
      if (world) {
        points.push([markerId, world, placed])
      }
    }
    return points
  }
}

/** The outcome of positioning a set of cameras */
interface Solve {
  anchors: ImageCamera[]
  scale: AlignmentResult['scale']
  aligned: Set<string>
  constraints: Map<string, number>
  parameters: Map<string, CameraParameters>
  markerWorldPositions: Map<string, Vec3>
  /** Placed points that end up behind the camera, by image */
  pointsBehind: Map<string, number>
  rmsError: Map<string, number | null>
  /** Each reference image's own distance to the origin over the solved one, after scaling */
  referenceDisagreement: Map<string, number>
}

/**
 * Positions the cameras from shared points (see the top of the file).
 * Cameras in excluded aren't aligned
 */
function solvePositions(cameras: ImageCamera[], excluded: Set<string>): Solve {
  const candidates = cameras.filter(c => !excluded.has(c.id))

  // Images whose own solve fixes their position: origin and reference distance
  let anchors = candidates.filter(c => c.input.originIsPlaced && c.input.hasReferenceDistance)
  let scale: AlignmentResult['scale'] = 'referenceDistance'
  if (anchors.length === 0) {
    // No reference distance: the first image with the origin sets an arbitrary scale
    const first = candidates.find(c => c.input.originIsPlaced)
    anchors = first ? [first] : []
    scale = first ? 'arbitrary' : 'none'
  }

  // Grow the set of aligned images from the anchors through shared points
  const aligned = new Set(anchors.map(c => c.id))
  const byId = new Map(cameras.map(c => [c.id, c]))
  const alignedCount = (markerId: string) => [...aligned].filter(id => byId.get(id)!.input.markerPositions[markerId]).length
  const constraintsOf = (camera: ImageCamera) => {
    let count = camera.input.originIsPlaced ? 2 : 0
    for (const markerId of Object.keys(camera.input.markerPositions)) {
      const others = alignedCount(markerId) - (aligned.has(camera.id) ? 1 : 0)
      count += others >= 2 ? 2 : others
    }
    return count
  }
  for (let changed = true; changed;) {
    changed = false
    for (const camera of candidates) {
      if (!aligned.has(camera.id) && constraintsOf(camera) >= CONSTRAINTS_NEEDED) {
        aligned.add(camera.id)
        changed = true
      }
    }
  }
  const constraints = new Map(cameras.map(c => [c.id, constraintsOf(c) + (anchors.includes(c) ? 1 : 0)]))

  // Unknowns: aligned camera positions, then markers placed in two or more aligned images
  const alignedCameras = candidates.filter(c => aligned.has(c.id))
  const markerIds = [...new Set(alignedCameras.flatMap(c => Object.keys(c.input.markerPositions)))]
    .filter(markerId => alignedCount(markerId) >= 2)
  const cameraOffset = new Map(alignedCameras.map((c, i) => [c.id, 3 * i]))
  const markerOffset = new Map(markerIds.map((m, i) => [m, 3 * (alignedCameras.length + i)]))
  const system = new LeastSquares(3 * (alignedCameras.length + markerIds.length))
  for (const camera of alignedCameras) {
    const c = cameraOffset.get(camera.id)!
    if (camera.input.originIsPlaced) {
      // The origin, X = 0, is on the ray: d x (0 - C) = 0
      system.addCross(camera.rayDirection(camera.input.origin), null, c)
    }
    for (const markerId of markerIds) {
      const position = camera.input.markerPositions[markerId]
      if (position) {
        system.addCross(camera.rayDirection(position), markerOffset.get(markerId)!, c)
      }
    }
  }
  if (anchors.length > 0) {
    system.addEquals(cameraOffset.get(anchors[0].id)!, anchors[0].standalonePosition, ANCHOR_WEIGHT)
  }
  const solution = alignedCameras.length > 0 ? system.solve() : []
  const position = (offset: number): Vec3 => [solution[offset], solution[offset + 1], solution[offset + 2]]

  // With several reference distances, scale to the best compromise: the
  // geometric mean of each one's own distance over the solved distance.
  // Scaling about the origin keeps every ray constraint satisfied
  const ratios = anchors.map(anchor => {
    const solved = Math.hypot(...position(cameraOffset.get(anchor.id)!))
    return Math.hypot(...anchor.standalonePosition) / solved
  })
  const factor = ratios.length > 1 ? Math.exp(ratios.reduce((sum, r) => sum + Math.log(r), 0) / ratios.length) : 1
  const referenceDisagreement = new Map(anchors.map((anchor, i) => [anchor.id, ratios[i] / factor - 1]))
  const scaled = (offset: number): Vec3 => position(offset).map(v => v * factor) as Vec3

  const parameters = new Map<string, CameraParameters>()
  for (const camera of cameras) {
    const offset = cameraOffset.get(camera.id)
    parameters.set(camera.id, offset !== undefined ? camera.withPosition(scaled(offset)) : camera.parameters)
  }
  const markerWorldPositions = new Map(markerIds.map(m => [m, scaled(markerOffset.get(m)!)]))

  // How well the solution fits the placed points
  const pointsBehind = new Map<string, number>()
  const rmsError = new Map<string, number | null>()
  for (const camera of alignedCameras) {
    const cameraParameters = parameters.get(camera.id)!
    let behind = 0
    let squaredError = 0
    let count = 0
    for (const [, world, placed] of camera.placedPoints(markerWorldPositions)) {
      const projected = camera.project(cameraParameters, world)
      if (!projected) {
        behind++
        continue
      }
      squaredError += ((projected.x - placed.x) * camera.width) ** 2 + ((projected.y - placed.y) * camera.height) ** 2
      count++
    }
    pointsBehind.set(camera.id, behind)
    rmsError.set(camera.id, count > 0 && Object.keys(camera.input.markerPositions).length > 0 ? Math.sqrt(squaredError / count) : null)
  }

  return { anchors, scale, aligned, constraints, parameters, markerWorldPositions, pointsBehind, rmsError, referenceDisagreement }
}

/** Reversing two world axes of a camera: which axis settings that corresponds to */
const AXIS_FLIPS: { axes: (first: number, second: number, third: number) => [number, number], settings: 'first' | 'second' | 'both' }[] = [
  { axes: (first, _, third) => [first, third], settings: 'first' },
  { axes: (_, second, third) => [second, third], settings: 'second' },
  { axes: (first, second) => [first, second], settings: 'both' }
]

const AXIS_INDEX: { [axis: string]: number } = { x: 0, y: 1, z: 2 }

/** 'xPositive' -> 'x', 'xNegative' -> '-x', as the axis dropdowns show them */
function axisLabel(axis: string): string {
  return (axis.endsWith('Negative') ? '-' : '') + axis[0]
}

function oppositeAxis(axis: string): string {
  return axis.endsWith('Negative') ? axis.replace('Negative', 'Positive') : axis.replace('Positive', 'Negative')
}

/**
 * When an image's points end up behind its camera, its axes point the other
 * way than in the other images (e.g. +x is to the left in this image but to
 * the right in the others). Finds which axis settings would make it fit.
 */
function suggestAxisFix(camera: ImageCamera, cameras: ImageCamera[], excluded: Set<string>): AxisFix | null {
  const axes = camera.parameters.vanishingPointAxes
  if (!axes) {
    return null
  }
  const [first, second, third] = axes.map(a => AXIS_INDEX[a[0]])
  let best: AxisFix | null = null
  for (const flip of AXIS_FLIPS) {
    const reversed = flip.axes(first, second, third)
    const flipped = camera.withFlippedAxes(reversed)
    const trial = solvePositions(cameras.map(c => c === camera ? flipped : c), excluded)
    const fits = trial.aligned.has(camera.id) && [...trial.pointsBehind.values()].every(n => n === 0)
    const rms = trial.rmsError.get(camera.id) ?? 0
    if (fits && (!best || rms < best.rms)) {
      const firstFix = `vanishing point axis 1 to ${axisLabel(oppositeAxis(axes[0]))}`
      const secondFix = `vanishing point axis 2 to ${axisLabel(oppositeAxis(axes[1]))}`
      best = {
        settings: flip.settings === 'first' ? firstFix : flip.settings === 'second' ? secondFix : `${firstFix} and ${secondFix}`,
        reversedAxes: reversed.map(i => 'xyz'[i]).sort().join(' and '),
        rms
      }
    }
  }
  return best
}

interface AxisFix {
  /** The axis settings to change */
  settings: string
  /** The world axes that point the other way than in the other images, e.g. 'x and y' */
  reversedAxes: string
  rms: number
}

export function alignImages(inputs: AlignmentImageInput[]): AlignmentResult {
  const result: AlignmentResult = { results: {}, images: {}, markerWorldPositions: {}, predictedPositions: {}, scale: 'none' }
  const cameras: ImageCamera[] = []
  for (const input of inputs) {
    result.results[input.id] = input.result
    const parameters = input.result.cameraParameters
    if (parameters && input.imageWidth && input.imageHeight) {
      cameras.push(new ImageCamera(input, parameters))
    } else {
      result.images[input.id] = { status: 'unsolved', constraints: 0, rmsError: null }
    }
  }

  // A single image is solved the regular way: there is nothing to align
  if (inputs.length < 2) {
    for (const camera of cameras) {
      result.images[camera.id] = { status: 'reference', constraints: 0, rmsError: null }
    }
    result.scale = cameras.length > 0 ? (inputs[0].hasReferenceDistance ? 'referenceDistance' : 'arbitrary') : 'none'
    return result
  }

  // Images whose points end up behind their camera have axes that don't match
  // the other images. Leave them out (the lines through the points fit just
  // as well behind the camera, so the solve itself doesn't notice) and solve again
  const excluded = new Set<string>()
  const axisFixes = new Map<string, AxisFix | null>()
  let solve = solvePositions(cameras, excluded)
  for (let i = 0; i < cameras.length; i++) {
    const mismatched = cameras.filter(c => (solve.pointsBehind.get(c.id) ?? 0) > 0 && !solve.anchors.includes(c))
    // Blame the first reference image only if nothing else is to blame
    const culprit = mismatched[0] ?? cameras.find(c => (solve.pointsBehind.get(c.id) ?? 0) > 0 && solve.anchors.length > 1)
    if (!culprit) {
      break
    }
    axisFixes.set(culprit.id, suggestAxisFix(culprit, cameras, excluded))
    excluded.add(culprit.id)
    solve = solvePositions(cameras, excluded)
  }

  result.scale = solve.scale
  for (const [markerId, position] of solve.markerWorldPositions) {
    result.markerWorldPositions[markerId] = position
  }
  for (const camera of cameras) {
    const isAligned = solve.aligned.has(camera.id)
    result.results[camera.id] = { ...camera.input.result, cameraParameters: solve.parameters.get(camera.id)!, warnings: [...camera.input.result.warnings] }
    result.images[camera.id] = {
      status: !isAligned ? 'unaligned' : (solve.anchors.includes(camera) ? 'reference' : 'aligned'),
      constraints: solve.constraints.get(camera.id) ?? 0,
      rmsError: isAligned ? (solve.rmsError.get(camera.id) ?? null) : null
    }

    // Predicted positions of the origin and solved markers. Unaligned images
    // with the origin placed get approximate ones from their own solve, to
    // help placing their first markers
    if (isAligned || (camera.input.originIsPlaced && !excluded.has(camera.id))) {
      const parameters = solve.parameters.get(camera.id)!
      const predicted: { [markerId: string]: ControlPointState } = {}
      for (const [markerId, point] of [[ORIGIN_MARKER_ID, [0, 0, 0] as Vec3] as const, ...solve.markerWorldPositions]) {
        const projected = camera.project(parameters, point)
        if (projected) {
          predicted[markerId] = projected
        }
      }
      result.predictedPositions[camera.id] = predicted
    }
  }

  addWarnings(result, cameras, solve, axisFixes, inputs)
  return result
}

function addWarnings(
  result: AlignmentResult,
  cameras: ImageCamera[],
  solve: Solve,
  axisFixes: Map<string, AxisFix | null>,
  inputs: AlignmentImageInput[]
) {
  const imageNumber = (id: string) => inputs.findIndex(i => i.id === id) + 1
  const warn = (id: string, message: string) => result.results[id].warnings.push(message)

  if (result.scale === 'none') {
    for (const camera of cameras) {
      warn(camera.id, 'Place the origin in at least one image to align the images with each other.')
    }
    return
  }

  for (const camera of cameras) {
    const id = camera.id
    const alignment = result.images[id]
    if (camera.input.hasReferenceDistance && !camera.input.originIsPlaced) {
      warn(id, 'The reference distance is ignored, since the origin is not placed in this image.')
    }
    if (axisFixes.has(id)) {
      const fix = axisFixes.get(id)
      // A sign mismatch always reverses two axes: the two vanishing point
      // axes are set, and the third follows from them
      warn(id, fix
        ? `This image's ${fix.reversedAxes} axes point the opposite way from the other images, so it can't be aligned with them (its camera would face away from the scene). Set ${fix.settings}.` +
          ' (An axis points toward where its lines converge, so nearly parallel lines can make it point either way.)'
        : 'This image\'s axes don\'t match the other images, so it can\'t be aligned with them (its camera would face away from the scene). Check that each axis points the same physical way as in the other images.')
    } else if (alignment.status === 'unaligned') {
      const fallback = camera.input.originIsPlaced
        ? 'Until then its origin is assumed to be the same physical point as in the other images' +
          (result.scale === 'referenceDistance' && !camera.input.hasReferenceDistance ? ', and its distance to it is a guess.' : '.')
        : 'Its position is unknown until then, since its origin is not placed either.'
      warn(id, `Not aligned with the other images: place more markers that are also placed in other images (it has ${alignment.constraints} of the ${CONSTRAINTS_NEEDED} needed: the origin counts 2, a marker in one other aligned image 1, in two or more 2). ${fallback}`)
    }
    const maxError = Math.max(MAX_ERROR_PIXELS, MAX_ERROR_FRACTION * camera.width)
    if (alignment.rmsError !== null && alignment.rmsError > maxError) {
      warn(id, `The markers don't line up in this image: they are ${alignment.rmsError.toFixed(0)} px off on average. Check where they are placed, and that the vanishing point axes match the other images.`)
    }
    const disagreement = solve.referenceDisagreement.get(id)
    if (disagreement !== undefined && Math.abs(disagreement) > MAX_REFERENCE_DISAGREEMENT) {
      const others = solve.anchors.filter(a => a.id !== id).map(a => imageNumber(a.id)).join(', ')
      warn(id, `This image's reference distance disagrees with image ${others} by ${(Math.abs(disagreement) * 100).toFixed(0)}%. The scale is a compromise between them.`)
    }
  }
}

function normalized(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2])
  return [v[0] / length, v[1] / length, v[2] / length]
}

/** Accumulates linear equations A x = b and solves them by least squares (normal equations) */
class LeastSquares {
  private readonly ata: number[][]
  private readonly atb: number[]
  constructor(private readonly size: number) {
    this.ata = Array.from({ length: size }, () => new Array(size).fill(0))
    this.atb = new Array(size).fill(0)
  }

  private addRow(coefficients: Map<number, number>, value: number) {
    for (const [i, a] of coefficients) {
      this.atb[i] += a * value
      for (const [j, b] of coefficients) {
        this.ata[i][j] += a * b
      }
    }
  }

  /** d x (X - C) = 0, with X = 0 if pointOffset is null. Unknowns at the given offsets */
  addCross(d: Vec3, pointOffset: number | null, cameraOffset: number) {
    // Cross product matrix of d, row r: (d x v)_r = sum_c M[r][c] v_c
    const M = [
      [0, -d[2], d[1]],
      [d[2], 0, -d[0]],
      [-d[1], d[0], 0]
    ]
    for (let r = 0; r < 3; r++) {
      const row = new Map<number, number>()
      for (let c = 0; c < 3; c++) {
        if (M[r][c] === 0) {
          continue
        }
        if (pointOffset !== null) {
          row.set(pointOffset + c, M[r][c])
        }
        row.set(cameraOffset + c, -M[r][c])
      }
      this.addRow(row, 0)
    }
  }

  /** The 3 unknowns at offset equal a value */
  addEquals(offset: number, value: Vec3, weight: number) {
    for (let i = 0; i < 3; i++) {
      this.addRow(new Map([[offset + i, weight]]), weight * value[i])
    }
  }

  solve(): number[] {
    // Gaussian elimination with partial pivoting, on a copy. Images are only
    // aligned when they're constrained enough (see CONSTRAINTS_NEEDED), so
    // the system is determined unless points are in degenerate positions
    const n = this.size
    const a = this.ata.map((row, i) => [...row, this.atb[i]])
    for (let col = 0; col < n; col++) {
      let pivot = col
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) {
          pivot = r
        }
      }
      [a[col], a[pivot]] = [a[pivot], a[col]]
      if (Math.abs(a[col][col]) < 1e-300) {
        continue
      }
      for (let r = col + 1; r < n; r++) {
        const f = a[r][col] / a[col][col]
        for (let c = col; c <= n; c++) {
          a[r][c] -= f * a[col][c]
        }
      }
    }
    const x = new Array(n).fill(0)
    for (let r = n - 1; r >= 0; r--) {
      let sum = a[r][n]
      for (let c = r + 1; c < n; c++) {
        sum -= a[r][c] * x[c]
      }
      x[r] = Math.abs(a[r][r]) < 1e-300 ? 0 : sum / a[r][r]
    }
    return x
  }
}
