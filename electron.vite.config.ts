import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Main process: src/main/index.ts -> out/main/index.js
  main: {},
  // Preload script: src/preload/index.ts -> out/preload/index.js
  preload: {},
  // Renderer (GUI): src/gui -> out/renderer
  renderer: {
    root: resolve(__dirname, 'src/gui'),
    // JSX transform + fast refresh
    plugins: [react()],
    build: {
      rollupOptions: {
        input: resolve(__dirname, 'src/gui/index.html')
      }
    }
  }
})
