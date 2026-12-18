#!/bin/sh
# Recompila el cliente VPN para cada sistema. Requiere Go 1.23 o superior.
set -e
cd "$(dirname "$0")/../vpn-go"
for t in windows/amd64/win32-x64 linux/amd64/linux-x64 darwin/arm64/darwin-arm64 darwin/amd64/darwin-x64; do
  IFS=/ read -r so arq dir <<X
$t
X
  ext=""; [ "$so" = windows ] && ext=.exe
  CGO_ENABLED=0 GOOS=$so GOARCH=$arq go build -trimpath -ldflags "-s -w" -o "../bin/$dir/fenix-vpn$ext" .
done
