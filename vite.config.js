import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/** The policy the app's own server sends (youthumber/csp.py), for `vite preview`: a page the
 * policy breaks then breaks in the browser tests too. */
function appPolicy() {
  const file = readFileSync(new URL('./youthumber/csp.py', import.meta.url), 'utf8')
  const policy = file.match(/^CSP = """([^"]+)"""/m)?.[1]
  if (!policy) throw new Error('no CSP in youthumber/csp.py')
  return policy.trim().replace(/\s+/g, ' ')
}

// https://vite.dev/config/
export default defineConfig(({ isPreview }) => ({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/fabric/')) return 'fabric'
        },
      },
    },
  },
  preview: isPreview ? { headers: { 'Content-Security-Policy': appPolicy() } } : undefined,
  server: {
    port: 5173,
    open: false,
    proxy: {
      '/health': 'http://127.0.0.1:5055',
      '/remove': 'http://127.0.0.1:5055',
    },
  },
}))
