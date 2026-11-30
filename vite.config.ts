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
  },
})
