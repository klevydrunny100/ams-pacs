#!/usr/bin/env bash
# Linux helper — on Windows use docker-ams-orthanc.zip instead
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
echo "On Windows, use: docker-ams-orthanc.zip + docker compose up -d"
echo "Linux runtime example was created under /agent/ams-orthanc-runtime"
