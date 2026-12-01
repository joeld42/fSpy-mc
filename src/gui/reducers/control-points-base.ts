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

import { ControlPointsStateBase } from '../types/control-points-state'
import { defaultControlPointsStateBase } from '../defaults/control-points-state'
import { ActionTypes, AppAction } from '../actions'
import Constants from '../constants'
import { withAdjustedVanishingPoint } from './vanishing-point-util'

export function controlPointsStateBase(state: ControlPointsStateBase | undefined, action: AppAction): ControlPointsStateBase {
  if (state === undefined) {
    return {
      ...defaultControlPointsStateBase
    }
  }

  switch (action.type) {
    case ActionTypes.SET_ORIGIN:
      if (Constants.referenceDistanceAnchorEnabled) {
        return {
          ...state,
          origin: action.position
        }
      } else {
        return {
          ...state,
          origin: action.position,
          referenceDistanceAnchor: action.position
        }
      }

    case ActionTypes.SET_REFERENCE_DISTANCE_ANCHOR:
      return {
        ...state,
        referenceDistanceAnchor: action.position
      }
    case ActionTypes.ADJUST_REFERENCE_DISTANCE_HANDLE:
      let adjustedOffsets = [...state.referenceDistanceHandleOffsets]
      adjustedOffsets[action.handleIndex] = action.position
      return {
        ...state,
        referenceDistanceHandleOffsets: [adjustedOffsets[0], adjustedOffsets[1]]
      }
    case ActionTypes.ADJUST_FIRST_VANISHING_POINT:
      return {
        ...state,
        firstVanishingPoint: withAdjustedVanishingPoint(
          state.firstVanishingPoint, action.lineSegmentIndex, action.controlPointIndex, action.position
        )
      }
  }

  return state
}
