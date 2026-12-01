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

/**
 * Compares plain data (objects, arrays, primitives) by value, up to a
 * depth. Objects of other classes are compared by identity.
 *
 * For connect()'s areStatePropsEqual option, when mapStateToProps builds
 * new arrays or objects from the state: the component then only re-renders
 * when what it shows changes, not on every store update (e.g. while a
 * control point is dragged).
 */
export function structurallyEqual(a: unknown, b: unknown, depth: number = 4): boolean {
  if (a === b) {
    return true
  }
  if (depth === 0 || typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => structurallyEqual(item, b[i], depth - 1))
  }
  if (Object.getPrototypeOf(a) !== Object.prototype || Object.getPrototypeOf(b) !== Object.prototype) {
    return false
  }
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  return keysA.length === keysB.length &&
    keysA.every(key => structurallyEqual((a as any)[key], (b as any)[key], depth - 1))
}
