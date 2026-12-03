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
      // Viewer talks to Orthanc via proxy — admin UI/credentials stay server-side.
      '/orthanc': {
        target: process.env.ORTHANC_URL || 'http://127.0.0.1:8042',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/orthanc/, ''),
      },
      // Same-origin style path used when AMS is later served under Orthanc.
      '/dicom-web': {
        target: process.env.ORTHANC_URL || 'http://127.0.0.1:8042',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: true,
    proxy: {
      '/orthanc': {
        target: process.env.ORTHANC_URL || 'http://127.0.0.1:8042',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/orthanc/, ''),
      },
      '/dicom-web': {
        target: process.env.ORTHANC_URL || 'http://127.0.0.1:8042',
        changeOrigin: true,
      },
    },
  },
})
