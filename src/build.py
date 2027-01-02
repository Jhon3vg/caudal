"""Construye index.html para GitHub Pages: python3 src/build.py (desde la raíz del repo).

Une en un solo archivo: head.html, la plantilla (marcado), la hoja de estilos y
los módulos de JavaScript de src/js en el orden de ORDEN. El orden importa: cada
módulo puede usar lo que definen los anteriores al cargar la página. El resultado va compactado (compacto):
los comentarios y nombres se leen en src/, no en index.html.
"""
import os, time, json, subprocess

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
read = lambda f: open(os.path.join(here, f), encoding='utf-8').read()

ORDEN = [
    'movimiento.js',         # resorte al soltar con el dedo
    'paleta.js',             # colores y tipos de movimiento
    'mmbak.js',              # lector del respaldo de Money Manager
    'nucleo.js',             # utilidades, estado y guardado
    'periodos.js', 'consultas.js',
    'dueno.js',              # de quién es la plata al sacarla y acomodarla entre cuentas
    'elegir-periodo.js',     # lista de periodos al tocar las fechas de la cabecera
    'inicio.js', 'analisis.js', 'cuentas.js', 'ajustes.js',
    'detalles.js', 'tooltips.js',
    'registro-ia.js', 'pagos.js', 'bandeja.js', 'respaldo.js', 'chat.js', 'eventos-secundarios.js',
    'recibos.js', 'categorias.js', 'teclado.js',
    'plan.js', 'presupuesto.js', 'preguntar.js', 'explorar.js', 'cuadre.js', 'asistente.js', 'tarjeta.js', 'deudas.js', 'personas.js', 'personas-editar.js', 'mes.js', 'circulo.js', 'constancia.js', 'comparar.js', 'voz-personas.js', 'voz-frase.js', 'intereses.js',
    'ingresos.js',           # ingresos fijos y rendimientos, en Plan
    'marcas.js',             # lo visto, quitado o mandado al final en Pendientes, igual en todos los equipos
    'apuntes.js',            # movimientos temporales que esperan en Pendientes
    'pendientes.js',         # la bandeja de Inicio y su gesto
    'aprendizaje.js', 'avisos.js', 'mezcla.js', 'nube.js', 'biometria.js', 'clave.js', 'empezar-cero.js',
    'registro.js', 'importacion.js',
    'bienvenida.js',         # bienvenida de 3 pasos y primeros pasos en Inicio
    'cuentas-editar.js',     # crear y editar cuentas, tarjetas de crédito y su orden
    'tablero.js',            # las pantallas en computador: filas de tarjetas y Análisis con sus tres vistas
    'copias.js',             # copias diarias en el celular para cuando no hay internet
    'notas.js',              # notas habituales: sugerencias y misma forma de escribirlas
    'buscar.js',             # buscar movimientos por persona, categoría, cuenta o nota
    'android.js',            # botón atrás, instalar y accesos rápidos en Android
    'linea.js', 'volver.js', 'eventos.js',            # eventos generales y arranque: siempre al final
]

build = time.strftime('%Y%m%d%H%M%S')  # versión publicada: la app se recarga sola si version.json cambia
script = '\n'.join([
    "const BUILD = '" + build + "';",
    'const SEED = ' + read('seed.generic.json').strip() + ';',
] + [read('js/' + m) for m in ORDEN])
sobran = set(os.listdir(os.path.join(here, 'js'))) - set(ORDEN)
assert not sobran, 'Módulos sin incluir en ORDEN: %s' % sobran


def compacto(texto, tipo):
    """Quita comentarios y espacios y acorta nombres internos; lo que hace es lo mismo. Los nombres generales no cambian (los usan
    las pruebas). Si esbuild no está disponible, la app sale completa, sin compactar, y funciona igual."""
    try:
        r = subprocess.run(['npx', '--yes', 'esbuild@' + ESBUILD, '--loader=' + tipo, '--minify', '--charset=utf8', '--legal-comments=none'] + (['--target=es2020'] if tipo == 'js' else []),
                           input=texto, capture_output=True, text=True, timeout=120)
        if r.returncode == 0 and r.stdout.strip(): return r.stdout.strip()
        print('Sin compactar', tipo, r.stderr[:400])
    except (OSError, subprocess.TimeoutExpired) as e: print('Sin compactar', tipo, e)
    return texto


ESBUILD = '0.28.2'
t = read('app.template.html').replace('__STYLES__', compacto(read('styles.css'), 'css')).replace('__SCRIPT__', compacto(script, 'js'))
open(os.path.join(root, 'index.html'), 'w', encoding='utf-8').write(read('head.html') + t + '\n</body>\n</html>\n')
open(os.path.join(root, 'version.json'), 'w').write(json.dumps({'v': build}))
print('index.html listo · versión', build)
