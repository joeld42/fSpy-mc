import { resolve } from 'path'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  // Main process: src/main/index.ts -> out/main/index.js
  main: {},
  // Preload script: src/preload/index.ts -> out/preload/index.js
  preload: {},
  // Renderer (GUI): src/gui -> out/renderer
  renderer: {
    root: resolve(__dirname, 'src/gui'),
    build: {
      rollupOptions: {
        input: resolve(__dirname, 'src/gui/index.html')
      }
    }
  }
})
