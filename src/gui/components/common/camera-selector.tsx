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

import { useState } from 'react'
import Dropdown from './dropdown'
import PanelSpacer from './panel-spacer'
import NumericInputField from './numeric-input-field'
import { CameraConfig, FocalLengthMode } from '../../types/camera-config'

export interface SharedFocalLengthInfo {
  /** mm */
  focalLength: number
  /** Where the value comes from */
  source: 'preset' | 'images' | 'manual'
  /** 1-based numbers of the images it was estimated from */
  sourceImageNumbers: number[]
  /** 1-based numbers of the source images whose lines disagree with the others */
  disagreeingImageNumbers: number[]
  /** The focal length's 35 mm equivalent, if known */
  focalLength35mm: number | null
  /** Set when the photos' EXIF focal length differs from the one their lines agree on */
  exifNote: string | null
}

export interface CameraSelectorProps {
  cameras: CameraConfig[]
  activeCamera: CameraConfig
  /** 1-based numbers of the images using the active camera */
  imageNumbers: number[]
  /** Set when the active camera is in shared focal length mode */
  sharedFocalLength: SharedFocalLengthInfo | null
  /** Set when the active camera uses its photos' EXIF focal lengths: what they are, and notes */
  exifFocalLength: { summary: string, notes: string[] } | null
  onSelectCamera(cameraId: string): void
  onAddCamera(): void
  onRemoveCamera(cameraId: string): void
  onRenameCamera(cameraId: string, name: string): void
  onFocalLengthModeChange(cameraId: string, mode: FocalLengthMode): void
  onSharedFocalLengthChange(focalLength: number): void
}

function imageList(numbers: number[]): string {
  return (numbers.length === 1 ? 'image ' : 'images ') + numbers.join(', ')
}

/**
 * Picks the camera of the image being edited, and manages the project's
 * cameras. A camera's settings (sensor, principal point, focal length mode)
 * are shared by all images using it.
 */
export default function CameraSelector(props: CameraSelectorProps) {
  const [editedName, setEditedName] = useState<string | null>(null)
  const camera = props.activeCamera
  const canRemove = props.cameras.length > 1

  const finishRename = () => {
    const name = editedName?.trim()
    if (name) {
      props.onRenameCamera(camera.id, name)
    }
    setEditedName(null)
  }

  return (
    <div>
      <div className='camera-selector-row'>
        <div style={{ flexGrow: 1, minWidth: 0 }}>
          {editedName === null
            ? (
                <Dropdown
                  options={props.cameras.map(c => ({ id: c.id, value: c.id, title: c.name }))}
                  selectedOptionId={camera.id}
                  onOptionSelected={props.onSelectCamera}
                />
              )
            : (
                <input
                  className='camera-name-input'
                  autoFocus
                  value={editedName}
                  onChange={event => setEditedName(event.target.value)}
                  onBlur={finishRename}
                  onKeyDown={event => {
                    if (event.key === 'Enter') {
                      finishRename()
                    } else if (event.key === 'Escape') {
                      setEditedName(null)
                    }
                  }}
                />
              )}
        </div>
        <button className='camera-selector-button' title='New camera for this image' onClick={props.onAddCamera}>+</button>
        <button className='camera-selector-button' title='Rename camera' onClick={() => setEditedName(camera.name)}>✎</button>
        <button
          className='camera-selector-button'
          title={canRemove ? 'Remove camera' : 'The only camera can\'t be removed'}
          disabled={!canRemove}
          onClick={() => {
            const message = `Remove camera "${camera.name}"?` +
              (props.imageNumbers.length > 0 ? ` Its ${imageList(props.imageNumbers)} will use "${props.cameras.find(c => c.id !== camera.id)!.name}" instead.` : '')
            if (window.confirm(message)) {
              props.onRemoveCamera(camera.id)
            }
          }}
        >
          −
        </button>
      </div>
      <div className='camera-selector-note'>
        Used by {imageList(props.imageNumbers)}. Sensor, principal point and focal length mode are shared by these images.
      </div>
      <PanelSpacer />
      <div className='camera-selector-row'>
        <span style={{ width: '80px' }}>Focal length</span>
        <div style={{ flexGrow: 1 }}>
          <Dropdown
            options={[
              { id: FocalLengthMode.FromExif, value: FocalLengthMode.FromExif, title: 'From EXIF' },
              { id: FocalLengthMode.PerImage, value: FocalLengthMode.PerImage, title: 'Per image' },
              { id: FocalLengthMode.Shared, value: FocalLengthMode.Shared, title: 'Shared' }
            ]}
            selectedOptionId={camera.focalLengthMode}
            onOptionSelected={(mode: FocalLengthMode) => props.onFocalLengthModeChange(camera.id, mode)}
          />
        </div>
      </div>
      {props.sharedFocalLength ? renderSharedFocalLength(props.sharedFocalLength, props.onSharedFocalLengthChange) : null}
      {props.exifFocalLength
        ? (
            <div className='camera-selector-note'>
              {[props.exifFocalLength.summary, ...props.exifFocalLength.notes].map((line, i) => <div key={i}>{line}</div>)}
            </div>
          )
        : null}
    </div>
  )
}

function renderSharedFocalLength(info: SharedFocalLengthInfo, onChange: (focalLength: number) => void) {
  if (info.source === 'manual') {
    return (
      <div className='camera-selector-note'>
        <div className='camera-selector-row' style={{ marginTop: '5px' }}>
          <span style={{ width: '80px' }}>Shared</span>
          <NumericInputField precision={2} value={info.focalLength} onSubmit={onChange} /> mm
        </div>
        Entered manually, since none of the camera's 2-vanishing-point images can be solved to estimate it.
      </div>
    )
  }
  return (
    <div className='camera-selector-note'>
      Shared: {info.focalLength.toFixed(2)} mm{info.focalLength35mm !== null ? ` (${info.focalLength35mm.toFixed(1)} mm, 35 mm eq.)` : ''}, {info.source === 'preset'
        ? 'from the camera preset'
        : `the median of what ${imageList(info.sourceImageNumbers)} give`}
      {info.disagreeingImageNumbers.length > 0
        ? (
            <div>
              {info.disagreeingImageNumbers.length === 1 ? 'Image ' : 'Images '}
              {info.disagreeingImageNumbers.join(', ')} {info.disagreeingImageNumbers.length === 1 ? 'disagrees' : 'disagree'} with
              the others: check {info.disagreeingImageNumbers.length === 1 ? 'its' : 'their'} lines.
            </div>
          )
        : null}
      {info.exifNote ? <div>{info.exifNote}</div> : null}
    </div>
  )
}
