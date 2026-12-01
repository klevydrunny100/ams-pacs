# AMS Archive

Arquivo DICOM da AMS — recebe de modalidades (DIMSE), expõe DICOMweb e abre no viewer AMS PACS.

## Capacidades

| Camada | Serviços |
| --- | --- |
| **DIMSE SCP** | C-ECHO, C-STORE (todas as Storage SOP Classes conhecidas), C-FIND (Study/Series/Image), C-GET, C-MOVE (via peers) |
| **HTTP** | UI web, REST estudos/séries, upload `.dcm`/`.zip` |
| **DICOMweb** | QIDO-RS + WADO-RS em `/dicom-web` |
| **Viewer** | AMS PACS embutido em `/viewer/` + botão Abrir no AMS PACS |

MWL responde vazio (Success) — suficiente para equipamentos que só enviam (C-STORE).

## Ligar uma modalidade / workstation

| Campo | Valor por omissão |
| --- | --- |
| Called AET | `AMSARCHIVE` |
| Host | IP desta máquina |
| Porta | `11112` |

Exemplo (dcmtk):

```bash
echoscu -aec AMSARCHIVE 127.0.0.1 11112
storescu -aec AMSARCHIVE 127.0.0.1 11112 ficheiro.dcm
findscu -aec AMSARCHIVE -S -k QueryRetrieveLevel=STUDY 127.0.0.1 11112
```

Peers C-MOVE: UI ou `PUT /peers` com `[{ "AET", "Host", "Port" }]`.

## Arrancar

```bash
cd ams-archive
npm install
npm start
```

- UI: http://127.0.0.1:8050/
- Viewer: http://127.0.0.1:8050/viewer/
- DICOMweb: http://127.0.0.1:8050/dicom-web/studies

Variáveis:

- `PORT=8050`
- `AMS_DICOM_AET=AMSARCHIVE`
- `AMS_DICOM_PORT=11112` (usa `4242` se quiseres a porta Orthanc clássica e estiver livre)
- `AMS_ARCHIVE_DATA=./data`
- `AMS_VIEWER_URL=` (vazio = `/viewer/` no mesmo host)

## Limitações honestas (vs Orthanc)

- Worklist MWL sem agenda (lista vazia)
- Sem plugins Orthanc / Lua / REST idêntica ao Orthanc Explorer
- C-MOVE só para peers configurados
- Pensado para ingestão + DICOMweb + viewer AMS, não como clone byte-a-byte do Orthanc
