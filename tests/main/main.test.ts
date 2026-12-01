import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { isProjectFile, readProjectFile, writeProjectFile } from '../../src/main/project-file-io'

const examplePath = join(__dirname, '../../assets/electron/example.fspy')

describe('project file io', () => {
  let dir: string
  beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'fspy-test-')) })
  afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

  test('reads the bundled version 1 example project', () => {
    expect(isProjectFile(examplePath)).toBe(true)
    const result = readProjectFile(examplePath)
    if (!result.ok) throw new Error('failed to read example')
    expect(result.version).toBe(1)
    expect(JSON.parse(result.stateJson).globalSettings.calibrationMode).toBe('TwoVanishingPoints')
    expect(result.images).toHaveLength(1)
    expect(result.images[0].length).toBeGreaterThan(0)
  })

  test('writes version 2 and round trips state and several images', () => {
    const path = join(dir, 'multi.fspy')
    const images = [new Uint8Array([1, 2, 3]), new Uint8Array(0), new Uint8Array([4, 5])]
    writeProjectFile(path, '{"images":[]}', images)
    const result = readProjectFile(path)
    expect(result).toEqual({ ok: true, version: 2, stateJson: '{"images":[]}', images })
  })

  test('round trips the example image data unchanged', () => {
    const example = readProjectFile(examplePath)
    if (!example.ok) throw new Error('failed to read example')
    const path = join(dir, 'example-v2.fspy')
    writeProjectFile(path, example.stateJson, example.images)
    const result = readProjectFile(path)
    if (!result.ok) throw new Error('failed to read written file')
    expect(Buffer.from(result.images[0]).equals(Buffer.from(example.images[0]))).toBe(true)
  })

  test('handles projects without images', () => {
    const path = join(dir, 'no-images.fspy')
    writeProjectFile(path, '{"a":1}', [])
    expect(readProjectFile(path)).toEqual({ ok: true, version: 2, stateJson: '{"a":1}', images: [] })
  })

  test('rejects files that are not projects', () => {
    const path = join(dir, 'image.png')
    writeFileSync(path, 'not a project')
    expect(isProjectFile(path)).toBe(false)
    expect(isProjectFile(join(dir, 'missing.fspy'))).toBe(false)
    expect(readProjectFile(path)).toEqual({ ok: false, error: 'notProjectFile' })
  })

  test('rejects unsupported versions', () => {
    const path = join(dir, 'v3.fspy')
    const data = Buffer.from(readFileSync(examplePath))
    data.writeUInt32LE(3, 4)
    writeFileSync(path, data)
    expect(readProjectFile(path)).toEqual({ ok: false, error: 'unsupportedVersion', version: 3 })
  })

  test('reports truncated files instead of throwing', () => {
    const path = join(dir, 'truncated.fspy')
    writeProjectFile(path, '{}', [new Uint8Array(100)])
    writeFileSync(path, readFileSync(path).subarray(0, 40))
    expect(readProjectFile(path)).toEqual({ ok: false, error: 'readFailed' })
  })
})
