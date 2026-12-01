/// <reference types="vite/client" />

// Exposed by the preload script, see src/preload/index.ts
interface Window {
  fspy: import('../shared/fspy-api').FspyAPI
}
