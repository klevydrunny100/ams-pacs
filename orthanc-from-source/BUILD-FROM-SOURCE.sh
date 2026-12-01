#!/usr/bin/env bash
# Build Orthanc from official source with AMS Explorer baked in.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AMS_UI="${ROOT}/orthanc-windows/docker/ams-explorer"
WORK=/tmp/orthanc-ams-src-build
rm -rf "$WORK"
mkdir -p "$WORK"

hg clone --rev tip https://orthanc.uclouvain.be/hg/orthanc/ "$WORK/src"
cp -a "$AMS_UI/." "$WORK/src/OrthancServer/OrthancExplorer/"

mkdir -p "$WORK/build" && cd "$WORK/build"
cmake "$WORK/src/OrthancServer" \
  -DCMAKE_BUILD_TYPE=Release \
  -DSTATIC_BUILD=OFF \
  -DALLOW_DOWNLOADS=ON \
  -DUSE_SYSTEM_BOOST=ON \
  -DUSE_SYSTEM_CURL=ON \
  -DUSE_SYSTEM_OPENSSL=ON \
  -DUSE_SYSTEM_SQLITE=ON \
  -DUSE_SYSTEM_UUID=ON \
  -DUSE_SYSTEM_ZLIB=ON \
  -DUSE_SYSTEM_PUGIXML=ON \
  -DUSE_SYSTEM_CIVETWEB=ON \
  -DUSE_SYSTEM_PROTOBUF=ON \
  -DUSE_SYSTEM_DCMTK=ON \
  -DBUILD_UNIT_TESTS=OFF

cmake --build . -j"$(nproc)"
echo "Binary: $WORK/build/Orthanc"
echo "UI is embedded. Open http://127.0.0.1:8042/app/explorer.html after start."
