#!/bin/sh
# Compila el cliente VPN para Android. Requiere Go 1.24 y el NDK (ANDROID_NDK_HOME).
set -e
cd "$(dirname "$0")/../vpn-go"
B="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin"
for t in arm64/aarch64-linux-android26/arm64-v8a arm/armv7a-linux-androideabi26/armeabi-v7a amd64/x86_64-linux-android26/x86_64; do
  IFS=/ read -r arq comp abi <<X
$t
X
  CGO_ENABLED=1 GOOS=android GOARCH=$arq GOARM=7 CC="$B/$comp-clang" go build -trimpath \
    -ldflags "-s -w -extldflags=-Wl,-z,max-page-size=16384" -o "../android/app/src/main/jniLibs/$abi/libfenixvpn.so" .
done
