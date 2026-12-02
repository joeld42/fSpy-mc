import { describe, test, expect, beforeAll } from 'vitest'
import { join } from 'path'
import rootReducer from '../../src/gui/reducers/root'
import { StoreState } from '../../src/gui/types/store-state'
import {
  AppAction, addImage, addCamera, removeCamera, setImageCamera, setActiveImage, setCameraPreset,
  setPrincipalPoint, setPrincipalPointMode2VP, setAbsoluteFocalLength1VP, setCameraFocalLengthMode,
  adjustSecondVanishingPoint
} from '../../src/gui/actions'
import { ImageState } from '../../src/gui/types/image-state'
import { FocalLengthMode, CameraConfig } from '../../src/gui/types/camera-config'
import { PrincipalPointMode2VP } from '../../src/gui/types/calibration-settings'
import { CalibrationMode } from '../../src/gui/types/global-settings'
import { ImageDocument } from '../../src/gui/types/image-document'
import { readProjectFile } from '../../src/main/project-file-io'
import { solveProject, sharedFocalLengthIsAgreedOn } from '../../src/gui/solver/project-solver'
import { cameraSettingsFromImage, createCameraConfig } from '../../src/gui/defaults/image-document'
import { effectiveImage } from '../../src/gui/store/selectors'
import Solver from '../../src/gui/solver/solver'
import Transform from '../../src/gui/solver/transform'
import SavedState from '../../src/gui/io/saved-state'
import { focalLength35mmFromRelative } from '../../src/gui/io/exif'

beforeAll(() => {
  (globalThis as any).window = { fspy: { send: () => {} } }
})

const image = (name: string): ImageState => ({ width: 100, height: 50, url: `blob:${name}`, data: new Uint8Array([1]) })

function run(...actions: AppAction[]): StoreState {
  return actions.reduce<StoreState>((state, action) => rootReducer(state, action), rootReducer(undefined, { type: '@@INIT' } as any))
}

const cameraOf = (state: StoreState, index: number) => state.cameras.find(c => c.id === state.images[index].cameraId)!

describe('camera configs in project state', () => {
  test('the first image gets a camera, later images share it', () => {
    const state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'))
    expect(state.cameras).toHaveLength(1)
    expect(state.images.map(i => i.cameraId)).toEqual([state.cameras[0].id, state.cameras[0].id])
  })

  test('camera settings edited on one image apply to the other images using that camera only', () => {
    let state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'), addImage(image('c'), 'c.jpg'))
    // Image c gets its own camera
    state = rootReducer(state, addCamera())
    expect(state.cameras).toHaveLength(2)
    const [a, b, c] = state.images
    expect(c.cameraId).not.toBe(a.cameraId)

    // Edit the camera of image a
    state = rootReducer(state, setActiveImage(a.id))
    state = rootReducer(state, setCameraPreset('canon_1d'))
    state = rootReducer(state, setPrincipalPointMode2VP(PrincipalPointMode2VP.Manual))
    state = rootReducer(state, setPrincipalPoint({ x: 0.4, y: 0.6 }))

    const merged = state.images.map(i => effectiveImage(state, i))
    expect(merged.map(i => i.calibrationSettingsBase.cameraData.presetId)).toEqual(['canon_1d', 'canon_1d', null])
    expect(merged.map(i => i.calibrationSettings2VP.principalPointMode)).toEqual(['Manual', 'Manual', 'Default'])
    expect(merged[1].controlPointsStateBase.principalPoint).toEqual({ x: 0.4, y: 0.6 })
    // The images themselves are untouched: camera edits only change the camera
    expect(state.images[1]).toBe(b)
  })

  test('the focal length input is per image or per camera depending on the camera\'s mode', () => {
    let state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'))
    state = rootReducer(state, setAbsoluteFocalLength1VP(35))
    expect(state.images.map(i => i.calibrationSettings1VP.absoluteFocalLength)).toEqual([24, 35])

    state = rootReducer(state, setCameraFocalLengthMode(state.cameras[0].id, FocalLengthMode.Shared))
    state = rootReducer(state, setAbsoluteFocalLength1VP(50))
    expect(state.cameras[0].sharedFocalLength).toBe(50)
    expect(state.images.map(i => effectiveImage(state, i).calibrationSettings1VP.absoluteFocalLength)).toEqual([50, 50])
  })

  test('removing a camera moves its images to the remaining camera', () => {
    let state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'), addCamera())
    const removed = state.images[1].cameraId
    state = rootReducer(state, removeCamera(removed))
    expect(state.cameras.map(c => c.id)).not.toContain(removed)
    expect(state.images[1].cameraId).toBe(state.cameras[0].id)
    // The last camera can't be removed
    expect(rootReducer(state, removeCamera(state.cameras[0].id))).toBe(state)
  })

  test('images can be switched between cameras', () => {
    let state = run(addImage(image('a'), 'a.jpg'), addImage(image('b'), 'b.jpg'), addCamera())
    expect(cameraOf(state, 1)).not.toBe(cameraOf(state, 0))
    state = rootReducer(state, setImageCamera(state.images[0].cameraId))
    expect(cameraOf(state, 1)).toBe(cameraOf(state, 0))
  })
})

describe('shared focal length solve', () => {
  // The example project as an image document with its own camera
  function exampleImage(): { image: ImageDocument, camera: CameraConfig } {
    const file = readProjectFile(join(__dirname, '../../assets/electron/example.fspy'))
    if (!file.ok) throw new Error('failed to read example')
    const saved: SavedState = JSON.parse(file.stateJson)
    const camera = { ...createCameraConfig([]), ...cameraSettingsFromImage(saved) }
    const image: ImageDocument = {
      ...saved,
      id: 'example',
      cameraId: camera.id,
      fileName: null,
      markerPositions: {},
      originIsPlaced: true,
      exif: null,
      image: { width: saved.cameraParameters!.imageWidth, height: saved.cameraParameters!.imageHeight, url: null, data: null },
      solverResult: { errors: [], warnings: [], cameraParameters: null }
    }
    return { image, camera }
  }

  const copy = (image: ImageDocument, id: string): ImageDocument => ({ ...structuredClone(image), id })

  // image with the end of its first second vanishing point line moved to (x, y)
  function moved(image: ImageDocument, camera: CameraConfig, x: number, y: number): ImageDocument {
    const state: any = { images: [image], cameras: [camera], activeImageId: image.id, cameraSolveInfo: {} }
    return rootReducer(state, adjustSecondVanishingPoint(0, 1, { x, y })).images[0]
  }

  // Four images, three identical and one, 'off', with a line moved so it gives another focal length
  function threeAgreeOneOff() {
    const { image, camera } = exampleImage()
    image.calibrationSettings2VP.quadModeEnabled = false
    const shared = { ...camera, focalLengthMode: FocalLengthMode.Shared }
    const segment = image.controlPointsState2VP.secondVanishingPoint.lineSegments[0][1]
    const off = moved(copy(image, 'off'), shared, segment.x + 0.02, segment.y)
    const images = [copy(image, 'a'), copy(image, 'b'), off, copy(image, 'c')]
    const fGood = solveProject([images[0]], [camera]).results.a.cameraParameters!.relativeFocalLength
    const fOff = solveProject([off], [camera]).results.off.cameraParameters!.relativeFocalLength
    return { images, camera, shared, fGood, fOff }
  }

  const relevantWarnings = (warnings: string[]) => warnings.filter(w => !/Not aligned/.test(w))

  test('one image that disagrees with the rest doesn\'t move the shared focal length, and is pointed out', () => {
    const { images, camera, shared, fGood, fOff } = threeAgreeOneOff()
    expect(Math.abs(fGood - fOff) / fGood).toBeGreaterThan(0.05)

    const { results, cameraSolveInfo } = solveProject(images, [shared])
    const info = cameraSolveInfo[camera.id]
    expect(Solver.relativeFocalLength(info.focalLength, camera.cameraData)).toBeCloseTo(fGood, 10)
    expect(info.sourceImageIds).toEqual(['a', 'b', 'off', 'c'])
    expect(info.disagreeingImageIds).toEqual(['off'])
    for (const id of ['a', 'b', 'c']) {
      expect(results[id].errors).toEqual([])
      expect(relevantWarnings(results[id].warnings)).toEqual([])
    }
    expect(results.off.errors).toEqual([])
    expect(results.off.cameraParameters!.relativeFocalLength).toBeCloseTo(fGood, 10)
    const warnings = relevantWarnings(results.off.warnings)
    expect(warnings.some(w => /This image's lines give .* 3 of the other images .* agree/.test(w))).toBe(true)
    expect(warnings.some(w => /zoom lens|per-image/.test(w))).toBe(false)
  })

  test('when images agree with each other but not with their EXIF, the EXIF is blamed', () => {
    const { images, camera, shared, fGood } = threeAgreeOneOff()
    const { width, height } = images[0].image as { width: number, height: number }
    const exifFocalLength = Math.round(focalLength35mmFromRelative(fGood, width, height) * 0.8)
    for (const image of images) {
      image.exif = { make: 'Phone', model: 'Phone', focalLengthIn35mmFilm: exifFocalLength, orientation: 1 }
    }
    // Shared: the lines are right, so no image warns about it (the camera panel notes it instead)
    const { results, cameraSolveInfo } = solveProject(images, [shared])
    expect(sharedFocalLengthIsAgreedOn(cameraSolveInfo[camera.id])).toBe(true)
    for (const id of ['a', 'b', 'c']) {
      expect(relevantWarnings(results[id].warnings)).toEqual([])
    }

    // A lone image can't tell which is off
    const lone = solveProject([images[0]], [camera]).results.a.warnings
    expect(lone.some(w => /Either the vanishing point lines are imprecise, or the EXIF value is off/.test(w))).toBe(true)
  })

  test('per image mode matches solving the image on its own', () => {
    const { image, camera } = exampleImage()
    const { results } = solveProject([image], [camera])
    expect(results.example.errors).toEqual([])
    expect(results.example.cameraParameters!.horizontalFieldOfView)
      .toBeCloseTo(exampleImage().image.solverResult.cameraParameters?.horizontalFieldOfView ?? 0.8098745307314665, 10)
  })

  test('identical images in shared mode keep their focal length', () => {
    const { image, camera } = exampleImage()
    const shared = { ...camera, focalLengthMode: FocalLengthMode.Shared }
    const perImage = solveProject([image], [camera]).results.example.cameraParameters!
    const { results, cameraSolveInfo } = solveProject([copy(image, 'a'), copy(image, 'b')], [shared])
    expect(cameraSolveInfo[camera.id].sourceImageIds).toEqual(['a', 'b'])
    for (const id of ['a', 'b']) {
      expect(results[id].errors).toEqual([])
      // (Not aligned with each other, since they share no markers: not what this test is about)
      expect(results[id].warnings.filter(w => !/Not aligned/.test(w))).toEqual([])
      expect(results[id].cameraParameters!.relativeFocalLength).toBeCloseTo(perImage.relativeFocalLength, 10)
    }
  })

  test('two images that disagree get the median (mean) focal length, a valid rotation, and a warning', () => {
    const { image, camera } = exampleImage()
    const shared = { ...camera, focalLengthMode: FocalLengthMode.Shared }
    // Turn off rectangle mode and move one end of a second vanishing point
    // line to change what image b gives for the focal length
    const a = copy(image, 'a')
    let b = copy(image, 'b')
    b.calibrationSettings2VP.quadModeEnabled = false
    a.calibrationSettings2VP.quadModeEnabled = false
    const segment = b.controlPointsState2VP.secondVanishingPoint.lineSegments[0][1]
    b = moved(b, shared, segment.x + 0.02, segment.y)

    const fA = solveProject([a], [camera]).results.a.cameraParameters!.relativeFocalLength
    const fB = solveProject([b], [camera]).results.b.cameraParameters!.relativeFocalLength
    expect(Math.abs(fA - fB) / fA).toBeGreaterThan(0.05)

    const { results, cameraSolveInfo } = solveProject([a, b], [shared])
    expect(Solver.relativeFocalLength(cameraSolveInfo[camera.id].focalLength, camera.cameraData)).toBeCloseTo((fA + fB) / 2, 10)
    for (const id of ['a', 'b']) {
      const result = results[id]
      expect(result.errors).toEqual([])
      expect(result.cameraParameters!.relativeFocalLength).toBeCloseTo((fA + fB) / 2, 10)
      expect(result.warnings.some(w => /differ by/.test(w))).toBe(true)
      // The camera rotation is a proper rotation
      const m = result.cameraParameters!.viewTransform.matrix
      const rotation = Transform.fromMatrix([[m[0][0], m[0][1], m[0][2], 0], [m[1][0], m[1][1], m[1][2], 0], [m[2][0], m[2][1], m[2][2], 0], [0, 0, 0, 1]])
      expect(rotation.determinant).toBeCloseTo(1, 10)
    }
  })

  test('1VP images use the focal length estimated from the camera\'s 2VP images', () => {
    const { image, camera } = exampleImage()
    const shared = { ...camera, focalLengthMode: FocalLengthMode.Shared }
    const oneVP = copy(image, 'one')
    oneVP.globalSettings.calibrationMode = CalibrationMode.OneVanishingPoint
    oneVP.calibrationSettings1VP.absoluteFocalLength = 100 // ignored in shared mode
    const { results } = solveProject([copy(image, 'two'), oneVP], [shared])
    expect(results.one.errors).toEqual([])
    expect(results.one.cameraParameters!.relativeFocalLength).toBeCloseTo(results.two.cameraParameters!.relativeFocalLength, 10)
  })

  test('a fixed lens preset sets the focal length', () => {
    const { image, camera } = exampleImage()
    const iphone = { ...camera, focalLengthMode: FocalLengthMode.Shared, cameraData: { ...camera.cameraData, presetId: 'iphone_6s' } }
    const { cameraSolveInfo } = solveProject([image], [iphone])
    expect(cameraSolveInfo[camera.id]).toEqual({ focalLength: 4.15, sourceImageIds: [], disagreeingImageIds: [] })
  })
})
