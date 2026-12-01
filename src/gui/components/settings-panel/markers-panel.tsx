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

export interface MarkerListItem {
  id: string
  name: string
  color: string
  /** Placed in the image being edited */
  isPlacedHere: boolean
  /** 1-based numbers of the images the marker is placed in */
  imageNumbers: number[]
}

export interface MarkersPanelProps {
  /** The origin, listed first: a fixed marker at (0, 0, 0) */
  origin: { isPlacedHere: boolean, imageNumbers: number[] }
  markers: MarkerListItem[]
  selectedMarkerId: string | null
  canAddMarkers: boolean
  onAddMarker(): void
  onSelectMarker(markerId: string): void
  onPlaceMarker(markerId: string): void
  onUnplaceMarker(markerId: string): void
  onRenameMarker(markerId: string, name: string): void
  onRemoveMarker(markerId: string): void
  onSetOriginPlaced(placed: boolean): void
}

/**
 * The project's markers. A marker marks the same physical point in each
 * image it's placed in.
 */
export default function MarkersPanel(props: MarkersPanelProps) {
  const [renaming, setRenaming] = useState<{ id: string, name: string } | null>(null)

  const finishRename = () => {
    const name = renaming?.name.trim()
    if (renaming && name) {
      props.onRenameMarker(renaming.id, name)
    }
    setRenaming(null)
  }

  return (
    <div>
      <div className='camera-selector-note' style={{ marginTop: 0, marginBottom: '6px' }}>
        Place a marker on the same physical point in each image where it's visible.
        To align an image with the others, it needs the origin plus one shared marker, or three shared markers.
      </div>
      <div className={'marker-row' + (props.origin.isPlacedHere ? '' : ' not-placed')}>
        <span className='marker-swatch' style={{ borderColor: 'white', backgroundColor: '#252B2E' }} />
        <span className='marker-name' title='The origin, (0, 0, 0): the same physical point in every image it is placed in'>
          Origin
        </span>
        <span className='marker-images'>{props.origin.imageNumbers.join(',')}</span>
        {props.origin.isPlacedHere
          ? <button className='marker-button' title='The origin is not visible in this image' onClick={() => props.onSetOriginPlaced(false)}>Unplace</button>
          : <button className='marker-button' title='Place the origin in this image' disabled={!props.canAddMarkers} onClick={() => props.onSetOriginPlaced(true)}>Place</button>}
        <span className='marker-delete' />
      </div>
      {props.markers.map(marker => {
        const isSelected = marker.id === props.selectedMarkerId
        const images = marker.imageNumbers.length > 0 ? marker.imageNumbers.join(', ') : 'none'
        return (
          <div
            key={marker.id}
            className={'marker-row' + (isSelected ? ' selected' : '') + (marker.isPlacedHere ? '' : ' not-placed')}
            onClick={() => props.onSelectMarker(marker.id)}
          >
            <span className='marker-swatch' style={{ borderColor: marker.color }} />
            {renaming?.id === marker.id
              ? (
                  <input
                    className='marker-name-input'
                    autoFocus
                    value={renaming.name}
                    onClick={event => event.stopPropagation()}
                    onChange={event => setRenaming({ id: marker.id, name: event.target.value })}
                    onBlur={finishRename}
                    onKeyDown={event => {
                      if (event.key === 'Enter') {
                        finishRename()
                      } else if (event.key === 'Escape') {
                        setRenaming(null)
                      }
                    }}
                  />
                )
              : (
                  <span
                    className='marker-name'
                    title={`${marker.name}: in images ${images}. Double-click to rename`}
                    onDoubleClick={() => setRenaming({ id: marker.id, name: marker.name })}
                  >
                    {marker.name}
                  </span>
                )}
            <span className='marker-images' title={`Placed in images ${images}`}>{marker.imageNumbers.join(',')}</span>
            {marker.isPlacedHere
              ? (
                  <button
                    className='marker-button'
                    title='Remove from this image'
                    onClick={event => { event.stopPropagation(); props.onUnplaceMarker(marker.id) }}
                  >
                    Unplace
                  </button>
                )
              : (
                  <button
                    className='marker-button'
                    title='Place in this image'
                    disabled={!props.canAddMarkers}
                    onClick={event => { event.stopPropagation(); props.onPlaceMarker(marker.id) }}
                  >
                    Place
                  </button>
                )}
            <button
              className='marker-button marker-delete'
              title='Delete marker from all images'
              onClick={event => {
                event.stopPropagation()
                const placed = marker.imageNumbers.length
                if (placed === 0 || window.confirm(`Delete "${marker.name}"? It is placed in ${placed} image${placed > 1 ? 's' : ''}.`)) {
                  props.onRemoveMarker(marker.id)
                }
              }}
            >
              ×
            </button>
          </div>
        )
      })}
      <button style={{ marginTop: '6px' }} disabled={!props.canAddMarkers} onClick={props.onAddMarker}>
        + Add marker
      </button>
    </div>
  )
}
