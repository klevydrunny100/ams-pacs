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

## Ligação AMS ↔ Orthanc (passo a passo)

### Forma recomendada (sem CORS)

1. Orthanc a correr em http://127.0.0.1:8042  
2. Abra o viewer servido pelo Orthanc: **http://127.0.0.1:8042/ams/index.html**  
3. Clique **Abrir do Orthanc…** → **Ligar e listar** (URL `/dicom-web`)  
4. Expanda o estudo → **Abrir no viewer**

### Com `npm run dev`

1. `npm run dev` (proxy `/orthanc` → `:8042`)  
2. No viewer: **Abrir do Orthanc…** → preset **Proxy Vite** → **Ligar e listar**

### GitHub Pages + Orthanc no mesmo PC

1. Orthanc em `:8042`  
2. Preferir abrir http://127.0.0.1:8042/ams/index.html (mesmo servidor)  
3. Ou no Pages: preset **Orthanc local (:8042)** — pode falhar por CORS do browser; use a forma recomendada acima.

- Upload de testes: **Enviar DICOM (STOW)** (sem dados reais de pacientes).
- No Explorer: estudo/série → **Abrir no AMS PACS**.

## Plugin DICOMweb (obrigatório)

Sem o plugin, `/dicom-web/studies` falha e o AMS não lista exames.

1. Confirme em http://127.0.0.1:8042/plugins que existe `"dicom-web"`.
2. Se faltar, instale o pacote **Orthanc DICOMweb** (Windows installer / `libOrthancDicomWeb.dll`) e coloque-o na pasta `Plugins` do Orthanc.
3. Em `dicomweb.json` (ou bloco no `orthanc.json`):

```json
{
  "DicomWeb": {
    "Enable": true,
    "Root": "/dicom-web/",
    "EnableWado": true,
    "WadoRoot": "/wado",
    "Ssl": false
  }
}
```

4. Reinicie o Orthanc e teste: `curl http://127.0.0.1:8042/dicom-web/studies`.

Nota: o WADO-RS do Orthanc devolve `multipart/related; type=application/dicom` — o AMS já trata este formato. `Accept: application/dicom` sozinho devolve HTTP 400 neste plugin.
