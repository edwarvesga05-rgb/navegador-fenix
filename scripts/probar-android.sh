#!/bin/bash
# Instala la app en el emulador conectado, ejecuta las pruebas y muestra el resultado.
mkfifo /tmp/wgin; test/servidor-wg < /tmp/wgin > /tmp/wg.conf 2>/dev/null & exec 9> /tmp/wgin; sleep 2
WG=$(sed 's/127.0.0.1:51999/10.0.2.2:51999/' /tmp/wg.conf | base64 -w0)
A=android/app/build/outputs/apk
adb install -r $A/debug/app-debug.apk >/dev/null && adb install -r $A/androidTest/debug/app-debug-androidTest.apk >/dev/null
adb logcat -c
timeout 600 adb shell am instrument -w -e wg "$WG" -e pub 566b0f0654ac021eca3c39853e91a6bd8b77a3627a698e2f3fcaf7bba4dec1eb -e msg 014142434445464748313233340bb800 -e sig 54a17d8ace735e9c9fd27aaaa1c003299ddfca37dea66aae0ebe36103a0f8d22fcedfb001eb7952fca779291b25beb6d419ab54eb5ec26ffb2e4f4ada69d910a com.navegadorfenix.test/androidx.test.runner.AndroidJUnitRunner > /tmp/ins.txt
adb logcat -d -s FENIXT:I | sed 's/.*FENIXT *: //'
tail -25 /tmp/ins.txt
adb logcat -d -b crash | tail -40
for f in $(adb shell ls /sdcard/Android/data/com.navegadorfenix/files/ | tr -d '\r' | grep jpg); do
  adb pull -q /sdcard/Android/data/com.navegadorfenix/files/$f /tmp/$f; echo "CAPTURA $f"; base64 -w 4000 /tmp/$f | sed 's/^/IMG:/'; echo "FINCAPTURA"
done
exec 9>&-; pkill servidor-wg
grep -q '^OK (' /tmp/ins.txt
