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

  test('reads the bundled example project', () => {
    expect(isProjectFile(examplePath)).toBe(true)
    const result = readProjectFile(examplePath)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(JSON.parse(result.stateJson).globalSettings.calibrationMode).toBe('TwoVanishingPoints')
      expect(result.imageData!.length).toBeGreaterThan(0)
    }
  })

  test('round trips state and image data byte for byte', () => {
    const original = readFileSync(examplePath)
    const result = readProjectFile(examplePath)
    if (!result.ok) throw new Error('failed to read example')
    const path = join(dir, 'roundtrip.fspy')
    writeProjectFile(path, result.stateJson, result.imageData)
    expect(readFileSync(path).equals(original)).toBe(true)
  })

  test('handles projects without image data', () => {
    const path = join(dir, 'no-image.fspy')
    writeProjectFile(path, '{"a":1}', null)
    expect(readProjectFile(path)).toEqual({ ok: true, stateJson: '{"a":1}', imageData: null })
  })

  test('rejects files that are not projects', () => {
    const path = join(dir, 'image.png')
    writeFileSync(path, 'not a project')
    expect(isProjectFile(path)).toBe(false)
    expect(isProjectFile(join(dir, 'missing.fspy'))).toBe(false)
    expect(readProjectFile(path)).toEqual({ ok: false, error: 'notProjectFile' })
  })

  test('rejects unsupported versions', () => {
    const path = join(dir, 'v2.fspy')
    const data = Buffer.from(readFileSync(examplePath))
    data.writeUInt32LE(2, 4)
    writeFileSync(path, data)
    expect(readProjectFile(path)).toEqual({ ok: false, error: 'unsupportedVersion', version: 2 })
  })
})
