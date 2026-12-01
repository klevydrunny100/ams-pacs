# Orthanc Explorer → AMS PACS

Drop-in files for your Orthanc Explorer folder (the same folder as `explorer.html` / `explorer.js` on the PC).

## What you get

- **Abrir no AMS PACS** on the study Access menu and on the series Access menu
- Opens the AMS web viewer with Study/Series Instance UIDs + your DICOMweb base

## Install (só 2 passos)

1. Copia `ams-viewer-bridge.js` para a **mesma pasta** do `explorer.html` do Orthanc.
2. No `explorer.html`, dentro de `<head>` (depois de `explorer.js`), acrescenta **uma linha**:

```html
<script src="ams-viewer-bridge.js"></script>
```

3. No browser do Orthanc: **Ctrl+F5**.

O script **cria sozinho** o botão «Abrir no AMS PACS» nos menus Acesso (estudo e série).
Não é obrigatório editar as linhas do menu no HTML.

## Configure viewer URL (once, in Orthanc browser console)

```js
localStorage.setItem(
  'ams.pacs.viewerUrl',
  'https://rawcdn.githack.com/klevydrunny100/ams-pacs/74fd7904e2bcb26c9a882db13c8dea436623c128/index.html'
)
// optional if DICOMweb is not on the same host:
localStorage.setItem('ams.pacs.dicomwebBase', 'http://127.0.0.1:8042/dicom-web')
```

## Requirements

- Orthanc **DICOMweb** plugin enabled
- Browser can reach DICOMweb from the AMS origin (same host, CORS, or reverse proxy)
- No Orthanc admin password is embedded in AMS or in this bridge
