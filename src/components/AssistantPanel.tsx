import { useEffect, useRef, useState } from 'react'
import {
  SUGGESTIONS,
  answerAssistant,
  greeting,
  type ChatMessage,
} from '../lib/assistant'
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
  }
}

export function AssistantPanel({ lang, open, onClose, labels }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const seeded = useRef<Lang | null>(null)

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
  }, [messages, open])

  if (!open) return null

  const send = (text: string) => {
    const q = text.trim()
    if (!q) return
    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', text: q }
    const reply: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      text: answerAssistant(lang, q),
    }
    setMessages((prev) => [...prev, userMsg, reply])
    setInput('')
  }

  return (
    <aside className="ai-panel" onClick={(e) => e.stopPropagation()}>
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
            <button key={s} type="button" onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="ai-messages" ref={listRef}>
        {messages.map((m) => (
          <div key={m.id} className={`ai-bubble ${m.role}`}>
            {m.text}
          </div>
        ))}
      </div>

      <form
        className="ai-input"
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={labels.placeholder}
        />
        <button type="submit">{labels.send}</button>
      </form>
      <p className="ai-disclaimer">{labels.disclaimer}</p>
    </aside>
  )
}
