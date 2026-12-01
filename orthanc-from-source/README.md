# Orthanc AMS compiled from source

This Orthanc binary was built from the official Orthanc mercurial source
with `OrthancServer/OrthancExplorer` replaced by the AMS PACS UI
(Reading Room theme + Abrir no AMS PACS + logo).

## What is different from the Docker ZIP

- UI is **baked into the Orthanc executable** (not a ServeFolders overlay).
- Source: https://orthanc.uclouvain.be/hg/orthanc/
- Overlay applied before `cmake` + `make`.

## Run (Linux)

```bash
./Orthanc-linux-amd64 ./config
```

Then open:
- http://127.0.0.1:8042/app/explorer.html  (AMS UI inside Orthanc)
- http://127.0.0.1:8042/ams/index.html     (needs ServeFolders + ams-viewer folder)
- http://127.0.0.1:8042/dicom-web/studies

Put `libOrthancDicomWeb.so` and `libServeFolders.so` in `plugins/` (or point Plugins to system path).

## Windows

Compile on Windows with Visual Studio from the same patched source tree,
or use WSL with this Linux binary.
