import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { amsChatPlugin } from './vite-chat-plugin'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), amsChatPlugin()],
  server: {
    host: true,
    allowedHosts: true,
  },
})
