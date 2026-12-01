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
import { AppAction, addMarker, selectMarker, placeMarker, unplaceMarker, renameMarker, removeMarker } from '../actions'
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
    markers,
    selectedMarkerId: state.uiState.selectedMarkerId,
    canAddMarkers: active !== null
  }
}

function mapDispatchToProps(dispatch: Dispatch<AppAction>) {
  return {
    onAddMarker: () => dispatch(addMarker()),
    onSelectMarker: (markerId: string) => dispatch(selectMarker(markerId)),
    onPlaceMarker: (markerId: string) => dispatch(placeMarker(markerId)),
    onUnplaceMarker: (markerId: string) => dispatch(unplaceMarker(markerId)),
    onRenameMarker: (markerId: string, name: string) => dispatch(renameMarker(markerId, name)),
    onRemoveMarker: (markerId: string) => dispatch(removeMarker(markerId))
  }
}

// Only re-render when the list changes, not while points are dragged
export default connect(mapStateToProps, mapDispatchToProps, null, { areStatePropsEqual: structurallyEqual })(MarkersPanel)
