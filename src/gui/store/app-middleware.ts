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

import { Middleware, Action } from 'redux'
import { StoreState } from '../types/store-state'
import { actionTypesTriggeringRecalculation, recalculateCalibrationResult, actionTypesSettingNeedsSaveFlag, setProjectHasUnsavedChanges } from '../actions'
import store from './store'

// Middleware that recalculates the calibration result and sets the unsaved
// changes flag after actions that call for it.
//
// Both happen synchronously, right after the action has been reduced, so
// that the store settles within the same input event and React renders once.
// (When they were deferred, every drag event caused several renders, and
// the solved lines and overlays lagged a step behind the dragged point.)
export const appMiddleware: Middleware<{}, StoreState> = _ => next => (action) => {
  const { type } = action as Action<string>
  const result = next(action)

  if (actionTypesTriggeringRecalculation.indexOf(type as any) >= 0) {
    store.dispatch<any>(recalculateCalibrationResult())
  }

  if (actionTypesSettingNeedsSaveFlag.indexOf(type as any) >= 0) {
    store.dispatch(setProjectHasUnsavedChanges())
  }

  return result
}
