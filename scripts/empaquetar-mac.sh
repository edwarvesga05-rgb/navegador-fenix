#!/bin/bash
# Crea las apps de Mac (Apple M e Intel) desde Linux, con firma local (sin cuenta de Apple).
# Requiere rcodesign (github.com/indygreg/apple-platform-rs); indica su ruta en RCODESIGN.
set -e
cd "$(dirname "$0")/.."
V=$(node -p "require('./package.json').version")
for a in arm64 x64; do
  npx electron-builder --mac --$a --publish never
  d=dist/mac; n=Intel; [ $a = arm64 ] && d=dist/mac-arm64 && n=Apple-M
  "${RCODESIGN:-rcodesign}" sign "$d/Navegador Fenix.app"
  (cd $d && zip -qry ../Navegador-Fenix-Mac-$n-$V.zip "Navegador Fenix.app")
done
