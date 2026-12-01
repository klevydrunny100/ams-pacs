import type { Lang } from './i18n'

type Localized = Partial<Record<Lang, string>> & { en: string }

function loc(map: Localized, lang: Lang): string {
  return map[lang] || map.en || map.pt || ''
}

export type ChatRole = 'user' | 'assistant' | 'system'

export interface ChatMessage {
  id: string
  role: ChatRole
  text: string
}

type Faq = { keys: string[]; answer: Localized }

const FAQ: Faq[] = [
  {
    keys: [
      'o que podes',
      'o que pode',
      'ajudar em',
      'capacidade',
      'what can you',
      'help with',
      'que faz',
      'para que serves',
      'menu ajuda',
    ],
    answer: {
      pt: `Posso ajudar em praticamente tudo no AMS PACS:

**Navegação:** abrir séries, Mini-tool Imagem ‹›, roda do rato, layouts, Sync, painéis.
**Imagem:** W/L, presets, Zoom, Pan, Invert, Reset, histograma, Probe HU.
**Medidas:** distância, ângulo, elipse/retângulo (ROI), limpar medidas.
**3D MPR:** Demo 3D, planos axial/sagital/coronal, MIP/MinIP/AVG, espessura.
**Importação:** ficheiros, pasta da série, ZIP; porque fica 1/1 e como corrigir.
**Partilha:** PNG/PDF, Anon., WhatsApp/Gmail, relatório.
**Fluxo clínico (sem diagnóstico):** como organizar leitura, comparar séries, anotar e exportar.

Não faço diagnóstico nem indico tratamento — isso é dos profissionais de saúde.`,
      en: `I can help with almost everything in AMS PACS:

**Navigation:** open series, Mini-tool Image ‹›, mouse wheel, layouts, Sync, panels.
**Image:** W/L, presets, Zoom, Pan, Invert, Reset, histogram, HU probe.
**Measurements:** length, angle, ellipse/rectangle ROI, clear measurements.
**3D MPR:** Demo 3D, axial/sagittal/coronal, MIP/MinIP/AVG, slab thickness.
**Import:** files, series folder, ZIP; why you see 1/1 and how to fix it.
**Share:** PNG/PDF, Anon., WhatsApp/Gmail, report.
**Clinical workflow (no diagnosis):** reading order, compare series, annotate, export.

I do not diagnose or prescribe — that belongs to healthcare professionals.`,
    },
  },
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
      'preset',
      'pulmao',
      'pulmão',
      'osso',
      'cerebro',
      'cérebro',
    ],
    answer: {
      pt: '**W/L** ajusta o contraste. Ative W/L e arraste na imagem: horizontal = largura (WW), vertical = nível (WL). Em **Presets** escolha Pulmão, Osso, Cérebro, Abdómen, etc. Reset repõe a janela original do DICOM.',
      en: '**W/L** adjusts contrast. Enable W/L and drag: horizontal = width (WW), vertical = level (WL). Under **Presets** pick Lung, Bone, Brain, Abdomen, etc. Reset restores the original DICOM window.',
    },
  },
  {
    keys: ['zoom', 'ampliar', 'agrandir', 'mini-tool zoom', 'minitool zoom'],
    answer: {
      pt: '**Zoom:** ferramenta Zoom + arrastar vertical no viewport, **ou** Mini-tool − / + e o slider, **ou** Ctrl + roda do rato. O valor (%) aparece no Mini-tool, no overlay e no rodapé.',
      en: '**Zoom:** Zoom tool + vertical drag, **or** Mini-tool − / + and slider, **or** Ctrl + mouse wheel. The % shows in Mini-tool, overlay and footer.',
    },
  },
  {
    keys: ['pan', 'mover', 'desloc', 'déplac'],
    answer: {
      pt: '**Pan (Mover):** ative Pan na barra ou no Mini-tool e arraste a imagem. Atalho: botão do meio do rato. Útil depois de fazer zoom.',
      en: '**Pan:** enable Pan on the toolbar or Mini-tool and drag. Shortcut: middle mouse button. Useful after zooming.',
    },
  },
  {
    keys: [
      'imagem',
      'corte',
      'cortes',
      'slice',
      'scroll',
      'serie',
      'série',
      'avancar',
      'avançar',
      'recuar',
      '1/1',
      'frame',
    ],
    answer: {
      pt: '**Percorrer cortes:** Mini-tool **Imagem** com ‹ › e o slider, **ou** roda do rato no viewport, **ou** ferramenta Scroll. Se aparecer **1/1**, importe a **pasta inteira** da série (Ficheiro → Importar pasta) ou o ZIP — um só .dcm não chega para um stack.',
      en: '**Browse slices:** Mini-tool **Image** with ‹ › and the slider, **or** mouse wheel, **or** Scroll tool. If you see **1/1**, import the **whole series folder** (File → Import folder) or a ZIP — one .dcm is not a stack.',
    },
  },
  {
    keys: ['medir', 'medida', 'distân', 'length', 'measure', 'mesur', 'regua', 'régua'],
    answer: {
      pt: '**Medir distância:** escolha Medir, clique em dois pontos. O valor sai em mm (pixel spacing DICOM). Para limpar: limpar medidas na barra / menu.',
      en: '**Length:** choose Measure, click two points. Value is in mm (DICOM pixel spacing). Clear via clear-measurements on the toolbar/menu.',
    },
  },
  {
    keys: ['elipse', 'ellipse', 'retang', 'rectang', 'roi', 'area', 'área', 'media hu', 'média hu'],
    answer: {
      pt: '**ROI (Elipse/Retângulo):** arraste na imagem. Mostra área (mm²) e média HU — útil para amostrar densidades. Não substitui laudo clínico.',
      en: '**ROI (Ellipse/Rectangle):** drag on the image. Shows area (mm²) and mean HU — useful for density sampling. Not a clinical report.',
    },
  },
  {
    keys: ['probe', 'hu', 'hounsfield', 'densidade', 'pixel value'],
    answer: {
      pt: '**Probe HU:** ative Probe e clique/passe sobre a imagem para ler a densidade em unidades Hounsfield no ponto. Combine com histograma no Mini-tool.',
      en: '**HU Probe:** enable Probe and click/move over the image to read Hounsfield units at the point. Pair with the Mini-tool histogram.',
    },
  },
  {
    keys: ['lupa', 'magnif', 'loupe'],
    answer: {
      pt: '**Lupa:** mova o rato sobre a imagem para ampliação local ~3× (estilo Weasis), sem alterar o zoom global.',
      en: '**Magnifier:** move the mouse over the image for a local ~3× loupe (Weasis-style), without changing global zoom.',
    },
  },
  {
    keys: ['cruz', 'crosshair', 'reticule', 'réticule'],
    answer: {
      pt: '**Cruz (crosshair):** clique para marcar um ponto de referência com guias. Em **3D MPR** as cruzes ligam axial, sagital e coronal.',
      en: '**Crosshair:** click to place a reference point with guides. In **3D MPR** crosshairs link axial, sagittal and coronal.',
    },
  },
  {
    keys: ['ângulo', 'angulo', 'angle'],
    answer: {
      pt: '**Ângulo:** clique em 3 pontos (extremidade → vértice → extremidade). O grau calcula-se automaticamente.',
      en: '**Angle:** click 3 points (end → vertex → end). Degrees are calculated automatically.',
    },
  },
  {
    keys: [
      'import',
      'dicom',
      'abrir',
      'carregar',
      'open',
      'pasta',
      'folder',
      'zip',
      'arrast',
    ],
    answer: {
      pt: '**Importar:** Ficheiro → Importar DICOM / **Importar pasta**, botões Importar/Pasta, ou arraste .dcm/ZIP para a janela. Para MR/CT com muitos cortes, prefira **pasta da série** ou ZIP. Depois: duplo clique na série no Explorador (ou arraste para o viewport).',
      en: '**Import:** File → Import DICOM / **Import folder**, Import/Folder buttons, or drag .dcm/ZIP in. For multi-slice MR/CT prefer the **series folder** or ZIP. Then double-click the series in Explorer (or drag to the viewport).',
    },
  },
  {
    keys: ['layout', 'viewport', '2x2', '1x2', '1x3', '2x3', 'compar'],
    answer: {
      pt: '**Layouts** (1×1, 1×2, 1×3, 2×2, 2×3) estão em Layout na barra. Use vários viewports para comparar séries; ative **Sync** para alinhar W/L e o corte.',
      en: '**Layouts** (1×1, 1×2, 1×3, 2×2, 2×3) are under Layout. Use multiple viewports to compare series; enable **Sync** to align W/L and slice.',
    },
  },
  {
    keys: ['sync', 'sincron', 'alinha'],
    answer: {
      pt: '**Sync** alinha Window/Level e o índice do corte entre viewports do layout ativo — ideal para comparar séries do mesmo estudo.',
      en: '**Sync** aligns Window/Level and slice index across viewports — ideal for comparing series in the same study.',
    },
  },
  {
    keys: ['mpr', '3d', 'multiplanar', 'axial', 'sagital', 'sagittal', 'coronal', 'mip', 'minip', 'avg', 'espessura', 'slab'],
    answer: {
      pt: '**3D MPR:** precisa de ≥2 cortes (importe a pasta/ZIP ou use **Demo 3D**). Abre axial + sagital + coronal. Use **Fino / MIP / MinIP / AVG** e o controlo de **Espessura**. Mini-tool Imagem muda o plano ativo; cruzes sincronizam os planos. **Sair MPR** volta à vista 2D.',
      en: '**3D MPR:** needs ≥2 slices (import folder/ZIP or use **Demo 3D**). Opens axial + sagittal + coronal. Use **Thin / MIP / MinIP / AVG** and **Thickness**. Mini-tool Image changes the active plane; crosshairs sync planes. **Exit MPR** returns to 2D.',
    },
  },
  {
    keys: ['demo 3d', 'demo3d', 'fantasma', 'phantom'],
    answer: {
      pt: '**Demo 3D** abre um TC de tórax fantasma com 48 cortes já pronto para MPR — só para demonstração. Os seus exames reais usam **3D MPR** depois de importar um stack completo.',
      en: '**Demo 3D** opens a 48-slice chest CT phantom ready for MPR — demonstration only. Real exams use **3D MPR** after you import a full stack.',
    },
  },
  {
    keys: ['mini-tool', 'minitool', 'mini tool', 'painel direito', 'side panel'],
    answer: {
      pt: 'O **Mini-tool** (direita) controla série, **Imagem** (cortes), **Zoom**, ferramentas Zoom/Pan, dados do paciente, histograma e atalho +IA. Se estiver fechado, reabra pelo separador vertical ou Painéis.',
      en: '**Mini-tool** (right) controls series, **Image** (slices), **Zoom**, Zoom/Pan tools, patient data, histogram and +AI. If closed, reopen via the edge tab or Panels.',
    },
  },
  {
    keys: ['explorador', 'explorer', 'paciente', 'patient', 'lista'],
    answer: {
      pt: 'O **Explorador DICOM** (esquerda) lista pacientes/estudos/séries. Duplo clique ou arrastar abre no viewport. Feche/reabra com o separador lateral ou Painéis.',
      en: '**DICOM Explorer** (left) lists patients/studies/series. Double-click or drag to open. Close/reopen with the edge tab or Panels.',
    },
  },
  {
    keys: ['painel', 'paineis', 'painéis', 'panels', 'info dicom', 'dicom info'],
    answer: {
      pt: '**Painéis** mostra/oculta Explorador, Mini-tool e Info DICOM. Info DICOM mostra tags e metadados do estudo/série ativos.',
      en: '**Panels** shows/hides Explorer, Mini-tool and DICOM Info. DICOM Info shows tags/metadata for the active study/series.',
    },
  },
  {
    keys: ['relatorio', 'relatório', 'report', 'laudo'],
    answer: {
      pt: '**Relatório:** abra uma série e use Relatório na barra. Preencha achados e impressão; pode imprimir/PDF ou descarregar HTML. Isto é um rascunho de workstation — validação clínica é do médico.',
      en: '**Report:** open a series and use Report on the toolbar. Fill findings and impression; print/PDF or download HTML. This is a workstation draft — clinical validation is the physician’s.',
    },
  },
  {
    keys: ['anon', 'anonim', 'hipaa', 'lgpd', 'privacidade'],
    answer: {
      pt: 'Ative **Anon.** antes de partilhar/exportar para ocultar nome e identificadores do paciente na imagem e no texto de partilha.',
      en: 'Enable **Anon.** before sharing/exporting to hide patient name and identifiers on the image and share text.',
    },
  },
  {
    keys: ['export', 'png', 'pdf', 'extrair', 'partilh', 'share', 'whatsapp', 'gmail'],
    answer: {
      pt: '**Extrair PNG/PDF** na barra ou Ficheiro. **Partilhar** prepara imagem + texto para WhatsApp/Gmail (no PC pode ser preciso anexar o PNG manualmente). Use Anon. se for enviar para fora da instituição.',
      en: '**Export PNG/PDF** from the toolbar or File. **Share** prepares image + text for WhatsApp/Gmail (on desktop you may need to attach the PNG manually). Use Anon. for external sharing.',
    },
  },
  {
    keys: ['cine', 'play', 'reprodu', 'fps'],
    answer: {
      pt: '**Cine** reproduz os cortes em sequência. Ajuste o FPS no painel/controle de Cine. Pare desativando Cine ou mudando de ferramenta.',
      en: '**Cine** plays slices in sequence. Adjust FPS in the Cine control. Stop by disabling Cine or switching tools.',
    },
  },
  {
    keys: ['reset', 'reinic', 'inverter', 'invert', 'orientacao', 'orientação', 'rodar', 'rotate'],
    answer: {
      pt: '**Reset** repõe zoom, pan e W/L. **Invert** inverte a escala de cinzentos. Ferramentas de rotação/orientação (quando ativas) ajustam a apresentação sem alterar o ficheiro DICOM.',
      en: '**Reset** restores zoom, pan and W/L. **Invert** flips the grayscale. Rotation/orientation tools (when available) change presentation only — not the DICOM file.',
    },
  },
  {
    keys: ['atalho', 'teclado', 'keyboard', 'shortcut', 'rato', 'mouse'],
    answer: {
      pt: '**Rato:** esquerdo = ferramenta ativa (por defeito W/L); meio = Pan; roda = cortes; direito = menu. **Teclado:** atalhos das ferramentas na barra (veja o título de cada botão, ex. tecla da ferramenta). A+/A− altera o tamanho da interface.',
      en: '**Mouse:** left = active tool (default W/L); middle = Pan; wheel = slices; right = context menu. **Keyboard:** tool shortcuts are in each button tooltip. A+/A− scales the UI.',
    },
  },
  {
    keys: ['histograma', 'histogram'],
    answer: {
      pt: 'O **histograma** no Mini-tool mostra a distribuição de intensidades (HU) do corte ativo — útil para perceber o contraste e escolher W/L.',
      en: 'The Mini-tool **histogram** shows intensity (HU) distribution of the active slice — useful for contrast and W/L choices.',
    },
  },
  {
    keys: ['fluxo', 'workflow', 'como ler', 'leitura', 'rotina', 'protocolo de leitura'],
    answer: {
      pt: '**Fluxo sugerido:** 1) Importar pasta/ZIP → 2) Abrir série no Explorador → 3) Ajustar W/L/preset → 4) Percorrer cortes (Mini-tool/roda) → 5) Medir/ROI se preciso → 6) Comparar com outro layout/Sync → 7) 3D MPR se houver volume → 8) Relatório/exportar com Anon. se necessário. Eu guio estes passos; o laudo é do clínico.',
      en: '**Suggested workflow:** 1) Import folder/ZIP → 2) Open series in Explorer → 3) Adjust W/L/preset → 4) Scroll slices → 5) Measure/ROI if needed → 6) Compare with layout/Sync → 7) 3D MPR if volume → 8) Report/export with Anon. if needed. I guide steps; the report is the clinician’s.',
    },
  },
  {
    keys: ['idioma', 'language', 'langue', 'traduz', 'english', 'français', 'portugu'],
    answer: {
      pt: 'Troque o idioma com **PT / EN / FR / ES / DE / 中文** no topo. A preferência fica guardada no browser. Eu respondo no idioma ativo.',
      en: 'Switch language with **PT / EN / FR / ES / DE / 中文** at the top. Preference is saved. I reply in the active language.',
      fr: 'Changez la langue avec **PT / EN / FR / ES / DE / 中文**. La préférence est enregistrée. Je réponds dans la langue active.',
      es: 'Cambie el idioma con **PT / EN / FR / ES / DE / 中文**. La preferencia se guarda. Respondo en el idioma activo.',
      de: 'Sprache mit **PT / EN / FR / ES / DE / 中文** wechseln. Einstellung wird gespeichert. Ich antworte in der aktiven Sprache.',
      zh: '用顶部 **PT / EN / FR / ES / DE / 中文** 切换语言。偏好会保存。我会用当前语言回答。',
    },
  },
  {
    keys: ['orthanc', 'pacs', 'servidor', 'server', 'c-store', 'query'],
    answer: {
      pt: '**Orthanc:** use **Ficheiro → Abrir do Orthanc** (ou o botão Orthanc). Configure a URL DICOMweb (ex. `/orthanc/dicom-web` via proxy, ou a URL do seu Orthanc com CORS). Pesquise paciente e abra a série no visualizador AMS — a worklist continua no Orthanc.',
      en: '**Orthanc:** use **File → Open from Orthanc** (or the Orthanc button). Set the DICOMweb URL (e.g. `/orthanc/dicom-web` via proxy, or your Orthanc URL with CORS). Search a patient and open the series in the AMS viewer — the worklist stays in Orthanc.',
    },
  },
  {
    keys: ['assistant', 'ams assistant', 'diagnostico', 'diagnosis', 'diagnostic', 'tratamento', 'treatment'],
    answer: {
      pt: 'Sou o **AMS Assistant**: guio ferramentas, DICOM, MPR, importação, medidas, partilha e fluxo de trabalho. **Não faço diagnóstico clínico nem indico tratamento** — isso é dos profissionais de saúde.',
      en: 'I am **AMS Assistant**: I guide tools, DICOM, MPR, import, measurements, sharing and workflow. **I do not give clinical diagnoses or treatment** — that belongs to healthcare professionals.',
    },
  },
  {
    keys: ['a+', 'a-', 'interface', 'ui zoom', 'letra', 'acessib'],
    answer: {
      pt: '**A− / 100% / A+** na barra altera o tamanho da interface (útil com óculos ou ecrãs Full HD/4K), sem mudar o zoom da imagem médica.',
      en: '**A− / 100% / A+** scales the UI (helpful with glasses or Full HD/4K), without changing medical image zoom.',
    },
  },
  {
    keys: ['erro', 'nao funciona', 'não funciona', 'bug', 'travou', 'falhou', 'problema'],
    answer: {
      pt: '**Problemas comuns:** (1) Imagem 1/1 → importe a pasta/ZIP da série. (2) MPR indisponível → precisa ≥2 cortes. (3) Painel sumiu → Painéis ou separador lateral. (4) JPEG 2000/RLE → exporte sem compressão ou JPEG Baseline/Lossless. Descreva o sintoma que eu indico o passo seguinte.',
      en: '**Common issues:** (1) Image 1/1 → import series folder/ZIP. (2) MPR unavailable → need ≥2 slices. (3) Missing panel → Panels or edge tab. (4) JPEG 2000/RLE → export uncompressed or JPEG Baseline/Lossless. Describe the symptom and I’ll give the next step.',
    },
  },
]

const GREETING: Localized = {
  pt: 'Olá — sou o **AMS Assistant**. Posso ajudar com o viewer (W/L, Zoom, Pan, medidas), Mini-tool, importar pasta/ZIP, 3D MPR, layouts, Sync, relatório, partilha, atalhos e o fluxo de leitura. Pergunte o que quiser sobre o AMS PACS. **Não faço diagnóstico clínico.**',
  en: 'Hi — I am **AMS Assistant**. I can help with the viewer (W/L, Zoom, Pan, measurements), Mini-tool, folder/ZIP import, 3D MPR, layouts, Sync, report, sharing, shortcuts and reading workflow. Ask anything about AMS PACS. **I do not give clinical diagnoses.**',
  fr: 'Bonjour — je suis **AMS Assistant**. J’aide sur le viewer, Mini-outil, import dossier/ZIP, 3D MPR, layouts, Sync, rapport, partage et flux de lecture. **Pas de diagnostic clinique.**',
}

const FALLBACK: Localized = {
  pt: 'Posso ajudar com: W/L e presets, Zoom/Pan, cortes (Mini-tool), medidas/ROI/Probe HU, 3D MPR, importar pasta/ZIP, layouts/Sync, relatório, Anon./partilha, atalhos e resolução de problemas. Experimente: «como importo uma série?» ou «como uso o MPR?»',
  en: 'I can help with: W/L and presets, Zoom/Pan, slices (Mini-tool), measurements/ROI/HU probe, 3D MPR, folder/ZIP import, layouts/Sync, report, Anon./share, shortcuts and troubleshooting. Try: “how do I import a series?” or “how do I use MPR?”',
  fr: 'Je peux aider pour : W/L, Zoom/Pan, coupes (Mini-outil), mesures/ROI, 3D MPR, import dossier/ZIP, layouts/Sync, rapport, partage et dépannage. Essayez : « comment importer une série ? »',
}

export function greeting(lang: Lang) {
  return loc(GREETING, lang)
}

function normalizeQuery(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9à-ÿ\s/+.-]/gi, ' ')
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
      if (q.includes(k)) s += k.length >= 6 ? 2 : 1
    }
    if (s > score) {
      score = s
      best = faq
    }
  }
  if (best && score > 0) return loc(best.answer, lang)
  return loc(FALLBACK, lang)
}

export const SUGGESTIONS: Record<Lang, string[]> = {
  pt: [
    'O que podes ajudar?',
    'Como importo uma pasta DICOM?',
    'Como uso o 3D MPR?',
    'Imagem ficou 1/1 — o que faço?',
    'Explica o Mini-tool',
    'Fluxo de leitura sugerido',
  ],
  en: [
    'What can you help with?',
    'How do I import a DICOM folder?',
    'How do I use 3D MPR?',
    'Image shows 1/1 — what now?',
    'Explain the Mini-tool',
    'Suggested reading workflow',
  ],
  fr: [
    'En quoi peux-tu aider ?',
    'Comment importer un dossier DICOM ?',
    'Comment utiliser le 3D MPR ?',
    'Image en 1/1 — que faire ?',
    'Explique le Mini-outil',
    'Flux de lecture suggéré',
  ],
  es: [
    '¿En qué puedes ayudar?',
    '¿Cómo importo una carpeta DICOM?',
    '¿Cómo uso el 3D MPR?',
    'La imagen está en 1/1 — ¿qué hago?',
    'Explica el Mini-tool',
    'Flujo de lectura sugerido',
  ],
  de: [
    'Wobei kannst du helfen?',
    'Wie importiere ich einen DICOM-Ordner?',
    'Wie nutze ich 3D MPR?',
    'Bild zeigt 1/1 — was tun?',
    'Erkläre das Mini-tool',
    'Vorgeschlagener Lesefluss',
  ],
  zh: [
    '你能帮什么？',
    '如何导入 DICOM 文件夹？',
    '如何使用 3D MPR？',
    '图像显示 1/1 怎么办？',
    '解释 Mini-tool',
    '建议的阅片流程',
  ],
}
