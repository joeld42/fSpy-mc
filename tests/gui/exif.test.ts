import { describe, test, expect, beforeAll } from 'vitest'
import { join } from 'path'
import { readProjectFile } from '../../src/main/project-file-io'
import {
  readExif, relativeFocalLengthFrom35mm, focalLength35mmFromRelative, cameraPresetForExif, exifCameraKey, exifCameraName, ExifInfo
} from '../../src/gui/io/exif'
import rootReducer from '../../src/gui/reducers/root'
import { StoreState } from '../../src/gui/types/store-state'
import { AppAction, addImage } from '../../src/gui/actions'
import { FocalLengthMode, CameraConfig } from '../../src/gui/types/camera-config'
import { ImageDocument } from '../../src/gui/types/image-document'
import { solveProject } from '../../src/gui/solver/project-solver'
import { cameraSettingsFromImage, createCameraConfig } from '../../src/gui/defaults/image-document'
import SavedState from '../../src/gui/io/saved-state'

beforeAll(() => {
  (globalThis as any).window = { fspy: { send: () => {} } }
})

function exampleProject() {
  const file = readProjectFile(join(__dirname, '../../assets/electron/example.fspy'))
  if (!file.ok) throw new Error('failed to read example')
  return { state: JSON.parse(file.stateJson) as SavedState, imageData: file.images[0] }
}

/** A minimal JPEG with an EXIF block, big endian, built by hand */
function jpegWithExif(): Uint8Array {
  const entries: [number, number, number, number[]][] = [] // tag, type, count, value bytes (padded to 4) or offset
  const extra: number[] = []
  const DATA_START = 8 + 2 + 5 * 12 + 4 // header, count, 5 entries, next IFD
  const ascii = (tag: number, text: string) => {
    const bytes = [...new TextEncoder().encode(text), 0]
    if (bytes.length <= 4) {
      entries.push([tag, 2, bytes.length, [...bytes, 0, 0, 0, 0].slice(0, 4)])
    } else {
      const offset = DATA_START + extra.length
      extra.push(...bytes)
      entries.push([tag, 2, bytes.length, u32(offset)])
    }
  }
  const u32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]
  ascii(0x010F, 'ACME')
  ascii(0x0110, 'Phone 9 Pro')
  ascii(0xA434, 'Phone 9 Pro back camera 2.02mm f/1.7')
  entries.push([0xA405, 3, 1, [0, 12, 0, 0]]) // 35 mm equivalent: SHORT 12
  const rationalOffset = DATA_START + extra.length
  extra.push(...u32(202), ...u32(100))
  entries.push([0x920A, 5, 1, u32(rationalOffset)]) // focal length: RATIONAL 2.02
  const tiff = [0x4D, 0x4D, 0, 42, ...u32(8), 0, entries.length]
  for (const [tag, type, count, value] of entries) {
    tiff.push(tag >> 8, tag & 255, 0, type, ...u32(count), ...value)
  }
  tiff.push(...u32(0), ...extra)
  const app1 = [...new TextEncoder().encode('Exif'), 0, 0, ...tiff]
  const size = app1.length + 2
  return new Uint8Array([0xFF, 0xD8, 0xFF, 0xE1, size >> 8, size & 255, ...app1, 0xFF, 0xDA, 0, 0])
}

describe('reading EXIF', () => {
  test('a real photo: the app example, from a Canon EOS 60D', () => {
    expect(readExif(exampleProject().imageData)).toEqual({
      make: 'Canon', model: 'Canon EOS 60D', focalLength: 24, orientation: 1
    })
  })

  test('big endian, a lens model and a 35 mm equivalent focal length', () => {
    expect(readExif(jpegWithExif())).toEqual({
      make: 'ACME',
      model: 'Phone 9 Pro',
      lensModel: 'Phone 9 Pro back camera 2.02mm f/1.7',
      focalLength: 2.02,
      focalLengthIn35mmFilm: 12
    })
  })

  test('other formats and damaged data give null, never an exception', () => {
    expect(readExif(new Uint8Array([0x89, 0x50, 0x4E, 0x47, 1, 2, 3]))).toBe(null) // PNG
    expect(readExif(new Uint8Array([]))).toBe(null)
    const truncated = jpegWithExif().subarray(0, 40)
    expect(() => readExif(truncated)).not.toThrow()
  })
})

describe('focal lengths', () => {
  test('35 mm equivalent to field of view: a 12 mm equivalent 4:3 photo is about 110.5 degrees wide', () => {
    const relative = relativeFocalLengthFrom35mm(12, 4080, 3072)
    expect(2 * Math.atan(1 / relative) * 180 / Math.PI).toBeCloseTo(110.5, 1)
    expect(focalLength35mmFromRelative(relative, 4080, 3072)).toBeCloseTo(12, 10)
    // A 50 mm equivalent 3:2 photo has the same view as a 50 mm lens on 35 mm film: 39.6 degrees
    expect(2 * Math.atan(1 / relativeFocalLengthFrom35mm(50, 6000, 4000)) * 180 / Math.PI).toBeCloseTo(39.6, 1)
  })

  test('camera presets are matched from the EXIF model', () => {
    expect(cameraPresetForExif({ make: 'Canon', model: 'Canon EOS 60D' })).toBe('canon_60d')
    expect(cameraPresetForExif({ make: 'NIKON CORPORATION', model: 'NIKON D7000' })).toMatch(/d7000/)
    expect(cameraPresetForExif({ make: 'Google', model: 'Pixel 10 Pro' })).toBe(null)
  })

  test('camera names and keys', () => {
    const pixel: ExifInfo = { make: 'Google', model: 'Pixel 10 Pro', lensModel: 'Pixel 10 Pro back camera 2.02mm f/1.7', focalLength: 2.02, focalLengthIn35mmFilm: 12 }
    expect(exifCameraName(pixel)).toBe('Pixel 10 Pro back camera 2.02mm f/1.7')
    expect(exifCameraName({ make: 'Canon', model: 'Canon EOS 60D', focalLength: 24 })).toBe('Canon EOS 60D 24mm')
    expect(exifCameraName({ make: 'ACME', model: 'X1', focalLength: 35 })).toBe('ACME X1 35mm')
    expect(exifCameraKey(pixel)).not.toBe(exifCameraKey({ ...pixel, focalLength: 6.9, focalLengthIn35mmFilm: 24 }))
    expect(exifCameraKey({ make: 'Google', model: 'Pixel 10 Pro' })).toBe(null) // no focal length
  })
})

describe('cameras from EXIF', () => {
  const image = (name: string) => ({ width: 4080, height: 3072, url: `blob:${name}`, data: new Uint8Array([1]) })
  const wide: ExifInfo = { make: 'Google', model: 'Pixel 10 Pro', lensModel: 'Pixel 10 Pro back camera 2.02mm f/1.7', focalLength: 2.02, focalLengthIn35mmFilm: 12 }
  const main: ExifInfo = { make: 'Google', model: 'Pixel 10 Pro', lensModel: 'Pixel 10 Pro back camera 6.9mm f/1.68', focalLength: 6.9, focalLengthIn35mmFilm: 24 }
  const run = (...actions: AppAction[]) =>
    actions.reduce<StoreState>((state, action) => rootReducer(state, action), rootReducer(undefined, { type: '@@INIT' } as any))

  test('photos are grouped into cameras by camera and lens, using the EXIF focal length', () => {
    const state = run(addImage(image('a'), 'a.jpg', wide), addImage(image('b'), 'b.jpg', main), addImage(image('c'), 'c.jpg', wide))
    expect(state.cameras.map(c => [c.name, c.focalLengthMode])).toEqual([
      ['Pixel 10 Pro back camera 2.02mm f/1.7', FocalLengthMode.FromExif],
      ['Pixel 10 Pro back camera 6.9mm f/1.68', FocalLengthMode.FromExif]
    ])
    const cameraName = (i: number) => state.cameras.find(c => c.id === state.images[i].cameraId)!.name
    expect([0, 1, 2].map(cameraName)).toEqual([
      'Pixel 10 Pro back camera 2.02mm f/1.7', 'Pixel 10 Pro back camera 6.9mm f/1.68', 'Pixel 10 Pro back camera 2.02mm f/1.7'
    ])
    expect(state.images[0].exif).toEqual(wide)
    // No preset for phones: the sensor size comes from the crop factor (12 / 2.02) and the photo's 4:3 shape: 7.28 mm diagonal
    const sensor = state.cameras[0].cameraData
    expect([sensor.customSensorWidth, sensor.customSensorHeight]).toEqual([5.82, 4.38])
  })

  test('a camera from an older project whose photos are from the same camera and lens is reused', () => {
    let state = run(addImage(image('a'), 'a.jpg', null))
    // As if loaded from an older project: the photo has EXIF, its camera has no EXIF key
    state = { ...state, images: state.images.map(i => ({ ...i, exif: wide })) }
    state = rootReducer(state, addImage(image('b'), 'b.jpg', wide))
    expect(state.cameras).toHaveLength(1)
    expect(state.images[1].cameraId).toBe(state.cameras[0].id)
    // Its focal length mode is left as it was
    expect(state.cameras[0].focalLengthMode).toBe(FocalLengthMode.PerImage)
  })

  test('the sensor size comes from a matching preset; photos without EXIF use the active camera', () => {
    const state = run(addImage(image('a'), 'a.jpg', { make: 'Canon', model: 'Canon EOS 60D', focalLength: 24 }), addImage(image('b'), 'b.jpg', null))
    expect(state.cameras).toHaveLength(1)
    expect(state.cameras[0].cameraData.presetId).toBe('canon_60d')
    expect(state.images[1].cameraId).toBe(state.cameras[0].id)
  })
})

describe('solving with EXIF focal lengths', () => {
  function exampleImage(exif: ExifInfo | null, mode: FocalLengthMode): { image: ImageDocument, camera: CameraConfig } {
    const { state } = exampleProject()
    const camera = { ...createCameraConfig([]), ...cameraSettingsFromImage(state), focalLengthMode: mode }
    const image: ImageDocument = {
      ...state,
      id: 'example',
      cameraId: camera.id,
      fileName: null,
      markerPositions: {},
      originIsPlaced: true,
      exif,
      image: { width: 5184, height: 3456, url: null, data: null },
      solverResult: { errors: [], warnings: [], cameraParameters: null }
    }
    return { image, camera }
  }

  test('From EXIF: the focal length is the EXIF one, and the lines only set the rotation', () => {
    // The example's EXIF: 24 mm on the Canon 60D's APS-C sensor (22.3 mm wide)
    const { image, camera } = exampleImage({ make: 'Canon', model: 'Canon EOS 60D', focalLength: 24 }, FocalLengthMode.FromExif)
    const result = solveProject([image], [camera]).results.example
    expect(result.errors).toEqual([])
    expect(result.cameraParameters!.relativeFocalLength).toBeCloseTo(2 * 24 / 22.3, 10)
    const m = result.cameraParameters!.viewTransform.matrix
    const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
    expect(det).toBeCloseTo(1, 10)
  })

  test('From EXIF without an EXIF focal length: solved from the lines, with a note', () => {
    const { image, camera } = exampleImage(null, FocalLengthMode.FromExif)
    const result = solveProject([image], [camera]).results.example
    expect(result.cameraParameters!.relativeFocalLength).toBeCloseTo(2.3330, 3) // the lines' own estimate
    expect(result.warnings.join()).toMatch(/no focal length in its EXIF data/)
  })

  test('per image mode warns when the lines disagree with the EXIF focal length', () => {
    // The lines give 26 mm. A 24 mm EXIF value is within 10%; 35 mm isn't
    const close = exampleImage({ model: 'Canon EOS 60D', focalLength: 24 }, FocalLengthMode.PerImage)
    expect(solveProject([close.image], [close.camera]).results.example.warnings).toEqual([])
    const far = exampleImage({ model: 'Canon EOS 60D', focalLength: 35 }, FocalLengthMode.PerImage)
    expect(solveProject([far.image], [far.camera]).results.example.warnings.join()).toMatch(/differs from the photo's EXIF data .* by 26%/)
  })
})
