import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Force-clear stale PWA caches that were hiding header updates.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void (async () => {
      try {
        const regs = await navigator.serviceWorker.getRegistrations()
        await Promise.all(regs.map((r) => r.unregister()))
      } catch {
        /* ignore */
      }
      try {
        if (typeof caches !== 'undefined') {
          const keys = await caches.keys()
          await Promise.all(keys.map((k) => caches.delete(k)))
        }
      } catch {
        /* ignore */
      }
      // Fresh SW after purge — network-first for live assets.
      try {
        await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js?v=38`)
      } catch {
        /* ignore */
      }
    })()
  })
}
