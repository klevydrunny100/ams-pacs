# AMS Universal · Weasis-style DICOM Viewer

Visualizador DICOM no browser inspirado no **Weasis** (Explorer + 2D Viewer).

## Layout (como o Weasis)

- **DICOM Explorer** à esquerda — Paciente → Estudo → Séries (thumbnails)
- **Separadores** de visualizador 2D no centro
- **Borda laranja** no viewport focado
- **Mini-tool** à direita (série, imagem, zoom)
- Menus Ficheiro / Ver / Ferramentas + toolbars

## Rato (padrão Weasis)

| Entrada | Ação |
| --- | --- |
| Botão esquerdo | Ferramenta ativa (W/L por defeito) |
| Botão do meio | Pan |
| Roda | Navegar cortes da série |
| Botão direito | Menu contextual |
| Ctrl ao arrastar | Acelerar W/L / zoom / pan |

## Atalhos

`W` W/L · `T` Pan · `Z` Zoom · `S` Scroll · `R` Rodar · `M` Medir · `A` Ângulo · `P` Probe · `Esc` Reset

## Funcionalidades

- Estudos demo CT / MR / CR / US
- Importação DICOM local (pixel data não comprimido)
- Layouts 1×1, 1×2, 2×2
- Sync de Window/Level, presets LUT, invert, flip, cine
- Medidas (distância, ângulo, probe HU), anotações
- Exportar vista PNG
- Arrastar série do Explorer para o viewport

## Orthanc (DICOMweb)

Fluxo: **Orthanc → QIDO/WADO/STOW-RS → AMS PACS (dicom-parser + Viewport canvas)**.

O visualizador **não usa Cornerstone3D**; a renderização 2D/MPR é nativa (canvas). A integração Orthanc já existe em `src/lib/orthanc.ts` + `OrthancBrowser`.

1. Orthanc com plugin **DicomWeb** activo (`/dicom-web/`).
2. Em desenvolvimento, o Vite faz proxy de `/orthanc` → `http://127.0.0.1:8042`.
3. No AMS: **Abrir do Orthanc…** → Testar ligação → Pesquisar → Abrir série.
4. STOW-RS: botão **Enviar DICOM (STOW)** no mesmo diálogo (ficheiros de teste, sem PHI real).

```bash
# Verificar Orthanc + DICOMweb + WADO multipart + STOW
node scripts/orthanc-smoke.mjs http://127.0.0.1:8042/dicom-web
```

No Windows, ver `orthanc-windows/CRIAR-ORTHANC-AMS.md`.

## Desenvolvimento

```bash
npm install
npm run dev
```

## Nota

Protótipo de demonstração. Não é um dispositivo médico certificado.
