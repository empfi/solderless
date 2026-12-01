import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  server: {
    // The gallery API runs in the Worker (wrangler dev); the app talks to it
    // through the same origin here, exactly as it will when deployed.
    proxy: {
      '/api': 'http://127.0.0.1:8787',
    },
  },
})
