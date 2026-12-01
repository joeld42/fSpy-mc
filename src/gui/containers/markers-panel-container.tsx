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
import { AppAction, addMarker, selectMarker, placeMarker, unplaceMarker, renameMarker, removeMarker, setOriginPlaced } from '../actions'
import store from '../store/store'
import { ORIGIN_MARKER_ID } from '../solver/alignment'
import MarkersPanel, { MarkerListItem } from '../components/settings-panel/markers-panel'
import { rawActiveImage } from '../store/selectors'
import { structurallyEqual } from '../store/structurally-equal'

function mapStateToProps(state: StoreState) {
  const active = rawActiveImage(state)
  const markers = state.markers.map((marker): MarkerListItem => ({
    id: marker.id,
    name: marker.name,
    color: marker.color,
    isPlacedHere: !!active?.markerPositions[marker.id],
    imageNumbers: state.images.flatMap((image, index) => image.markerPositions[marker.id] ? [index + 1] : [])
  }))
  return {
    origin: {
      isPlacedHere: !!active?.originIsPlaced,
      imageNumbers: state.images.flatMap((image, index) => image.originIsPlaced ? [index + 1] : [])
    },
    markers,
    selectedMarkerId: state.uiState.selectedMarkerId,
    canAddMarkers: active !== null
  }
}

// Where the alignment predicts a point is in the active image, if inside it
function predictedPosition(markerId: string) {
  const state = store.getState()
  const position = state.activeImageId ? state.alignment.predictedPositions[state.activeImageId]?.[markerId] : undefined
  return position && position.x >= 0 && position.x <= 1 && position.y >= 0 && position.y <= 1 ? position : undefined
}

function mapDispatchToProps(dispatch: Dispatch<AppAction>) {
  return {
    onAddMarker: () => dispatch(addMarker()),
    onSelectMarker: (markerId: string) => dispatch(selectMarker(markerId)),
    // Place where the other images predict the point is, if they do
    onPlaceMarker: (markerId: string) => dispatch(placeMarker(markerId, predictedPosition(markerId))),
    onSetOriginPlaced: (placed: boolean) => dispatch(setOriginPlaced(placed, placed ? predictedPosition(ORIGIN_MARKER_ID) : undefined)),
    onUnplaceMarker: (markerId: string) => dispatch(unplaceMarker(markerId)),
    onRenameMarker: (markerId: string, name: string) => dispatch(renameMarker(markerId, name)),
    onRemoveMarker: (markerId: string) => dispatch(removeMarker(markerId))
  }
}

// Only re-render when the list changes, not while points are dragged
export default connect(mapStateToProps, mapDispatchToProps, null, { areStatePropsEqual: structurallyEqual })(MarkersPanel)
