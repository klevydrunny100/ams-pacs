import type { Lang } from './i18n'

export type ChatRole = 'user' | 'assistant' | 'system'

export interface ChatMessage {
  id: string
  role: ChatRole
  text: string
}

type Faq = { keys: string[]; answer: Record<Lang, string> }

const FAQ: Faq[] = [
  {
    keys: [
      'wl',
      'w l',
      'ww',
      'window',
      'level',
      'janela',
      'contraste',
      'fenetre',
      'window level',
      'window/level',
    ],
    answer: {
      pt: 'W/L (Window/Level) ajusta o contraste. Selecione W/L na barra e arraste na imagem: horizontal = largura (WW), vertical = nível (WL). Use presets Pulmão, Osso, Cérebro, etc.',
      en: 'W/L (Window/Level) adjusts contrast. Select W/L and drag on the image: horizontal = width (WW), vertical = level (WL). Use presets like Lung, Bone, Brain.',
      fr: 'W/L (Window/Level) règle le contraste. Sélectionnez W/L et faites glisser : horizontal = largeur (WW), vertical = niveau (WL). Utilisez les presets Poumon, Os, Cerveau.',
    },
  },
  {
    keys: ['zoom', 'ampliar', 'agrandir'],
    answer: {
      pt: 'Ferramenta Zoom: arraste verticalmente. Ou Ctrl + roda do rato sobre o viewport.',
      en: 'Zoom tool: drag vertically. Or Ctrl + mouse wheel over the viewport.',
      fr: 'Outil Zoom : glissez verticalement. Ou Ctrl + molette sur la vue.',
    },
  },
  {
    keys: ['pan', 'mover', 'desloc', 'déplac'],
    answer: {
      pt: 'Pan move a imagem. Ative Pan ou use o botão do meio do rato (como no Weasis).',
      en: 'Pan moves the image. Enable Pan or use the middle mouse button (Weasis-style).',
      fr: 'Pan déplace l’image. Activez Pan ou utilisez le bouton du milieu.',
    },
  },
  {
    keys: ['medir', 'medida', 'distân', 'length', 'measure', 'mesur'],
    answer: {
      pt: 'Medir: clique em dois pontos na imagem. O valor aparece em mm (com base no pixel spacing DICOM).',
      en: 'Measure: click two points on the image. The value is shown in mm (from DICOM pixel spacing).',
      fr: 'Mesurer : cliquez deux points. La valeur s’affiche en mm (pixel spacing DICOM).',
    },
  },
  {
    keys: ['elipse', 'ellipse', 'retang', 'rectang', 'roi', 'area', 'área'],
    answer: {
      pt: 'Elipse/Retângulo: arraste na imagem para criar um ROI. Mostra área (mm²) e média HU — como no Weasis.',
      en: 'Ellipse/Rectangle: drag on the image to create an ROI. Shows area (mm²) and mean HU — Weasis-style.',
      fr: 'Ellipse/Rectangle : glissez pour créer un ROI. Affiche aire (mm²) et HU moyen — comme Weasis.',
    },
  },
  {
    keys: ['lupa', 'magnif', 'loupe'],
    answer: {
      pt: 'Lupa: mova o rato sobre a imagem para ampliação local 3× (estilo Weasis).',
      en: 'Magnifier: move the mouse over the image for a local 3× loupe (Weasis-style).',
      fr: 'Loupe : déplacez la souris pour un zoom local ×3 (style Weasis).',
    },
  },
  {
    keys: ['cruz', 'crosshair', 'reticule', 'réticule'],
    answer: {
      pt: 'Cruz (crosshair): clique na imagem para marcar o ponto de referência com linhas tracejadas.',
      en: 'Crosshair: click the image to place a reference point with dashed guide lines.',
      fr: 'Réticule : cliquez pour placer un point de référence avec des lignes pointillées.',
    },
  },
  {
    keys: ['ângulo', 'angulo', 'angle'],
    answer: {
      pt: 'Ângulo: clique em 3 pontos (extremidade–vértice–extremidade). O grau é calculado automaticamente.',
      en: 'Angle: click 3 points (end–vertex–end). Degrees are calculated automatically.',
      fr: 'Angle : cliquez 3 points (extrémité–sommet–extrémité). Les degrés sont calculés automatiquement.',
    },
  },
  {
    keys: ['import', 'dicom', 'abrir', 'carregar', 'open', 'fichier', 'fichier'],
    answer: {
      pt: 'Importe DICOM em Ficheiro → Importar, pelo botão Importar, ou arraste ficheiros .dcm para a janela. Depois faça duplo clique numa série no Explorador.',
      en: 'Import DICOM via File → Import, the Import button, or drag .dcm files into the window. Then double-click a series in the Explorer.',
      fr: 'Importez via Fichier → Importer, le bouton Importer, ou glissez des .dcm. Puis double-cliquez une série dans l’explorateur.',
    },
  },
  {
    keys: ['layout', 'viewport', '2x2', '1x2', 'compar'],
    answer: {
      pt: 'Layouts 1×1, 1×2 e 2×2 estão na barra. Sync alinha W/L e o corte entre viewports.',
      en: 'Layouts 1×1, 1×2 and 2×2 are on the toolbar. Sync aligns W/L and slice across viewports.',
      fr: 'Dispositions 1×1, 1×2 et 2×2 dans la barre. Sync aligne W/L et la coupe entre les vues.',
    },
  },
  {
    keys: ['sync', 'sincron', 'alinha'],
    answer: {
      pt: 'Sync sincroniza Window/Level e o índice do corte entre os viewports do layout ativo — útil para comparar séries.',
      en: 'Sync keeps Window/Level and slice index aligned across viewports in the active layout — useful for series comparison.',
      fr: 'Sync aligne Window/Level et l’index de coupe entre les vues du layout actif — utile pour comparer des séries.',
    },
  },
  {
    keys: ['idioma', 'language', 'langue', 'traduz', 'english', 'français', 'portugu'],
    answer: {
      pt: 'Troque o idioma com PT / EN / FR no topo, ou no menu Idioma. A preferência é guardada no browser.',
      en: 'Switch language with PT / EN / FR at the top, or via the Language menu. Preference is saved in the browser.',
      fr: 'Changez la langue avec PT / EN / FR en haut, ou via le menu Langue. La préférence est enregistrée.',
    },
  },
  {
    keys: ['orthanc', 'pacs', 'servidor', 'server'],
    answer: {
      pt: 'A integração Orthanc/PACS está no roadmap do AMS Universal (fork Weasis). Nesta versão web use importação local ou estudos demo.',
      en: 'Orthanc/PACS integration is on the AMS Universal roadmap (Weasis fork). This web build uses local import or demo studies.',
      fr: 'L’intégration Orthanc/PACS est au roadmap AMS Universal (fork Weasis). Cette version web utilise l’import local ou les démos.',
    },
  },
  {
    keys: ['assistant', 'ams assistant', 'diagnostico', 'diagnosis', 'diagnostic'],
    answer: {
      pt: 'Sou o AMS Assistant: guio nas ferramentas e na navegação. Não faço diagnóstico clínico — qualquer interpretação médica deve ser validada por profissionais de saúde.',
      en: 'I am AMS Assistant: I guide tools and navigation. I do not provide clinical diagnosis — any medical interpretation must be validated by healthcare professionals.',
      fr: 'Je suis AMS Assistant : j’aide sur les outils et la navigation. Je ne pose pas de diagnostic — toute interprétation médicale doit être validée par des professionnels.',
    },
  },
  {
    keys: ['cine', 'play', 'reprodu'],
    answer: {
      pt: 'Cine reproduz automaticamente os cortes da série ativa. Ative a ferramenta Cine na barra.',
      en: 'Cine auto-plays slices of the active series. Enable the Cine tool on the toolbar.',
      fr: 'Ciné lit automatiquement les coupes de la série active. Activez l’outil Ciné.',
    },
  },
  {
    keys: ['export', 'png', 'partilh', 'share', 'whatsapp', 'gmail', 'telegram', 'email'],
    answer: {
      pt: 'Use Partilhar na barra (ou Ficheiro): WhatsApp, Telegram, Email, copiar texto, ou «Partilhar…» para o menu nativo do sistema. A imagem PNG é descarregada; ative Anonimizar dados antes de enviar.',
      en: 'Use Share on the toolbar (or File): WhatsApp, Telegram, Email, copy text, or “Share…” for the system sheet. The PNG is downloaded; enable Anonymize data before sending.',
      fr: 'Utilisez Partager dans la barre (ou Fichier) : WhatsApp, Telegram, E-mail, copier, ou « Partager… » pour le menu système. Le PNG est téléchargé ; activez Anonymiser avant l’envoi.',
    },
  },
]

const GREETING: Record<Lang, string> = {
  pt: 'Olá — sou o AMS Assistant com IA. Pode perguntar o que quiser: ferramentas do AMS PACS, DICOM, ou qualquer outro tema. Em medicina não faço diagnóstico — isso fica com profissionais de saúde.',
  en: 'Hi — I am AMS Assistant with AI. Ask me anything: AMS PACS tools, DICOM, or any other topic. I do not give clinical diagnoses — that stays with healthcare professionals.',
  fr: 'Bonjour — je suis AMS Assistant avec IA. Posez n’importe quelle question : outils AMS PACS, DICOM, ou tout autre sujet. Je ne pose pas de diagnostic clinique.',
}

const FALLBACK: Record<Lang, string> = {
  pt: 'Posso ajudar com: W/L, Zoom, Pan, Medir, Ângulo, Importar DICOM, Layouts, Sync, Cine e Idiomas. Experimente: «como uso W/L?»',
  en: 'I can help with: W/L, Zoom, Pan, Measure, Angle, Import DICOM, Layouts, Sync, Cine and Languages. Try: “how do I use W/L?”',
  fr: 'Je peux aider pour : W/L, Zoom, Pan, Mesurer, Angle, Importer DICOM, Dispositions, Sync, Ciné et Langues. Essayez : « comment utiliser W/L ? »',
}

export function greeting(lang: Lang) {
  return GREETING[lang]
}

function normalizeQuery(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9à-ÿ\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function answerAssistant(lang: Lang, question: string): string {
  const q = normalizeQuery(question)
  let best: Faq | null = null
  let score = 0
  for (const faq of FAQ) {
    let s = 0
    for (const key of faq.keys) {
      const k = normalizeQuery(key)
      if (!k) continue
      if (q.includes(k)) s += 1
    }
    if (s > score) {
      score = s
      best = faq
    }
  }
  if (best && score > 0) return best.answer[lang]
  return FALLBACK[lang]
}

export const SUGGESTIONS: Record<Lang, string[]> = {
  pt: [
    'Como uso W/L?',
    'Explica o que é DICOM',
    'Qual a capital de Portugal?',
    'Ajuda-me a comparar layouts 1×2 e 2×2',
  ],
  en: [
    'How do I use W/L?',
    'Explain what DICOM is',
    'What is the capital of Portugal?',
    'Help me compare 1×2 and 2×2 layouts',
  ],
  fr: [
    'Comment utiliser W/L ?',
    'Explique ce qu’est le DICOM',
    'Quelle est la capitale du Portugal ?',
    'Compare les layouts 1×2 et 2×2',
  ],
}
