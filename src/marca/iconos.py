"""Genera los íconos de la app desde logo.svg: python3 src/marca/iconos.py (desde la raíz del repo).

- icon-192.png e icon-512.png llevan las esquinas redondeadas y transparentes; apple-touch-icon.png va a sangre (el sistema la redondea).
- icon-maskable.png (la que usa Android al instalar) va a sangre; el dibujo de logo.svg ya cabe en la zona segura (círculo de radio 40).
- badge-96.png: la silueta en blanco de la barra de notificaciones (Android solo usa la transparencia).
Usa Playwright (Chromium) solo para rasterizar el SVG.
"""
import os, re, asyncio
from playwright.async_api import async_playwright

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
svg = re.sub(r'<!--.*?-->', '', open(os.path.join(here, 'logo.svg'), encoding='utf-8').read(), flags=re.S).strip()
sangre = svg.replace(' rx="22"', '')  # fondo cuadrado completo
carpeta, rio = re.search(r'<clipPath id="c"><path d="([^"]*)"', svg).group(1), re.search(r'class="rio" d="([^"]*)"', svg).group(1)
badge = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="15 15 70 70"><mask id="m"><rect width="100" height="100" fill="#fff"/><path d="' + rio + '" fill="none" stroke="#000" stroke-width="7.5"/></mask><path d="' + carpeta + '" fill="#fff" mask="url(#m)"/></svg>'

SALIDAS = [('icon-192.png', 192, svg), ('icon-512.png', 512, svg), ('badge-96.png', 96, badge), ('apple-touch-icon.png', 180, sangre), ('icon-maskable.png', 512, sangre)]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']) if os.path.exists('/usr/bin/google-chrome') else await p.chromium.launch()
        for nombre, lado, fuente in SALIDAS:
            pg = await b.new_page(viewport={'width': lado, 'height': lado})
            await pg.set_content('<style>html,body{margin:0}svg{display:block;width:%dpx;height:%dpx}</style>%s' % (lado, lado, fuente))
            await pg.screenshot(path=os.path.join(root, nombre), omit_background=True)
            await pg.close()
            print('listo', nombre, lado)
        await b.close()

asyncio.run(main())
