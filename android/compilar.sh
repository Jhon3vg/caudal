#!/bin/bash
# Compila Caudal Avisos sin Android Studio. En Ubuntu: apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 openjdk-8-jdk-headless
# Uso: LLAVERO=ruta/caudal-avisos.jks CLAVE=... android/compilar.sh salida.apk
# El llavero NUNCA va en el repo (es público). Sin el mismo llavero, Android no deja actualizar la app instalada.
set -e
cd "$(dirname "$0")"; SALIDA=$(realpath -m "$OLDPWD/${1:?falta el nombre del apk}"); T=$(mktemp -d)
JH=/usr/lib/jvm/java-8-openjdk-amd64; AJ=/usr/lib/android-sdk/platforms/android-23/android.jar
mkdir -p $T/pr $T/cl $T/gen
$JH/bin/javac -nowarn -encoding UTF-8 -d $T/pr java/com/caudal/avisos/{Reglas,Red}.java pruebas/Pruebas.java
env -u JAVA_TOOL_OPTIONS -u _JAVA_OPTIONS $JH/bin/java -cp $T/pr com.caudal.avisos.Pruebas
aapt package -f -m -J $T/gen -M AndroidManifest.xml -S res -I $AJ -F $T/a.apk
$JH/bin/javac -source 7 -target 7 -nowarn -encoding UTF-8 -bootclasspath $AJ -classpath $AJ -d $T/cl $T/gen/com/caudal/avisos/R.java java/com/caudal/avisos/*.java
dalvik-exchange --dex --min-sdk-version=26 --output=$T/classes.dex $T/cl
(cd $T && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 $T/a.apk $T/b.apk
apksigner sign --ks "$LLAVERO" --ks-pass env:CLAVE --min-sdk-version 26 --out "$SALIDA" $T/b.apk
apksigner verify --verbose --min-sdk-version 26 "$SALIDA" | head -5; rm -rf $T
