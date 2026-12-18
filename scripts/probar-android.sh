#!/bin/bash
# Instala la app en el emulador conectado, ejecuta las pruebas y muestra el resultado.
sleep 100000 | test/servidor-wg > /tmp/wg.conf &
sleep 2
WG=$(sed 's/127.0.0.1:51999/10.0.2.2:51999/' /tmp/wg.conf | base64 -w0)
A=android/app/build/outputs/apk
adb install -r $A/debug/app-debug.apk >/dev/null && adb install -r $A/androidTest/debug/app-debug-androidTest.apk >/dev/null
adb logcat -c
adb shell am instrument -w -e wg "$WG" com.navegadorfenix.test/androidx.test.runner.AndroidJUnitRunner > /tmp/ins.txt
adb logcat -d -s FENIXT:I | sed 's/.*FENIXT *: //'
tail -25 /tmp/ins.txt
adb logcat -d -b crash | tail -40
for f in $(adb shell ls /sdcard/Android/data/com.navegadorfenix/files/ | tr -d '\r' | grep jpg); do
  adb pull -q /sdcard/Android/data/com.navegadorfenix/files/$f /tmp/$f; echo "CAPTURA $f"; base64 -w 4000 /tmp/$f | sed 's/^/IMG:/'; echo "FINCAPTURA"
done
pkill servidor-wg
grep -q '^OK (' /tmp/ins.txt
