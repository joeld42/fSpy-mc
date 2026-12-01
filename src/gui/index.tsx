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

// Must come before anything that imports React, see the file
import './dev-performance'
import { createRoot } from 'react-dom/client'
import App from './App'
import store from './store/store'
import { Provider } from 'react-redux'
import './index.css'
import ProjectFile from './io/project-file'

// Images are displayed through object URLs. Release them when images
// leave the project (removed, new project, another project opened)
let imageUrls = new Set<string>()
store.subscribe(() => {
  const urls = new Set<string>()
  for (const image of store.getState().images) {
    if (image.image.url) {
      urls.add(image.image.url)
    }
  }
  for (const url of imageUrls) {
    if (!urls.has(url)) {
      URL.revokeObjectURL(url)
    }
  }
  imageUrls = urls
})

// Dev builds only: inspect and drive the app from the DevTools console,
// e.g. fspyDebug.store.getState()
if (import.meta.env.DEV) {
  (window as any).fspyDebug = { store, ProjectFile }
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <Provider store={store}>
    <App />
  </Provider>
)
