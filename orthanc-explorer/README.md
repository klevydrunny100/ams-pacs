# Orthanc Explorer → AMS PACS

Drop-in files for your Orthanc Explorer folder (the same folder as `explorer.html` / `explorer.js` on the PC).

## What you get

- **Abrir no AMS PACS** on the study Access menu and on the series Access menu
- Opens the AMS web viewer with Study/Series Instance UIDs + your DICOMweb base

## Install

1. Copy into Orthanc’s Explorer UI folder (replace / merge):
   - `explorer.html` (or only add the two list items + script tag — see below)
   - `ams-viewer-bridge.js` (required)
2. Keep your existing `explorer.js`, `dashboard.js`, etc.
3. Restart Orthanc (or hard-refresh the Explorer page).

Minimal patch if you prefer not to replace `explorer.html`:

```html
<!-- in <head>, after explorer.js -->
<script src="ams-viewer-bridge.js"></script>
```

```html
<!-- inside #study-access -->
<li data-icon="arrow-r" data-theme="b">
  <a href="#" id="study-ams-viewer">Abrir no AMS PACS</a>
</li>

<!-- inside #series-access -->
<li data-icon="arrow-r" data-theme="b">
  <a href="#" id="series-ams-viewer">Abrir no AMS PACS</a>
</li>
```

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
