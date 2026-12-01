import { useEffect, useRef, useState } from 'react'
import { askAi } from '../lib/aiChat'
import { SUGGESTIONS, greeting, type ChatMessage } from '../lib/assistant'
import type { Lang } from '../lib/i18n'

interface Props {
  lang: Lang
  open: boolean
  onClose: () => void
  labels: {
    title: string
    subtitle: string
    placeholder: string
    send: string
    disclaimer: string
    suggestions: string
    thinking: string
  }
}

function formatChatText(text: string) {
  // Light markdown: **bold**, line breaks
  const parts = text.split(/(\*\*[^*]+\*\*|\n)/g)
  return parts.map((part, i) => {
    if (part === '\n') return <br key={i} />
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
    }
    return <span key={i}>{part}</span>
  })
}

export function AssistantPanel({ lang, open, onClose, labels }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [panelLeft, setPanelLeft] = useState<number | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const seeded = useRef<Lang | null>(null)
  const abortRef = useRef(0)

  useEffect(() => {
    if (!open) return
    if (seeded.current === lang && messages.length > 0) return
    seeded.current = lang
    setMessages([
      {
        id: crypto.randomUUID(),
        role: 'assistant',
        text: greeting(lang),
      },
    ])
  }, [open, lang])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, open, busy])

  // Stretch left until the panel covers toolbar "Imagem" (the control before Presets).
  useEffect(() => {
    if (!open) {
      setPanelLeft(null)
      return
    }
    const place = () => {
      const target =
        (document.querySelector('[data-tb="transform"]') as HTMLElement | null) ||
        (Array.from(document.querySelectorAll('.tb-icon-btn')).find((el) => {
          const label = (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase()
          return (
            label.startsWith('imagem') ||
            label.startsWith('image') ||
            label.startsWith('imagen') ||
            label.startsWith('bild') ||
            label.startsWith('图像')
          )
        }) as HTMLElement | undefined) ||
        null
      if (!target) {
        setPanelLeft(null)
        return
      }
      const rect = target.getBoundingClientRect()
      // Cover the whole Imagem control (not just start after it).
      const left = Math.max(8, Math.floor(rect.left - 6))
      setPanelLeft(left)
    }
    place()
    const t1 = window.setTimeout(place, 50)
    const t2 = window.setTimeout(place, 200)
    window.addEventListener('resize', place)
    window.addEventListener('orientationchange', place)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.removeEventListener('resize', place)
      window.removeEventListener('orientationchange', place)
    }
  }, [open])

  if (!open) return null

  const send = async (text: string) => {
    const q = text.trim()
    if (!q || busy) return
    const prior = messages
    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', text: q }
    setMessages([...prior, userMsg])
    setInput('')
    setBusy(true)
    const ticket = ++abortRef.current
    try {
      const answer = await askAi(lang, prior, q)
      if (ticket !== abortRef.current) return
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: 'assistant', text: answer },
      ])
    } catch {
      if (ticket !== abortRef.current) return
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text:
            lang === 'pt'
              ? 'Não consegui contactar a IA agora. Tente novamente dentro de momentos.'
              : lang === 'fr'
                ? 'Impossible de joindre l’IA pour le moment. Réessayez bientôt.'
                : lang === 'es'
                  ? 'No pude contactar a la IA ahora. Inténtelo de nuevo en unos momentos.'
                  : lang === 'de'
                    ? 'KI derzeit nicht erreichbar. Bitte in Kürze erneut versuchen.'
                    : lang === 'zh'
                      ? '暂时无法连接 AI。请稍后再试。'
                      : 'Could not reach the AI right now. Please try again in a moment.',
        },
      ])
    } finally {
      if (ticket === abortRef.current) setBusy(false)
    }
  }

  return (
    <aside
      className="ai-panel"
      style={
        panelLeft != null
          ? { left: panelLeft, right: 10, width: 'auto' }
          : undefined
      }
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ai-head">
        <div>
          <strong>{labels.title}</strong>
          <span>{labels.subtitle}</span>
        </div>
        <button type="button" className="ai-close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      <div className="ai-suggestions">
        <em>{labels.suggestions}</em>
        <div>
          {SUGGESTIONS[lang].map((s) => (
            <button key={s} type="button" disabled={busy} onClick={() => void send(s)}>
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="ai-messages" ref={listRef}>
        {messages.map((m) => (
          <div key={m.id} className={`ai-bubble ${m.role}`}>
            {formatChatText(m.text)}
          </div>
        ))}
        {busy && <div className="ai-bubble assistant thinking">{labels.thinking}</div>}
      </div>

      <form
        className="ai-input"
        onSubmit={(e) => {
          e.preventDefault()
          void send(input)
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={labels.placeholder}
          disabled={busy}
        />
        <button type="submit" disabled={busy || !input.trim()}>
          {labels.send}
        </button>
      </form>
      <p className="ai-disclaimer">{labels.disclaimer}</p>
    </aside>
  )
}
