import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { amsChatPlugin } from './vite-chat-plugin.ts'

// https://vite.dev/config/
export default defineConfig({
  // Relative base works on GitHub Pages, jsDelivr, and other static hosts
  base: './',
  plugins: [react(), amsChatPlugin()],
  server: {
    host: true,
    allowedHosts: true,
    proxy: {
      // Browser never talks to Orthanc admin directly — gateway/proxy only.
      '/orthanc': {
        target: process.env.ORTHANC_URL || 'http://127.0.0.1:8042',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/orthanc/, ''),
      },
    },
  },
})
