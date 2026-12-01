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

// Dev builds only. Must be imported before React (first import in index.tsx).
//
// React 19's development build calls console.createTask for every element
// it creates, so Chrome DevTools can show "owner stacks" for async work.
// That is slow enough to make dragging control points visibly stutter in
// `yarn dev` (the canvas re-renders on every mouse move). React reads
// console.createTask once when it loads, so removing it here makes React
// skip it. Production builds don't do this at all.
if (import.meta.env.DEV) {
  (console as any).createTask = undefined
}
