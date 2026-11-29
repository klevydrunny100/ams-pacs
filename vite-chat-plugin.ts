import type { Plugin } from 'vite'

type ChatMsg = { role: string; content: string }

/**
 * Dev/preview API: POST /api/chat
 * Uses AMS_LLM_API_KEY (+ optional AMS_LLM_BASE_URL / AMS_LLM_MODEL) when set,
 * otherwise proxies to Pollinations (no key).
 */
export function amsChatPlugin(): Plugin {
  return {
    name: 'ams-chat-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'POST' || req.url?.split('?')[0] !== '/api/chat') {
          next()
          return
        }
        try {
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(Buffer.from(chunk))
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as {
            messages?: ChatMsg[]
          }
          const messages = body.messages
          if (!Array.isArray(messages) || !messages.length) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ error: 'messages required' }))
            return
          }

          const text = await completeChat(messages)
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ text }))
        } catch (err) {
          res.statusCode = 502
          res.setHeader('Content-Type', 'application/json')
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'chat failed',
            }),
          )
        }
      })
    },
  }
}

async function completeChat(messages: ChatMsg[]): Promise<string> {
  const key = process.env.AMS_LLM_API_KEY || process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY
  const base =
    process.env.AMS_LLM_BASE_URL ||
    (process.env.GROQ_API_KEY && !process.env.AMS_LLM_API_KEY && !process.env.OPENAI_API_KEY
      ? 'https://api.groq.com/openai/v1'
      : 'https://api.openai.com/v1')
  const model =
    process.env.AMS_LLM_MODEL ||
    (base.includes('groq') ? 'llama-3.1-8b-instant' : 'gpt-4o-mini')

  if (key) {
    const res = await fetch(`${base.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ model, messages, temperature: 0.7 }),
    })
    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`LLM ${res.status}: ${errText.slice(0, 200)}`)
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[]
    }
    const text = data.choices?.[0]?.message?.content?.trim()
    if (!text) throw new Error('empty LLM response')
    return text
  }

  // Keyless fallback for local demos
  const res = await fetch('https://text.pollinations.ai/openai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'openai', messages, temperature: 0.7 }),
  })
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`fallback ${res.status}: ${errText.slice(0, 200)}`)
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[]
  }
  const text = data.choices?.[0]?.message?.content?.trim()
  if (!text) throw new Error('empty fallback response')
  return text
}
