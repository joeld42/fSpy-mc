import { describe, test, expect, beforeAll } from 'vitest'
import { AppAction, addImage, setOrigin } from '../../src/gui/actions'

const sent: string[] = []
beforeAll(() => {
  (globalThis as any).window = { fspy: { send: (channel: string) => sent.push(channel) } }
})

describe('store', () => {
  test('an edit is solved and marked unsaved within the same dispatch', async () => {
    // The real store, with its middleware. Imported after window.fspy exists
    const { default: store } = await import('../../src/gui/store/store')
    const dispatch = (action: AppAction) => store.dispatch(action)

    dispatch(addImage({ width: 1000, height: 600, url: null, data: new Uint8Array([1]) }, 'a.jpg'))
    const solvedAfterAdd = store.getState().images[0].solverResult
    expect(solvedAfterAdd.cameraParameters).not.toBe(null)

    // Dragging the origin re-solves synchronously: no deferred second update
    // (which made solved overlays lag behind the dragged point)
    dispatch(setOrigin({ x: 0.3, y: 0.4 }))
    const image = store.getState().images[0]
    expect(image.solverResult).not.toBe(solvedAfterAdd)
    expect(image.solverResult.cameraParameters).not.toBe(null)
    expect(store.getState().uiState.projectHasUnsavedChanges).toBe(true)

    // Setting the unsaved flag again changes nothing and notifies the main process once
    const before = store.getState().uiState
    dispatch(setOrigin({ x: 0.31, y: 0.4 }))
    expect(store.getState().uiState).toBe(before)
    expect(sent.filter(c => c === 'SetDocumentStateMessage')).toHaveLength(1)
  })
})
