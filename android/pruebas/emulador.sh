#!/bin/bash
# Prueba completa en un Android emulado: permiso, avisos, SMS, filtro de otras apps, sin internet y cierre de la app.
# Usa un Caudal de mentira (servidor local). No toca la base real.
set -x
P=com.caudal.avisos; mkdir -p capturas; FALLAS=0
cat > /tmp/srv.py <<'S'
import http.server, json
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(s):
        b=json.loads(s.rfile.read(int(s.headers['Content-Length']))); open('/tmp/recibido.txt','a').write(json.dumps(b,ensure_ascii=False)+'\n')
        r=json.dumps({'ok':True}).encode(); s.send_response(200); s.send_header('Content-Length',str(len(r))); s.end_headers(); s.wfile.write(r)
http.server.ThreadingHTTPServer(('0.0.0.0',8099),H).serve_forever()
S
: > /tmp/recibido.txt; python3 /tmp/srv.py & 
cuantos(){ grep -cF -- "$1" /tmp/recibido.txt || true; }
espera(){ for i in $(seq 1 ${3:-30}); do [ "$(cuantos "$1")" -ge "$2" ] && break; sleep 2; done; sleep 2; n=$(cuantos "$1"); if [ "$n" = "$2" ]; then echo "BIEN  [$n] $1"; else echo "FALLA [$n, debía $2] $1"; FALLAS=$((FALLAS+1)); fi; }
foto(){ adb exec-out screencap -p > capturas/$1.png; }
tocar(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml > /tmp/u.xml; xy=$(python3 - "$1" <<'Y'
import re,sys
for m in re.finditer(r'<node [^>]*>',open('/tmp/u.xml',encoding='utf-8').read()):
    if 'text="'+sys.argv[1]+'"' in m[0]:
        a=list(map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',m[0]).groups())); print((a[0]+a[2])//2,(a[1]+a[3])//2); break
Y
); [ -n "$xy" ] && adb shell input tap $xy || { echo "FALLA no está $1"; FALLAS=$((FALLAS+1)); }; sleep 2; }
adb root; sleep 5; adb wait-for-device
adb install -r avisos.apk || exit 1
adb shell am start -W -n $P/.Pantalla; sleep 4; foto 1-inicio
tocar "Pegar dirección"; foto 2-pegar-vacio
tocar "Dar el permiso"; foto 3-permiso
adb shell am force-stop $P
AHORA=$(($(date +%s)*1000-60000)); U=$(adb shell stat -c %U /data/data/$P | tr -d '\r')
cat > /tmp/config.xml <<X
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map><string name="direccion">http://10.0.2.2:8099/</string><string name="llave">llave-de-prueba-0123456789</string>
<set name="apps"><string>com.android.shell</string></set><long name="desde.com.android.shell" value="$AHORA" /></map>
X
adb shell mkdir -p /data/data/$P/shared_prefs; adb push /tmp/config.xml /data/data/$P/shared_prefs/config.xml; adb shell chown -R $U:$U /data/data/$P/shared_prefs; adb shell restorecon -R /data/data/$P
adb shell cmd notification allow_listener $P/$P.Lector; sleep 2
adb shell am start -W -n $P/.Pantalla; sleep 4; foto 4-conectado
aviso(){ adb shell "cmd notification post -t '$1' '$2' '$3'"; }
aviso Bancolombia a1 'Compraste $25.900 en EXITO con tu T.Deb *1234'; espera 'EXITO' 1
aviso Bancolombia a1 'Compraste $25.900 en EXITO con tu T.Deb *1234'; sleep 5
aviso Bancolombia a2 '918273 es tu codigo de seguridad'; aviso Bancolombia a3 'Conoce las novedades'; sleep 6
espera '918273' 0 1; espera 'novedades' 0 1
# SMS: primero sin elegirlos, luego encendidos con el dedo
adb emu sms send 85540 'Bancolombia: Pagaste $11.000 en ANTES'; sleep 8; espera 'ANTES' 0 1
adb shell input swipe 500 1500 500 600; sleep 1; tocar "SMS de mis bancos"; foto 5-bancos
adb emu sms send 85540 'Bancolombia: Pagaste $12.000 en TIENDA UNO'; espera 'TIENDA UNO' 1
adb emu sms send 85540 'Bancolombia: Pagaste $13.000 en TIENDA DOS'; espera 'TIENDA DOS' 1; espera 'TIENDA UNO' 1 1; espera 'ANTES' 0 1
adb emu sms send 3001234567 'Me debes $10.000 AMIGO'; sleep 8; espera 'AMIGO' 0 1
# sin internet: se guarda y sale solo al volver
adb shell svc wifi disable; adb shell svc data disable; sleep 6
aviso Nequi b1 'Recibiste $40.000 de LAURA'; aviso Nequi b2 'Pagaste $7.000 en SINRED'; sleep 8; espera 'LAURA' 0 1
adb shell am start -n $P/.Pantalla; sleep 3; adb shell input swipe 500 600 500 2200; sleep 2; foto 6-sin-internet
adb shell input keyevent HOME; adb shell am kill $P; sleep 3
adb shell svc wifi enable; adb shell svc data enable; espera 'LAURA' 1 90; espera 'SINRED' 1 30
# proceso cerrado por el sistema: Android lo vuelve a levantar
adb shell "kill -9 \$(pidof $P)"; sleep 15; aviso Nequi c1 'Pagaste $8.000 en REVIVE'; espera 'REVIVE' 1 60
# reinicio del celular con un aviso guardado
adb shell svc wifi disable; adb shell svc data disable; sleep 6; aviso Nequi d1 'Pagaste $9.000 en REINICIO'; sleep 6
adb reboot; sleep 20; adb wait-for-device; for i in $(seq 1 90); do [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ] && break; sleep 2; done; sleep 15
adb shell svc wifi enable; adb shell svc data enable; espera 'REINICIO' 1 120
aviso Nequi e1 'Pagaste $9.500 en DESPUES'; espera 'DESPUES' 1 60
adb shell input keyevent 82; adb shell am start -W -n $P/.Pantalla; sleep 4; foto 7-final
adb shell input swipe 500 1700 500 200 200; adb shell input swipe 500 1700 500 200 200; sleep 2; foto 8-actividad
cat /tmp/recibido.txt; adb logcat -d -b crash | grep -A15 "$P" && FALLAS=$((FALLAS+1))
echo "RESULTADO: $FALLAS fallas"; [ $FALLAS = 0 ]
