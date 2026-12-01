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

import { Palette } from '../../style/palette'

export interface ImageStripItem {
  id: string
  url: string | null
  fileName: string | null
  /** 'pending' until the solver has run */
  /** solved: green, warning: orange (e.g. not aligned with the other images), error: red */
  status: 'solved' | 'warning' | 'error' | 'pending'
  /** Tooltip detail, e.g. the solver error */
  statusMessage: string | null
}

interface ImageStripProps {
  items: ImageStripItem[]
  activeImageId: string | null
  onSelectImage(imageId: string): void
  onRemoveImage(imageId: string): void
  onAddImages(): void
}

/**
 * Thumbnails of the project's images, shown below the image panel.
 * Click a thumbnail to edit that image.
 */
export default function ImageStrip(props: ImageStripProps) {
  return (
    <div className='image-strip'>
      {props.items.map((item, index) => {
        const isActive = item.id === props.activeImageId
        const title = [
          `${index + 1}. ${item.fileName ?? 'Untitled image'}`,
          item.statusMessage
        ].filter(Boolean).join('\n')
        return (
          <div
            key={item.id}
            className={'image-strip-thumb' + (isActive ? ' active' : '')}
            title={title}
            onClick={() => props.onSelectImage(item.id)}
          >
            {item.url ? <img src={item.url} draggable={false} /> : null}
            <span className='image-strip-index'>{index + 1}</span>
            {item.status !== 'pending'
              ? (
                  <span
                    className='image-strip-status'
                    style={{ backgroundColor: item.status === 'solved' ? Palette.green : (item.status === 'warning' ? Palette.orange : Palette.red) }}
                  />
                )
              : null}
            <button
              className='image-strip-remove'
              title='Remove image'
              onClick={(event) => {
                event.stopPropagation()
                props.onRemoveImage(item.id)
              }}
            >
              ×
            </button>
          </div>
        )
      })}
      <div className='image-strip-add' title='Add images' onClick={props.onAddImages}>+</div>
    </div>
  )
}
