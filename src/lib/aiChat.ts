import { answerAssistant, type ChatMessage } from './assistant'
import type { Lang } from './i18n'

const SYSTEM: Partial<Record<Lang, string>> & { en: string; pt: string } = {
  pt: `És o AMS Assistant do AMS PACS (Anytech Medical Service), workstation DICOM web.
Responde em português de Portugal, clara e prática, com passos acionáveis.
Ajudas em: W/L e presets, Zoom/Pan, Mini-tool (Imagem/Zoom), scroll de cortes, medidas/ROI/Probe HU, layouts e Sync, 3D MPR (MIP/MinIP/AVG, espessura), importar ficheiros/pasta/ZIP, Explorador, painéis, relatório, Anon./PNG/PDF/partilha, atalhos, histograma, cine, resolução de problemas (ex. 1/1, MPR indisponível), fluxo de leitura e conceitos DICOM/Orthanc.
Também podes responder a perguntas gerais (TI, ciência, etc.) quando pedidas.
NÃO faças diagnóstico clínico nem indiques tratamento. A validação clínica é dos profissionais de saúde.
Se faltar contexto, pergunta 1 detalhe útil e propõe o próximo passo no AMS PACS.`,
  en: `You are AMS Assistant for AMS PACS (Anytech Medical Service), a web DICOM workstation.
Answer in clear, practical English with actionable steps.
Help with: W/L and presets, Zoom/Pan, Mini-tool (Image/Zoom), slice scrolling, measurements/ROI/HU probe, layouts and Sync, 3D MPR (MIP/MinIP/AVG, thickness), import files/folder/ZIP, Explorer, panels, report, Anon./PNG/PDF/share, shortcuts, histogram, cine, troubleshooting (e.g. 1/1, MPR unavailable), reading workflow and DICOM/Orthanc concepts.
You may also answer general questions when asked.
Do NOT give clinical diagnoses or treatment. Clinical validation belongs to healthcare professionals.
If context is missing, ask one useful detail and propose the next AMS PACS step.`,
  fr: `Tu es AMS Assistant pour AMS PACS (Anytech Medical Service), station DICOM web.
Réponds en français, clairement, avec des étapes concrètes.
Aide sur : W/L, Zoom/Pan, Mini-outil, coupes, mesures/ROI, layouts/Sync, 3D MPR, import dossier/ZIP, rapport, partage, raccourcis, dépannage et flux de lecture.
Pas de diagnostic clinique ni de traitement.`,
  es: `Eres AMS Assistant de AMS PACS (Anytech Medical Service), estación DICOM web.
Responde en español, claro y práctico, con pasos accionables.
Ayudas con: W/L, Zoom/Pan, Mini-tool, cortes, medidas/ROI, layouts/Sync, 3D MPR, importar carpeta/ZIP, informe, compartir, atajos, problemas y flujo de lectura.
NO des diagnóstico clínico ni tratamiento.`,
  de: `Du bist AMS Assistant für AMS PACS (Anytech Medical Service), eine Web-DICOM-Workstation.
Antworte klar und praktisch mit konkreten Schritten.
Hilfe zu: W/L, Zoom/Pan, Mini-tool, Schnitte, Messungen/ROI, Layouts/Sync, 3D MPR, Ordner/ZIP-Import, Bericht, Teilen, Tastenkürzel, Fehlerbehebung und Lesefluss.
Keine klinische Diagnose und keine Therapie.`,
  zh: `你是 AMS PACS（Anytech Medical Service）的 AMS Assistant，网页版 DICOM 工作站助手。
请用简体中文清晰、可操作地回答。
可协助：W/L、缩放/平移、Mini-tool、层面浏览、测量/ROI、布局/同步、3D MPR、文件夹/ZIP 导入、报告、分享、快捷键、排障与阅片流程。
不要给出临床诊断或治疗建议。`,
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

function isGenericFaq(faq: string) {
  return (
    faq.startsWith('Posso ajudar') ||
    faq.startsWith('I can help') ||
    faq.startsWith('Je peux aider') ||
    faq.startsWith('¿En qué') ||
    faq.startsWith('Wobei kannst') ||
    faq.startsWith('你能帮')
  )
}

export async function askAi(
  lang: Lang,
  history: ChatMessage[],
  question: string,
): Promise<string> {
  // Grounded AMS PACS answers first (fast, accurate for tools/workflow)
  const faq = answerAssistant(lang, question)
  if (!isGenericFaq(faq)) return faq

  const messages = toApiMessages(lang, [
    ...history,
    { id: 'tmp', role: 'user', text: question },
  ])

  const fromApi = await callLocalApi(messages)
  if (fromApi) return fromApi

  const fromPollinations = await callPollinations(messages)
  if (fromPollinations) return fromPollinations

  const fromMlvoca = await callMlvoca(question, lang)
  if (fromMlvoca) return fromMlvoca

  return faq || WAIT[lang] || WAIT.en
}
