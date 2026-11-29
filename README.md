# AMS Universal · PACS Viewer

Visualizador PACS no browser inspirado em workstations AMS/Catella.

## Funcionalidades

- Worklist com estudos de demonstração (CT, MR, CR, US)
- Importação de ficheiros DICOM locais (pixel data não comprimido)
- Multi-viewport 1×1 / 1×2 / 2×2
- Ferramentas: Window/Level, Zoom, Pan, Probe HU, Distância, Ângulo, Anotação, Cine
- Presets de janela (Abdomen, Pulmão, Osso, Cérebro, …)
- Invert, rotação, flip H/V, reset
- Overlays DICOM e navegação por série/corte

## Desenvolvimento

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Nota clínica

Este é um protótipo de demonstração. Não é um dispositivo médico certificado e não deve ser usado para diagnóstico clínico.
