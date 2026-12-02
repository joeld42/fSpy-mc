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

import { connect } from 'react-redux'
import { Dispatch } from 'redux'
import { StoreState } from '../types/store-state'
import { AppAction, setActiveImage, removeImage } from '../actions'
import ImageStrip, { ImageStripItem } from '../components/image-strip/image-strip'
import { ImageDocument } from '../types/image-document'
import { RequestAddImagesMessage } from '../ipc-messages'
import { cameraForImage } from '../store/selectors'
import { structurallyEqual } from '../store/structurally-equal'
import { alignmentDescription } from '../store/alignment-summary'

function stripItem(state: StoreState, image: ImageDocument): ImageStripItem {
  const { errors, warnings, cameraParameters } = image.solverResult
  const messages = [...errors, ...warnings]
  const alignment = alignmentDescription(state, image.id)
  if (alignment) {
    messages.unshift(alignment)
  }
  const markerNames = state.markers.filter(marker => image.markerPositions[marker.id]).map(marker => marker.name)
  if (markerNames.length > 0) {
    messages.unshift('Markers: ' + markerNames.join(', '))
  }
  if (state.cameras.length > 1) {
    messages.unshift('Camera: ' + cameraForImage(state, image).name)
  }
  return {
    id: image.id,
    url: image.image.url,
    fileName: image.fileName,
    // The badge is about whether the camera can be placed: orange only when
    // the image isn't aligned with the others. Other warnings (e.g. about
    // the vanishing point lines) are in the tooltip and the result panel
    status: errors.length > 0
      ? 'error'
      : !cameraParameters
          ? 'pending'
          : (state.alignment.images[image.id]?.status === 'unaligned' ? 'warning' : 'solved'),
    statusMessage: messages.length > 0 ? messages.join('\n') : null
  }
}

function mapStateToProps(state: StoreState) {
  return {
    items: state.images.map(image => stripItem(state, image)),
    activeImageId: state.activeImageId
  }
}

function mapDispatchToProps(dispatch: Dispatch<AppAction>) {
  return {
    onSelectImage: (imageId: string) => {
      dispatch(setActiveImage(imageId))
    },
    onRemoveImage: (imageId: string) => {
      // There is no undo, so confirm since the image's control points are lost
      if (window.confirm('Remove this image from the project? Its control points will be lost.')) {
        dispatch(removeImage(imageId))
      }
    },
    onAddImages: () => {
      window.fspy.send(RequestAddImagesMessage.type, new RequestAddImagesMessage())
    }
  }
}

// Only re-render when what the strip shows changes, not on every solve
export default connect(mapStateToProps, mapDispatchToProps, null, { areStatePropsEqual: structurallyEqual })(ImageStrip)
