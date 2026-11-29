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

## Desenvolvimento

```bash
npm install
npm run dev
```

## Nota

Protótipo de demonstração. Não é um dispositivo médico certificado.
