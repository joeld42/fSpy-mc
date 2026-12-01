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

import { cameraPresets } from '../solver/camera-presets'

/** Camera information from a photo's EXIF metadata. Fields are absent when not in the file */
export interface ExifInfo {
  make?: string
  model?: string
  lensModel?: string
  /** The lens' actual focal length, mm */
  focalLength?: number
  /** The focal length a 35 mm film camera would need for the same view, mm */
  focalLengthIn35mmFilm?: number
  /** 1 = upright. Others mean the image is stored rotated or mirrored */
  orientation?: number
}

const TAGS: { [tag: number]: keyof ExifInfo } = {
  0x010F: 'make',
  0x0110: 'model',
  0x0112: 'orientation',
  0x920A: 'focalLength',
  0xA405: 'focalLengthIn35mmFilm',
  0xA434: 'lensModel'
}
const EXIF_IFD_POINTER = 0x8769

/**
 * Reads the camera information from a JPEG's EXIF data. Returns null for
 * other formats, files without EXIF, or malformed data
 */
export function readExif(data: Uint8Array): ExifInfo | null {
  try {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
    if (view.getUint16(0) !== 0xFFD8) {
      return null // not a JPEG
    }
    // Find the APP1 segment holding the EXIF data
    let offset = 2
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset)
      if ((marker & 0xFF00) !== 0xFF00 || marker === 0xFFDA) {
        return null // start of image data: no EXIF
      }
      const size = view.getUint16(offset + 2)
      if (marker === 0xFFE1 && isExifHeader(data, offset + 4)) {
        return readTiff(new DataView(data.buffer, data.byteOffset + offset + 10, size - 8))
      }
      offset += 2 + size
    }
    return null
  } catch {
    return null
  }
}

function isExifHeader(data: Uint8Array, offset: number): boolean {
  return String.fromCharCode(...data.subarray(offset, offset + 4)) === 'Exif' && data[offset + 4] === 0 && data[offset + 5] === 0
}

function readTiff(tiff: DataView): ExifInfo | null {
  const littleEndian = tiff.getUint16(0) === 0x4949 // "II"
  const u16 = (o: number) => tiff.getUint16(o, littleEndian)
  const u32 = (o: number) => tiff.getUint32(o, littleEndian)
  const info: ExifInfo = {}
  const visited = new Set<number>()

  const readIfd = (ifdOffset: number) => {
    if (visited.has(ifdOffset) || ifdOffset + 2 > tiff.byteLength) {
      return
    }
    visited.add(ifdOffset)
    const count = u16(ifdOffset)
    for (let i = 0; i < count; i++) {
      const entry = ifdOffset + 2 + 12 * i
      if (entry + 12 > tiff.byteLength) {
        return
      }
      const tag = u16(entry)
      const type = u16(entry + 2)
      const valueCount = u32(entry + 4)
      if (tag === EXIF_IFD_POINTER) {
        readIfd(u32(entry + 8))
        continue
      }
      const key = TAGS[tag]
      if (!key) {
        continue
      }
      let value: string | number | undefined
      switch (type) {
        case 2: { // ASCII, inline if it fits in 4 bytes
          const start = valueCount > 4 ? u32(entry + 8) : entry + 8
          const bytes = new Uint8Array(tiff.buffer, tiff.byteOffset + start, Math.min(valueCount, tiff.byteLength - start))
          value = new TextDecoder().decode(bytes).replace(/\0.*$/s, '').trim()
          break
        }
        case 3: // SHORT
          value = u16(entry + 8)
          break
        case 4: // LONG
          value = u32(entry + 8)
          break
        case 5: { // RATIONAL
          const at = u32(entry + 8)
          const denominator = u32(at + 4)
          value = denominator !== 0 ? u32(at) / denominator : undefined
          break
        }
      }
      if (value !== undefined && value !== '' && value !== 0) {
        (info as any)[key] = value
      }
    }
  }

  readIfd(u32(4))
  return Object.keys(info).length > 0 ? info : null
}

// The diagonal of 35 mm film (36 x 24 mm), which 35 mm equivalent focal lengths refer to
const FILM_DIAGONAL = Math.hypot(36, 24)

/**
 * fSpy's relative focal length (focal length over half the image's larger
 * dimension) from a 35 mm equivalent focal length. Needs no sensor size:
 * the equivalent focal length gives the diagonal field of view
 */
export function relativeFocalLengthFrom35mm(focalLength35mm: number, imageWidth: number, imageHeight: number): number {
  const diagonal = Math.hypot(imageWidth, imageHeight)
  return 2 * focalLength35mm * diagonal / (FILM_DIAGONAL * Math.max(imageWidth, imageHeight))
}

/** The inverse of relativeFocalLengthFrom35mm */
export function focalLength35mmFromRelative(relativeFocalLength: number, imageWidth: number, imageHeight: number): number {
  const diagonal = Math.hypot(imageWidth, imageHeight)
  return relativeFocalLength * FILM_DIAGONAL * Math.max(imageWidth, imageHeight) / (2 * diagonal)
}

/** A name for the camera a photo was taken with, e.g. the lens model */
export function exifCameraName(exif: ExifInfo): string | null {
  if (exif.lensModel) {
    return exif.lensModel
  }
  const model = exif.model && exif.make && !exif.model.toLowerCase().startsWith(exif.make.toLowerCase())
    ? exif.make + ' ' + exif.model
    : exif.model
  if (model && exif.focalLength) {
    return `${model} ${+exif.focalLength.toFixed(1)}mm`
  }
  return model ?? null
}

/**
 * Identifies photos taken with the same camera and lens setting, so they can
 * share a camera in fSpy. null if the EXIF doesn't say enough
 */
export function exifCameraKey(exif: ExifInfo | null): string | null {
  if (!exif || !exif.model || !(exif.focalLength || exif.focalLengthIn35mmFilm)) {
    return null
  }
  return [exif.make, exif.model, exif.lensModel, exif.focalLength, exif.focalLengthIn35mmFilm].join('|')
}

/**
 * The fSpy camera preset matching the photo's camera model, if any, so its
 * sensor size is known. E.g. EXIF "Canon EOS 60D" matches the preset "Canon 60D"
 */
export function cameraPresetForExif(exif: ExifInfo | null): string | null {
  if (!exif?.model) {
    return null
  }
  const normalize = (s: string) => s.toLowerCase().replace(/\b(eos|corporation|camera|digital)\b/g, '').replace(/[^a-z0-9]/g, '')
  const model = normalize(exif.model)
  const withMake = exif.make ? normalize(exif.make + ' ' + exif.model) : model
  for (const [id, preset] of Object.entries(cameraPresets)) {
    const name = normalize(preset.displayName)
    if (name === model || name === withMake) {
      return id
    }
  }
  return null
}
