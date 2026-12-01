import { describe, test, expect, beforeAll } from 'vitest'
import rootReducer from '../../src/gui/reducers/root'
import { StoreState } from '../../src/gui/types/store-state'
import {
  AppAction, addImage, setActiveImage, addMarker, removeMarker, renameMarker,
  placeMarker, unplaceMarker, moveMarker, selectMarker, loadDefaultState
} from '../../src/gui/actions'
import { ImageState } from '../../src/gui/types/image-state'
import { freeMarkerPosition } from '../../src/gui/reducers/markers'

beforeAll(() => {
  (globalThis as any).window = { fspy: { send: () => {} } }
})

const image = (name: string): ImageState => ({ width: 100, height: 50, url: `blob:${name}`, data: new Uint8Array([1]) })

function run(...actions: AppAction[]): StoreState {
  return actions.reduce<StoreState>((state, action) => rootReducer(state, action), rootReducer(undefined, { type: '@@INIT' } as any))
}

describe('markers', () => {
  test('adding a marker places it in the active image only, and selects it', () => {
    const state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'), addMarker('m1'))
    expect(state.markers).toEqual([{ id: 'm1', name: 'Marker 1', color: expect.any(String) }])
    expect(state.images[0].markerPositions).toEqual({})
    expect(state.images[1].markerPositions).toEqual({ m1: { x: 0.5, y: 0.5 } })
    expect(state.uiState.selectedMarkerId).toBe('m1')
  })

  test('markers get distinct names and colors, and don\'t stack when placed', () => {
    const state = run(addImage(image('a'), 'a.jpg'), addMarker('m1'), addMarker('m2'), addMarker('m3'))
    expect(state.markers.map(m => m.name)).toEqual(['Marker 1', 'Marker 2', 'Marker 3'])
    expect(new Set(state.markers.map(m => m.color)).size).toBe(3)
    const positions = Object.values(state.images[0].markerPositions)
    expect(new Set(positions.map(p => `${p.x},${p.y}`)).size).toBe(3)
  })

  test('a marker is placed, moved and unplaced per image', () => {
    let state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'), addMarker('m1'))
    const [a, b] = state.images
    state = rootReducer(state, moveMarker('m1', { x: 0.2, y: 0.3 }))
    state = rootReducer(state, setActiveImage(a.id))
    // Moving a marker that isn't placed in the active image does nothing
    expect(rootReducer(state, moveMarker('m1', { x: 0.9, y: 0.9 }))).toBe(state)
    state = rootReducer(state, placeMarker('m1'))
    state = rootReducer(state, moveMarker('m1', { x: 0.7, y: 0.6 }))
    expect(state.images[0].markerPositions.m1).toEqual({ x: 0.7, y: 0.6 })
    expect(state.images[1].markerPositions.m1).toEqual({ x: 0.2, y: 0.3 })

    state = rootReducer(state, unplaceMarker('m1'))
    expect(state.images[0].markerPositions).toEqual({})
    expect(state.images[1].markerPositions.m1).toEqual({ x: 0.2, y: 0.3 })
    expect(state.markers).toHaveLength(1)
    expect(state.images[1].id).toBe(b.id)
  })

  test('deleting a marker removes it from all images and clears the selection', () => {
    let state = run(addImage(image('a'), 'a.jpg'), addMarker('m1'), addImage(image('b'), 'b.jpg'), placeMarker('m1'), addMarker('m2'))
    state = rootReducer(state, selectMarker('m1'))
    state = rootReducer(state, removeMarker('m1'))
    expect(state.markers.map(m => m.id)).toEqual(['m2'])
    expect(state.images.map(i => Object.keys(i.markerPositions))).toEqual([[], ['m2']])
    expect(state.uiState.selectedMarkerId).toBe(null)
    // The freed name is reused
    state = rootReducer(state, addMarker('m3'))
    expect(state.markers.map(m => m.name)).toEqual(['Marker 2', 'Marker 1'])
  })

  test('renaming', () => {
    const state = run(addImage(image('a'), 'a.jpg'), addMarker('m1'), renameMarker('m1', 'Door corner'))
    expect(state.markers[0].name).toBe('Door corner')
  })

  test('new images don\'t copy marker positions; a new project has no markers', () => {
    let state = run(addImage(image('a'), 'a.jpg'), addMarker('m1'), addImage(image('b'), 'b.jpg'))
    expect(state.images[1].markerPositions).toEqual({})
    state = rootReducer(state, loadDefaultState())
    expect(state.markers).toEqual([])
    expect(state.uiState.selectedMarkerId).toBe(null)
  })

  test('free positions avoid existing markers', () => {
    expect(freeMarkerPosition([])).toEqual({ x: 0.5, y: 0.5 })
    const second = freeMarkerPosition([{ x: 0.5, y: 0.5 }])
    expect(Math.hypot(second.x - 0.5, second.y - 0.5)).toBeGreaterThanOrEqual(0.04)
  })
})
