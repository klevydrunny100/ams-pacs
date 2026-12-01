# AMS Archive

Plataforma de arquivo DICOM **própria da AMS** (não é Orthanc).

## O que tem (utilizável agora)

- UI web AMS (listar / pesquisar / apagar estudos)
- Upload de `.dcm` e `.zip`
- API REST de estudos/séries/instâncias
- **DICOMweb** QIDO-RS + WADO-RS (`/dicom-web`)
- **Viewer AMS PACS** embutido em `/viewer/`
- Botão **Abrir no AMS PACS** (deep-link com Study/Series UID)

## O que ainda não é (vs Orthanc completo)

- C-STORE / C-FIND / C-MOVE DICOM de rede (modalidades)
- Worklist MWL
- Anonimização avançada / peers / jobs Orthanc

## Arrancar

```bash
cd ams-archive
npm install
npm start
```

Abre: http://127.0.0.1:8050/

- Arquivo: `/`
- Viewer: `/viewer/`
- DICOMweb: `/dicom-web/studies`

Variáveis opcionais:

- `PORT=8050`
- `AMS_ARCHIVE_DATA=./data`
- `AMS_VIEWER_URL=` (vazio = `/viewer/` no mesmo host)
