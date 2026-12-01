# Orthanc do zero + ligação AMS PACS

## Já verificado neste ambiente

Orthanc 1.12.2 a correr com:

| URL | Função |
|-----|--------|
| http://127.0.0.1:8042/app/explorer.html | Explorer AMS (Reading Room + Abrir no AMS) |
| http://127.0.0.1:8042/ams/index.html | Viewer AMS PACS |
| http://127.0.0.1:8042/dicom-web/studies | DICOMweb (ligado) |

Estudos de demo já carregados para testar «Abrir do Orthanc…».

## No teu Windows (criar Orthanc do zero)

1. Instala **Docker Desktop** e deixa a correr.
2. Descarrega: [docker-ams-orthanc.zip](https://github.com/klevydrunny100/ams-pacs/raw/cursor/orthanc-viewer-f812/orthanc-windows/docker-ams-orthanc.zip)
3. Extrai → PowerShell na pasta `docker`:

```powershell
docker compose up -d
```

4. Abre os mesmos URLs acima.

## Ligação AMS ↔ Orthanc

- AMS usa DICOMweb em `/dicom-web` (mesmo host → sem CORS).
- No viewer: **Abrir do Orthanc…** → URL `/dicom-web` → Testar → abrir série.
- No Explorer: estudo/série → **Abrir no AMS PACS**.
