import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const swUrl = `${import.meta.env.BASE_URL}sw.js?v=35`
    void navigator.serviceWorker
      .register(swUrl)
      .then((reg) => {
        void reg.update()
        // Drop stale caches from older builds that hid UI updates.
        if (typeof caches !== 'undefined') {
          void caches.keys().then((keys) =>
            Promise.all(
              keys
                .filter((k) => k.startsWith('ams-pacs-') && k !== 'ams-pacs-v35')
                .map((k) => caches.delete(k)),
            ),
          )
        }
      })
      .catch(() => undefined)
  })
}
