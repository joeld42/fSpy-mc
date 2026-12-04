import { describe, test, expect, beforeAll } from 'vitest'
import rootReducer from '../../src/gui/reducers/root'
import { StoreState } from '../../src/gui/types/store-state'
import {
  AppAction, addImage, removeImage, setActiveImage, setSolverResults,
  adjustFirstVanishingPoint, setImageOpacity, setCalibrationMode, setOrigin, loadDefaultState,
  setFirstVanishingPointAxis, setAbsoluteFocalLength1VP
} from '../../src/gui/actions'
import { CalibrationMode } from '../../src/gui/types/global-settings'
import { defaultControlPointsStateBase, defaultControlPointsState1VP, defaultControlPointsState2VP } from '../../src/gui/defaults/control-points-state'
import { Axis } from '../../src/gui/types/calibration-settings'
import { ImageState } from '../../src/gui/types/image-state'

// The UI state reducer notifies the main process through the preload API
beforeAll(() => {
  (globalThis as any).window = { fspy: { send: () => {} } }
})

const image = (name: string): ImageState => ({ width: 100, height: 50, url: `blob:${name}`, data: new Uint8Array([1]) })

function run(...actions: AppAction[]): StoreState {
  return actions.reduce<StoreState>((state, action) => rootReducer(state, action), rootReducer(undefined, { type: '@@INIT' } as any))
}

describe('multi-image project state', () => {
  test('adding images appends them and activates the new one', () => {
    const state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'))
    expect(state.images.map(i => i.fileName)).toEqual(['a.jpg', 'b.jpg'])
    expect(state.activeImageId).toBe(state.images[1].id)
    expect(state.images[0].id).not.toBe(state.images[1].id)
  })

  test('edits apply only to the active image', () => {
    let state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'))
    const [a, b] = state.images
    state = rootReducer(state, setActiveImage(a.id))
    state = rootReducer(state, setOrigin({ x: 0.1, y: 0.2 }))
    state = rootReducer(state, setCalibrationMode(CalibrationMode.OneVanishingPoint))
    expect(state.images[0].controlPointsStateBase.origin).toEqual({ x: 0.1, y: 0.2 })
    expect(state.images[0].globalSettings.calibrationMode).toBe(CalibrationMode.OneVanishingPoint)
    // The other image is untouched (same object)
    expect(state.images[1]).toBe(b)
  })

  test('dragging a vanishing point line does not leak into other images or the defaults', () => {
    // Regression test: the reducers used to modify line segments in place
    const defaultsBefore = structuredClone(defaultControlPointsStateBase)
    let state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'))
    const otherBefore = structuredClone(state.images[0].controlPointsStateBase)
    state = rootReducer(state, adjustFirstVanishingPoint(0, 1, { x: 0.9, y: 0.9 }))
    expect(state.images[1].controlPointsStateBase.firstVanishingPoint.lineSegments[0][1]).toEqual({ x: 0.9, y: 0.9 })
    expect(state.images[0].controlPointsStateBase).toEqual(otherBefore)
    expect(defaultControlPointsStateBase).toEqual(defaultsBefore)
  })

  test('new images copy the active image\'s setup but not its control points', () => {
    let state = run(addImage(image('a'), 'a.jpg'))
    expect(state.images[0].originIsPlaced).toBe(true)
    state = rootReducer(state, setCalibrationMode(CalibrationMode.OneVanishingPoint))
    state = rootReducer(state, setFirstVanishingPointAxis(Axis.NegativeZ))
    state = rootReducer(state, setAbsoluteFocalLength1VP(50))
    state = rootReducer(state, setOrigin({ x: 0.1, y: 0.2 }))
    state = rootReducer(state, addImage(image('b'), 'b.jpg'))
    const added = state.images[1]
    expect(added.globalSettings.calibrationMode).toBe(CalibrationMode.OneVanishingPoint)
    expect(added.calibrationSettingsBase.firstVanishingPointAxis).toBe(Axis.NegativeZ)
    expect(added.calibrationSettings1VP.absoluteFocalLength).toBe(50)
    expect(added.controlPointsStateBase).toEqual(defaultControlPointsStateBase)
    expect(added.controlPointsState1VP).toEqual(defaultControlPointsState1VP)
    expect(added.controlPointsState2VP).toEqual(defaultControlPointsState2VP)
    expect(added.markerPositions).toEqual({})
    expect(added.originIsPlaced).toBe(false)
  })

  test('view settings apply to all images', () => {
    const state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'), setImageOpacity(0.7))
    expect(state.images.map(i => i.globalSettings.imageOpacity)).toEqual([0.7, 0.7])
  })

  test('solver results are routed by image id', () => {
    let state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'))
    const [a, b] = state.images
    state = rootReducer(state, setSolverResults({ [a.id]: { errors: ['bad'], warnings: [], cameraParameters: null } }))
    expect(state.images[0].solverResult.errors).toEqual(['bad'])
    expect(state.images[1]).toBe(b)
  })

  test('removing the active image activates its neighbor', () => {
    let state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'), addImage(image('c'), 'c.jpg'))
    const [a, b, c] = state.images
    state = rootReducer(state, setActiveImage(b.id))
    state = rootReducer(state, removeImage(b.id))
    expect(state.images.map(i => i.id)).toEqual([a.id, c.id])
    expect(state.activeImageId).toBe(c.id)
    state = rootReducer(state, removeImage(c.id))
    expect(state.activeImageId).toBe(a.id)
    state = rootReducer(state, removeImage(a.id))
    expect(state.activeImageId).toBe(null)
  })

  test('a new project has no images', () => {
    const state = run(addImage(image('a'), 'a.jpg'), loadDefaultState())
    expect(state.images).toEqual([])
    expect(state.activeImageId).toBe(null)
  })

  test('unrelated actions return the same state object', () => {
    const state = run(addImage(image('a'), 'a.jpg'))
    expect(rootReducer(state, { type: 'SOMETHING_ELSE' } as any)).toBe(state)
  })
})
