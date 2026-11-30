import { answerAssistant, type ChatMessage } from './assistant'
import type { Lang } from './i18n'

const SYSTEM: Partial<Record<Lang, string>> & { en: string; pt: string } = {
  pt: `És o AMS Assistant do AMS PACS (Anytech Medical Service), um visualizador DICOM tipo Weasis.
Responde em português de Portugal, de forma clara e útil.
Podes responder a QUALQUER tipo de pergunta: uso do AMS PACS/Weasis, informática, ciência, cultura geral, matemática, idiomas, etc.
Sobre imagens médicas: explica conceitos e ferramentas (W/L, medidas, ROI, layouts, DICOM). NÃO faças diagnóstico clínico nem indiques tratamento. Diz sempre que a validação clínica é dos profissionais de saúde.
Se não souberes algo, admite e sugere o que pode ajudar.`,
  en: `You are AMS Assistant for AMS PACS (Anytech Medical Service), a Weasis-like DICOM viewer.
Answer in clear English.
You can answer ANY kind of question: AMS PACS/Weasis usage, IT, science, general knowledge, math, languages, etc.
On medical imaging: explain concepts and tools (W/L, measurements, ROI, layouts, DICOM). Do NOT give clinical diagnoses or treatment. Clinical validation belongs to healthcare professionals.
If you don't know, say so and suggest what might help.`,
  fr: `Tu es AMS Assistant pour AMS PACS (Anytech Medical Service), un visualiseur DICOM façon Weasis.
Réponds en français, clairement.
Tu peux répondre à TOUT type de question : usage AMS PACS/Weasis, informatique, sciences, culture générale, maths, langues, etc.
Sur l’imagerie : explique concepts et outils (W/L, mesures, ROI, layouts, DICOM). Ne pose PAS de diagnostic clinique ni de traitement. La validation clinique appartient aux professionnels de santé.
Si tu ne sais pas, dis-le et propose une piste.`,
  es: `Eres AMS Assistant de AMS PACS (Anytech Medical Service), un visor DICOM tipo Weasis.
Responde en español, con claridad.
Puedes responder CUALQUIER tipo de pregunta: uso de AMS PACS/Weasis, informática, ciencia, cultura general, matemáticas, idiomas, etc.
Sobre imagen médica: explica conceptos y herramientas (W/L, medidas, ROI, layouts, DICOM). NO des diagnóstico clínico ni tratamiento. La validación clínica corresponde a profesionales sanitarios.
Si no sabes algo, dilo y sugiere qué puede ayudar.`,
  de: `Du bist AMS Assistant für AMS PACS (Anytech Medical Service), ein Weasis-ähnlicher DICOM-Viewer.
Antworte klar auf Deutsch.
Du kannst JEDE Art von Frage beantworten: AMS PACS/Weasis, IT, Wissenschaft, Allgemeinwissen, Mathematik, Sprachen usw.
Zur medizinischen Bildgebung: erkläre Konzepte und Werkzeuge (W/L, Messungen, ROI, Layouts, DICOM). Stelle KEINE klinische Diagnose und gib keine Therapie. Die klinische Validierung liegt bei Fachkräften.
Wenn du etwas nicht weißt, sage es und schlage Hilfen vor.`,
  zh: `你是 AMS PACS（Anytech Medical Service）的 AMS Assistant，一款类似 Weasis 的 DICOM 查看器。
请用简体中文清晰回答。
你可以回答任何类型的问题：AMS PACS/Weasis 使用、信息技术、科学、常识、数学、语言等。
关于医学影像：解释概念与工具（W/L、测量、ROI、布局、DICOM）。不要给出临床诊断或治疗建议。临床验证应由医疗专业人员完成。
如果不知道，请如实说明并给出可行建议。`,
}

type ApiMsg = { role: 'system' | 'user' | 'assistant'; content: string }

function toApiMessages(lang: Lang, history: ChatMessage[]): ApiMsg[] {
  const msgs: ApiMsg[] = [{ role: 'system', content: SYSTEM[lang] || SYSTEM.en }]
  for (const m of history) {
    if (m.role !== 'user' && m.role !== 'assistant') continue
    msgs.push({ role: m.role, content: m.text })
  }
  return msgs.slice(0, 1).concat(msgs.slice(-13))
}

async function callLocalApi(messages: ApiMsg[]): Promise<string | null> {
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { text?: string }
    return data.text?.trim() || null
  } catch {
    return null
  }
}

async function callPollinations(messages: ApiMsg[]): Promise<string | null> {
  const models = ['openai', 'openai-fast', 'gemini', 'mistral']
  let lastErr: string | null = null
  for (const model of models) {
    try {
      const res = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.7,
        }),
      })
      if (res.status === 402) {
        lastErr = 'rate'
        await new Promise((r) => setTimeout(r, 1200))
        continue
      }
      if (!res.ok) {
        lastErr = `http ${res.status}`
        continue
      }
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[]
      }
      const text = data.choices?.[0]?.message?.content?.trim()
      if (text) return text
    } catch (e) {
      lastErr = e instanceof Error ? e.message : 'network'
    }
  }
  if (lastErr === 'rate') return null
  return null
}

async function callMlvoca(prompt: string, lang: Lang): Promise<string | null> {
  try {
    const res = await fetch('https://mlvoca.com/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'tinyllama',
        prompt: `${SYSTEM[lang] || SYSTEM.en}\n\nUser: ${prompt}\nAssistant:`,
        stream: false,
        options: { num_predict: 220, temperature: 0.7 },
      }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { response?: string }
    return data.response?.trim() || null
  } catch {
    return null
  }
}

const WAIT: Partial<Record<Lang, string>> & { en: string } = {
  pt: 'A IA está temporariamente ocupada. Tente de novo dentro de alguns segundos — ou pergunte sobre ferramentas do AMS PACS entretanto.',
  en: 'The AI is temporarily busy. Try again in a few seconds — or ask about AMS PACS tools in the meantime.',
  fr: 'L’IA est temporairement occupée. Réessayez dans quelques secondes — ou demandez les outils AMS PACS entre-temps.',
  es: 'La IA está temporalmente ocupada. Inténtelo de nuevo en unos segundos — o pregunte por las herramientas AMS PACS.',
  de: 'Die KI ist vorübergehend ausgelastet. Bitte in wenigen Sekunden erneut versuchen — oder nach AMS-PACS-Werkzeugen fragen.',
  zh: 'AI 暂时繁忙。请稍后再试 — 或先询问 AMS PACS 工具相关问题。',
}

export async function askAi(
  lang: Lang,
  history: ChatMessage[],
  question: string,
): Promise<string> {
  const messages = toApiMessages(lang, [
    ...history,
    { id: 'tmp', role: 'user', text: question },
  ])

  const fromApi = await callLocalApi(messages)
  if (fromApi) return fromApi

  const fromPollinations = await callPollinations(messages)
  if (fromPollinations) return fromPollinations

  // Offline / rate-limited: still answer known AMS tools instantly
  const faq = answerAssistant(lang, question)
  const looksGeneric =
    faq.startsWith('Posso ajudar') ||
    faq.startsWith('I can help') ||
    faq.startsWith('Je peux aider')
  if (!looksGeneric) return faq

  const fromMlvoca = await callMlvoca(question, lang)
  if (fromMlvoca) return fromMlvoca

  return WAIT[lang] || WAIT.en
}
