"""Pruebas de Caudal: python3 pruebas/pruebas.py (desde la raíz del repo; necesita playwright con chromium).

Abren la app publicada (index.html) en un navegador real, contra una nube simulada en este mismo archivo. Nunca tocan la base de
verdad y solo usan datos inventados. Cuidan lo que no puede fallar: que dos equipos no se pisen, que nada se pierda sin internet,
que los totales cuadren, que las gráficas ocupen lo que dicen y que toda sección abra. Corren en cada PR (.github/workflows/pruebas.yml).
"""
import functools, http.server, json, os, random, re, sys, threading, time, urllib.parse
from playwright.sync_api import sync_playwright

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UID = '00000000-0000-4000-8000-000000000001'
TABLAS = ['settings', 'accounts', 'categories', 'transactions', 'budgets', 'bills', 'recurring', 'inbox', 'plans']
LLAVE = {'settings': 'user_id', 'budgets': 'category_id'}
fallas = []


# textos que se montan o se salen de su cuadro en la ventana abierta o, si no hay, en la sección
MONTADOS = r'''()=>{const raiz=(!$('#sheet').hidden&&!$('#sheet').closest('#main'))?$('#sheet'):document.querySelector('.view');if(!raiz)return[];
const w=document.createTreeWalker(raiz,NodeFilter.SHOW_TEXT),T=[];let n;
while(n=w.nextNode()){if(!n.data.trim())continue;const e=n.parentElement;{const d=e.closest('details:not([open])');if(d&&!e.closest('summary'))continue}if(!e.getClientRects().length||e.closest('svg,option,select,[aria-hidden=true],textarea,.nsug'))continue;const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0)continue;
 const r=document.createRange();r.selectNodeContents(n);for(const q of r.getClientRects()){if(q.width<2)continue;let L=q.left,R=q.right,Tt=q.top,B=q.bottom;
  let corta=false;for(let a=e;a&&a!==raiz.parentElement;a=a.parentElement){const s=getComputedStyle(a);if(s.overflowX!=='visible'){const b=a.getBoundingClientRect();if(R>b.right+1.5&&s.textOverflow!=='ellipsis'&&s.overflowX==='hidden')corta=true;R=Math.min(R,b.right);L=Math.max(L,b.left)}if(s.overflowY!=='visible'){const b=a.getBoundingClientRect();B=Math.min(B,b.bottom);Tt=Math.max(Tt,b.top)}}
  if(R-L<2||B-Tt<3)continue;const alto=(B-Tt)*.22;T.push({t:n.data.trim().slice(0,34),e,L,R,T:Tt+alto,B:B-alto,corta})}}
const o=new Set();
for(const x of T){if(x.corta&&!x.e.closest('.pills,.chips,.scroll'))o.add('CORTA '+x.t);const c=x.e.closest('button,.pill,.folder,.card,.sheet,.set');if(c){const b=c.getBoundingClientRect();if(x.R>b.right+1||x.L<b.left-1)o.add('SALE '+x.t+' de '+c.className)}if(x.R>innerWidth+1)o.add('FUERA '+x.t)}
for(let i=0;i<T.length;i++)for(let j=i+1;j<T.length;j++){const a=T[i],b=T[j];if(a.e===b.e)continue;if(Math.min(a.R,b.R)-Math.max(a.L,b.L)>1&&Math.min(a.B,b.B)-Math.max(a.T,b.T)>1){if(a.e.closest('.hello')!==b.e.closest('.hello'))continue;o.add('MONTA '+a.t+' / '+b.t)}}
return[...o]}'''
GRANDE = r'''() => { const st = document.createElement('style'); st.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.append(st);
  const c = S.categories.filter(c => c.type === 'gasto').slice(0, 9), a = cuentasOrden().filter(a => esPropia(a)); let k = 1; const pon = (type, amount, o, cat, note) => S.transactions.push({ id:'gg' + k, type, amount, date:period(o).s, ts:k++, accountId:a[0].id, categoryId:cat, note });
  pon('ingreso', 187654321, 0, S.categories.find(c => c.type === 'ingreso').id, 'Venta de la casa de los abuelos'); for (const o of [0, -1, -2]) c.forEach((x, i) => pon('gasto', 12345678 + i * 987654 + (o ? 0 : 3e6), o, x.id, 'Mercado completo para toda la familia'));
  for (const [persona, tipo] of [['Maria Fernanda Rodriguez', 'debo'], ['Maria Fernanda Rodriguez', 'guardo'], ['Juan', 'preste']]) deudaNuevaAplicar({ tipo, persona, amt:18765432, acc:tipo === 'debo' ? null : a[0].id, note:'Algo prestado', date:iso(new Date()) });
  S.inbox.push(apunteFila('ngg', { kind:'nota', t:'Pagué el almuerzo de todos y falta que me den su parte', tipo:'gasto', cat:c[0].id, monto:187654321, cuenta:a[0].id, date:iso(new Date()), ts:1 })); a[0].name = 'Cuenta de ahorros del banco'; sortTx(S); save(); }'''

def ok(cond, nombre, detalle=''):
    print(('  bien  ' if cond else '  FALLA ') + nombre + ('' if cond else '  → ' + str(detalle)[:300]), flush=True)
    if not cond: fallas.append(nombre)


class Quieto(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def servir():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quieto, directory=RAIZ))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s.server_port


def jsonb(v):
    """Postgres guarda los campos compuestos con las llaves en otro orden: por largo y luego alfabético."""
    if isinstance(v, dict): return {k: jsonb(v[k]) for k in sorted(v, key=lambda k: (len(k), k))}
    return [jsonb(x) for x in v] if isinstance(v, list) else v


class Nube:
    """La parte de Supabase que usa la app: leer por páginas, subir (insertar o cambiar solo lo que llega) y borrar."""
    def __init__(self): self.t = {t: {} for t in TABLAS}; self.espera = 0; self.cuelga = False; self.colgadas = []

    def atender(self, ruta):
        q = ruta.request; u = urllib.parse.urlparse(q.url); p = dict(urllib.parse.parse_qsl(u.query)); h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json'}
        if q.method == 'OPTIONS': return ruta.fulfill(status=200, headers=h)
        if self.cuelga: return self.colgadas.append(ruta)  # no responde
        t = u.path.rsplit('/', 1)[-1]
        if '/rest/v1/' not in u.path or t not in self.t: return ruta.fulfill(status=200, headers=h, body='[]' if '/rest/' in u.path else '{}')
        k, filas = LLAVE.get(t, 'id'), self.t[t]
        if q.method == 'GET':
            a, n = int(p.get('offset', 0)), int(p.get('limit', 1000)); cuerpo = json.dumps(list(filas.values())[a:a + n])
            if self.espera: time.sleep(self.espera)
            return ruta.fulfill(status=200, headers=h, body=cuerpo)
        if q.method == 'POST':
            for f in json.loads(q.post_data): filas[f[k]] = {**filas.get(f[k], {'start_day': 1, 'card_map': {}} if t == 'settings' else {}), **{c: jsonb(v) for c, v in f.items()}}
            return ruta.fulfill(status=201, headers=h, body='')
        if q.method == 'DELETE':
            for x in re.findall(r'"([^"]*)"|([^,()"]+)', p.get(k, 'in.()')[3:]): filas.pop(x[0] or x[1], None)
            return ruta.fulfill(status=204, headers=h, body='')
        ruta.fulfill(status=200, headers=h, body='[]')


SESION = json.dumps({'access_token': 'a.b.c', 'refresh_token': 'r', 'token_type': 'bearer', 'expires_in': 9999999, 'expires_at': 4102444800, 'user': {'id': UID, 'email': 'prueba@ejemplo.co', 'aud': 'authenticated'}})
# datos inventados: los de ejemplo, más personas con deuda, plata suya, un préstamo y un apartado
DATOS = """()=>{ S = completarEstado(makeDemo()); S.demo = false; const d = iso(new Date()), c = cuentasOrden().filter(a => !a.apart && !a.card).sort((a, b) => balances()[b.id] - balances()[a.id])[0].id;
  S.transactions.push({ id:'fondo', type:'ajuste', amount:9000000, date:d, ts:1, accountId:c, note:'Saldo' }); sortTx(S);
  const nd = x => { const r = deudaNuevaAplicar({ acc:c, date:d, note:'Prueba', ...x }); sortTx(S); if (r && r.err) throw r.err; };
  nd({ tipo:'debo', persona:'Ana', amt:300000 }); nd({ tipo:'guardo', persona:'Beto', amt:150000 }); nd({ tipo:'preste', persona:'Caro', amt:90000 });
  const r = personaPagoAplicar(normP('Ana'), 'apartar', 40000, c, d, 'Aparte'); if (r.err) throw r.err; sortTx(S);
  for (let i = 0; i < 6; i++) S.transactions.push({ id:'g' + i, type:'gasto', amount:10000 + i, date:d, ts:100 + i, accountId:c, categoryId:S.categories.find(x => x.type === 'gasto').id, note:'Gasto ' + i });
  sortTx(S); save(); render(); }"""
LISTO = "() => !syncing && !pulling && !leerPend() && syncState === 'ok'"


class Equipo:
    def __init__(self, nav, nube, puerto, ancho=390, alto=844, sesion=True, previo=None):
        self.c = nav.new_context(viewport={'width': ancho, 'height': alto}, service_workers='block'); self.errores = []; self.puerto = puerto
        if sesion: self.c.add_init_script("if (!localStorage.getItem('caudal.auth')) localStorage.setItem('caudal.auth', " + json.dumps(SESION) + ")")
        self.c.route_web_socket(re.compile('supabase'), lambda ws: None); self.c.route('**/*supabase.co/**', nube.atender); self.c.route('**/version.json*', lambda r: r.abort()); self.abrir()

    def abrir(self):
        self.p = self.c.new_page(); self.p.on('pageerror', lambda e: self.errores.append(str(e))); self.p.goto(f'http://127.0.0.1:{self.puerto}/index.html'); self.p.wait_for_function("() => typeof S !== 'undefined' && document.querySelector('#main .view')")

    def js(self, s, a=None): return self.p.evaluate(s, a)
    def listo(self): self.p.wait_for_function(LISTO, timeout=20000)
    def red(self, si): self.c.set_offline(not si)
    def cambia(self, s): self.js('() => { ' + s + '; sortTx(S); save(); }')
    def traer(self): self.js('() => traer()'); self.listo()
    def mov(self, i): return self.js('i => { const t = S.transactions.find(t => t.id === i); return t ? { amount:t.amount, note:t.note } : null }', i)
    def estado(self): return self.js('() => { const s = snapshot(S), o = {}; for (const t of TABLAS) o[t] = [...s[t]].map(([k, v]) => k + canon(JSON.parse(v))).sort(); return o; }')


QUITA = "S.transactions = S.transactions.filter(t => t.id !== '%s')"
PON = "S.transactions.push({ ...S.transactions.find(t => t.id === 'g0'), id:'%s', amount:%d, note:'Nuevo' })"
EDITA = "S.transactions.find(t => t.id === '%s').%s = %s"


def pareja(nav, puerto):
    """Celular y computador con los mismos datos, ya sincronizados."""
    n = Nube(); a = Equipo(nav, n, puerto); a.p.wait_for_function('() => session && lastSnap'); a.js(DATOS); a.listo(); b = Equipo(nav, n, puerto, 1366, 768); b.listo(); return n, a, b


def sincronizacion(nav, puerto):
    print('Sincronización entre dos equipos')
    n, a, b = pareja(nav, puerto)
    ok(len(a.js('() => S.transactions.map(t => t.id)')) == len(n.t['transactions']) == b.js('() => S.transactions.length'), 'los dos equipos quedan con lo mismo')
    a.red(False); b.cambia(QUITA % 'g1'); b.listo(); a.cambia(PON % ('n1', 111)); a.red(True); a.listo()
    ok(not a.mov('g1') and 'g1' not in n.t['transactions'] and a.mov('n1'), 'borrado en uno, otro cambio en el otro: sigue borrado')
    a.red(False); b.traer(); b.cambia(EDITA % ('g2', 'amount', 4321)); b.listo(); a.cambia(PON % ('n2', 222)); a.red(True); a.listo()
    ok(a.mov('g2')['amount'] == 4321 == n.t['transactions']['g2']['amount'], 'corregido en uno, otro cambio en el otro: queda la corrección', a.mov('g2'))
    a.red(False); b.traer(); b.cambia(EDITA % ('g3', 'amount', 999)); b.listo(); a.cambia(QUITA % 'g3'); a.red(True); a.listo()
    ok((a.mov('g3') or {}).get('amount') == 999 and 'g3' in n.t['transactions'], 'borrado en uno y corregido en el otro: queda la corrección')
    a.red(False); b.traer(); b.cambia(EDITA % ('g4', 'amount', 1)); b.listo(); a.cambia(EDITA % ('g4', 'amount', 2)); a.red(True); a.listo(); b.traer()
    ok(a.mov('g4')['amount'] == b.mov('g4')['amount'] == 2, 'el mismo movimiento cambiado en los dos: queda uno solo, igual en ambos')
    a.red(False); b.cambia("S.settings.name = 'Otro nombre'; S.settings.avisos = { hora:'07:00' }"); b.listo(); a.cambia(PON % ('n3', 333) + "; S.lastAccount = 'xx'"); a.red(True); a.listo()
    ok(a.js('() => S.settings.name') == 'Otro nombre' and n.t['settings'][UID]['name'] == 'Otro nombre' and n.t['settings'][UID]['avisos'] == {'hora': '07:00'} and n.t['settings'][UID]['last_account'] == 'xx', 'registrar un gasto no pisa los ajustes que cambió el otro equipo', n.t['settings'])
    # apartado: dos movimientos enlazados
    par = a.js("() => { const v = S.transactions.find(t => t.note === 'Aparte' && t.lig && !hiddenTx(t)); return S.transactions.filter(t => t.lig === v.lig).map(t => t.id).sort((x, y) => (y === v.id) - (x === v.id)) }"); quita = "S.transactions = S.transactions.filter(t => !%s.includes(t.id))" % json.dumps(par)
    a.red(False); b.traer(); b.cambia(EDITA % (par[0], 'note', "'Otro comentario'")); b.listo(); a.cambia(quita); a.red(True); a.listo()
    ok(all(a.mov(i) for i in par) and all(i in n.t['transactions'] for i in par), 'apartado editado en uno y borrado en el otro: vuelve completo', [a.mov(i) for i in par])
    b.traer(); a.red(False); a.cambia(quita); b.cambia(PON % ('n4', 444)); b.listo(); a.red(True); a.listo()
    ok(not any(a.mov(i) for i in par) and a.mov('n4'), 'apartado borrado en uno: se borran sus dos partes')
    # gasto dividido: sus partes van juntas
    b.traer(); a.cambia("for (const i of ['p1', 'p2']) S.transactions.push({ ...S.transactions.find(t => t.id === 'g0'), id:i, grp:'div', note:'Parte' })"); a.listo(); b.traer()
    a.red(False); b.cambia(EDITA % ('p1', 'amount', 77)); b.listo(); a.cambia("S.transactions = S.transactions.filter(t => t.grp !== 'div')"); a.red(True); a.listo()
    ok(a.mov('p1') and a.mov('p2') and a.mov('p1')['amount'] == 77, 'gasto dividido corregido en uno y borrado en el otro: vuelve completo')
    # pago fijo: la nube devuelve sus campos en otro orden
    b.traer(); a.cambia("S.bills.push({ id:'luz', name:'Luz', categoryId:S.categories[0].id, dueDay:5, lead:2, estimate:1, active:true, every:1, auto:true, cycles:{ '2026-12':{ status:'paid', amount:5, due:'2026-12-05' } } })"); a.listo()
    a.red(False); a.cambia("S.bills = S.bills.filter(x => x.id !== 'luz')"); b.traer(); b.cambia(PON % ('n5', 555)); b.listo(); a.red(True); a.listo()
    ok(not a.js("() => S.bills.some(x => x.id === 'luz')") and 'luz' not in n.t['bills'], 'pago fijo borrado sin internet: no reaparece')
    # cuenta borrada en uno y usada en el otro
    b.traer(); a.cambia("S.accounts.push({ id:'extra', name:'Extra', group:'Otros', order:99 })"); a.listo(); b.traer()
    a.red(False); b.cambia("S.accounts = S.accounts.filter(x => x.id !== 'extra')"); b.listo(); a.cambia(PON % ('n6', 666) + "; S.transactions.find(t => t.id === 'n6').accountId = 'extra'"); a.red(True); a.listo()
    ok(a.js("() => S.accounts.some(x => x.id === 'extra')") and 'extra' in n.t['accounts'], 'cuenta borrada en uno y usada en el otro: vuelve con su movimiento')
    # notas rápidas de Pendientes: cada equipo anota sin ver la del otro y quedan las dos; una corregida no se pierde y una descartada no vuelve
    nota = "S.inbox = S.inbox.concat(apunteFila('%s', { kind:'nota', t:'%s', monto:%d, cuenta:null, date:iso(new Date()), ts:%d }))"; lee = "() => apuntes().map(x => x.src.t).sort()"
    b.traer(); a.red(False); b.cambia(nota % ('na', 'La del computador', 5000, 1)); b.listo(); a.cambia(nota % ('nb', 'La del celular', 0, 2)); a.red(True); a.listo(); b.traer()
    x = [a.js(lee), b.js(lee)]; a.red(False); b.cambia("apunteQuita('na')"); b.listo(); a.cambia("apunteQuita('nb'); " + nota % ('nb', 'Corregida', 7, 2)); a.red(True); a.listo(); b.traer()
    ok(x == [['La del celular', 'La del computador']] * 2 and a.js(lee) == b.js(lee) == ['Corregida'] and b.js('() => delBanco().length') == 0, 'notas hechas en los dos equipos: quedan las dos, y lo corregido o descartado llega al otro', (x, a.js(lee), b.js(lee)))
    # Pendientes es igual en los dos: lo terminado o mandado al final en uno llega al otro, también si los dos marcaron algo sin verse
    m = "() => S.inbox.filter(esMarca).map(x => x.src.k).sort()"
    b.js("() => marcar(['cierre:2026-11-25'])"); b.listo(); a.traer(); x = [a.js("() => cierreListo('2026-11-25')"), a.js('() => delBanco().length') == 0]
    a.red(False); a.js("() => { mandarAlFinal('bill:luz'); marcar(['plan:c']); }"); b.js("() => { mandarAlFinal('ing:x'); marcar(['foto']); }"); b.listo(); a.red(True); a.listo(); b.traer()
    x += [a.js(m) == b.js(m) == ['cierre:2026-11-25', 'fin:bill:luz', 'fin:ing:x', 'foto', 'plan:c'], b.js("() => alFinal('bill:luz') > '' && alFinal('ing:x') > ''")]
    a.js("() => { lsSet('hoyoff', JSON.stringify({ off:{ 'cierre:2026-12-25':iso(new Date()), 'fin:z':'2026-01-01T00:00:00Z', 'plan:viejo':'2020-01-01' } })); marcasDeAntes(); marcasDeAntes(); }"); a.listo(); b.traer(); x += [b.js("() => cierreListo('2026-12-25') && !marca('plan:viejo') && !marca('fin:z')"), a.js("() => !lsGet('hoyoff')")]
    a.js("() => { S.inbox.find(y => y.rowId === 'mk-fin:bill:luz').src.date = '2026-01-01'; S.inbox.find(y => y.rowId === 'mk-plan:c').src.date = '2026-01-01'; marcar(['foto']); }"); a.listo(); b.traer(); x.append(b.js("() => !marca('fin:bill:luz') && !marca('plan:c') && !!marca('foto')"))
    ok(len(x) == 7 and all(x), 'lo que se termina o se manda al final en Pendientes queda igual en los dos equipos', x)
    b.traer(); ok(a.estado() == b.estado(), 'al final los dos equipos tienen exactamente lo mismo')
    ok(not a.errores + b.errores, 'sin errores', a.errores + b.errores)


def cuidados(nav, puerto):
    print('Descargas, base anterior y equipo nuevo')
    n, a, b = pareja(nav, puerto)
    n.espera = .25; a.js("() => { window.fin = traer(); setTimeout(() => { S.transactions.push({ ...S.transactions.find(t => t.id === 'g0'), id:'rapido', amount:7 }); sortTx(S); save(); }, 80); }"); a.p.wait_for_timeout(900)
    visto = a.js("async () => { let falto = 0; for (let i = 0; i < 60; i++) { if (!S.transactions.some(t => t.id === 'rapido')) falto++; await new Promise(r => setTimeout(r, 50)); } return falto; }"); n.espera = 0; a.listo()
    ok(visto == 0 and 'rapido' in n.t['transactions'], 'lo anotado mientras llega una descarga nunca desaparece', visto)
    # base de la versión anterior: solo la lista de filas
    a.js("() => localStorage.removeItem(BASE2)"); a.red(False); a.cambia(QUITA % 'g1' + '; ' + PON % ('v1', 1)); a.red(True); a.listo()
    ok(not a.mov('g1') and a.mov('v1') and 'g1' not in n.t['transactions'], 'con la base de la versión anterior, un borrado pendiente no reaparece')
    ok(a.js("() => { const b = JSON.parse(localStorage.getItem('caudal.base')); return Array.isArray(b.t.transactions) && !!baseLeer('" + UID + "').h }"), 'la base sigue sirviendo a la versión anterior y ya tiene huellas')
    a.js("() => { const b = JSON.parse(localStorage.getItem('caudal.base')); delete b.k; localStorage.setItem('caudal.base', JSON.stringify(b)); }"); ok(a.js("() => baseLeer('" + UID + "').h") is None, 'si una versión anterior guardó después, no se usan huellas viejas')
    a.js("() => localStorage.setItem('caudal.base', '{roto')"); a.p.reload(); a.p.wait_for_function('() => session && lastSnap'); a.listo(); ok(a.mov('v1'), 'una base dañada no impide abrir')
    # equipo nuevo
    c = Equipo(nav, n, puerto); c.listo(); ok(c.js("() => JSON.parse(localStorage.getItem(KEY) || '{}').transactions?.length") == len(n.t['transactions']), 'equipo nuevo: la primera descarga queda guardada'); ok(not c.p.locator('#carga').count(), 'equipo nuevo: la pantalla de espera se quita')
    c.red(False); c.p.close(); c.red(True); n.cuelga = True; c.abrir(); ok(c.mov('v1') and not c.p.locator('#carga').count(), 'y abre con sus datos aunque la nube no responda')
    d = Equipo(nav, n, puerto); d.p.wait_for_timeout(500); ok('Trayendo tus datos' in d.p.locator('#carga').inner_text(), 'equipo nuevo sin datos: espera, no muestra los de ejemplo'); d.p.wait_for_timeout(8200); ok('a salvo' in d.p.locator('#carga').inner_text(), 'a los 8 segundos dice que están a salvo')
    n.cuelga = False
    for r in n.colgadas:
        try: r.abort()
        except Exception: pass
    d.p.click('#carga-re'); d.listo(); ok(not d.p.locator('#carga').count() and d.mov('v1'), 'al volver la nube, Reintentar trae los datos')
    f = Equipo(nav, Nube(), puerto); f.p.wait_for_function("() => syncState === 'vacio'"); ok(not f.p.locator('#carga').count() and f.js('() => S.demo'), 'con la nube vacía siguen los datos de ejemplo'); f.p.reload(); f.p.wait_for_timeout(300); ok(not f.p.locator('#carga').count(), 'y no vuelve a pedir que espere')
    g = Equipo(nav, Nube(), puerto, sesion=False); g.p.wait_for_selector('#auth'); ok(not g.p.locator('#carga').count(), 'sin cuenta sale la pantalla de entrar')
    ok(not a.errores + b.errores + c.errores + d.errores + f.errores + g.errores, 'sin errores', a.errores + b.errores + c.errores + d.errores + f.errores + g.errores)


def avisos(nav, puerto):
    print('Avisos del otro equipo')
    n, a, b = pareja(nav, puerto)
    r = a.js("""async () => { let q = 0; rtPull = async () => { q++; }; const ev = (t, x, tipo) => ({ table:t, eventType:tipo || 'UPDATE', new:tipo === 'DELETE' ? {} : x, old:tipo === 'DELETE' ? x : {} }), esp = () => new Promise(r => setTimeout(r, 1400)), out = [];
      S.transactions.find(t => t.id === 'g0').amount = 55; save(); clearTimeout(syncT); await pushNow(); const fila = JSON.parse(snapshot(S).transactions.get('g0'));
      rtHit(ev('transactions', { ...fila, user_id:session.user.id, updated_at:'x' })); await esp(); out.push(q); rtHit(ev('transactions', { ...fila, user_id:session.user.id, amount:56 })); await esp(); out.push(q);
      S.transactions = S.transactions.filter(t => t.id !== 'g5'); save(); clearTimeout(syncT); await pushNow(); rtHit(ev('transactions', { id:'g5' }, 'DELETE')); await esp(); out.push(q); rtHit(ev('transactions', { id:'g4' }, 'DELETE')); await esp(); out.push(q); return out; }""")
    ok(r == [0, 1, 1, 2], 'reconoce lo suyo y atiende lo del otro, aunque acabe de subir', r)


def azar(nav, puerto, rondas):
    print('Historias al azar en dos equipos')
    R = random.Random(20261229); n, a, b = pareja(nav, puerto); mal = []; k = 0
    for ronda in range(rondas):
        a.red(False); b.red(False); hechos = {}
        for e, x in ((a, 'A'), (b, 'B')):
            for _ in range(R.randint(1, 4)):
                ids = e.js("() => S.transactions.filter(t => t.type === 'gasto' && !t.lig && !t.persona && !S.transactions.some(y => y.lig === t.id)).map(t => t.id)"); que = R.choice(['pon', 'pon', 'edita', 'edita', 'quita']); i = R.choice(ids)
                if que == 'pon': k += 1; i = f'z{k}'; e.cambia(PON % (i, k))
                elif que == 'edita': k += 1; e.cambia(EDITA % (i, 'amount', k))
                elif len(ids) > 8 and i != 'g0': e.cambia(QUITA % i)
                else: continue
                hechos.setdefault(i, {})[x] = None if que == 'quita' else k
        for e in R.sample([a, b], 2): e.red(True); e.p.wait_for_timeout(700); e.listo()
        a.traer(); b.traer(); a.traer()
        for i, h in hechos.items():
            fin = (a.mov(i) or {}).get('amount'); vale = set(h.values()); vale = vale - {None} or {None}
            if fin not in vale: mal.append((ronda, i, h, fin))
        if a.estado() != b.estado(): mal.append((ronda, 'distintos'))
    ok(not mal, f'{rondas} rondas: ninguna edición ni registro se pierde y los dos quedan iguales', mal[:3]); ok(not a.errores + b.errores, 'sin errores', a.errores + b.errores)


CIRCULO = """([i, e]) => { const p = period(0), c = S.accounts[0].id, g = S.categories.filter(x => x.type === 'gasto' && !x.parentId), en = S.categories.find(x => x.type === 'ingreso'); S.transactions = S.transactions.filter(t => !inP(t, p));
  [.55, .3, .15].forEach((x, k) => e && S.transactions.push({ id:'c' + k, type:'gasto', amount:e * x, date:p.s, ts:k, accountId:c, categoryId:g[k % g.length].id, note:'g' })); if (i) S.transactions.push({ id:'ci', type:'ingreso', amount:i, date:p.s, ts:9, accountId:c, categoryId:en.id, note:'i' }); sortTx(S); go('analisis');
  const ang = x => { if (x.nodeName === 'circle') return 100; const r = +x.getAttribute('d').match(/A([\\d.]+)/)[1]; return x.getTotalLength() / (2 * Math.PI * r) * 100; }, l = [...document.querySelectorAll('.circ-l small')].map(x => x.textContent);
  const an = k => [...document.querySelectorAll('[data-arog="' + k + '"] .aro-q>*')].map(ang), P = aroParadas('gasto').filter(x => !x.total && !x.resto), tot = P.reduce((s, x) => s + x.w, 0); return { l, ent:an('ingreso'), sal:an('gasto'), cats:P.map(x => [x.pc, x.w / tot * 100]) }; }"""


def pantallas(nav, puerto):
    print('Pantallas, totales y gráficas')
    for ancho, alto in ((360, 740), (390, 844), (1366, 768)):
        e = Equipo(nav, Nube(), puerto, ancho, alto, sesion=False); e.p.click('#au-skip'); e.js(DATOS); mal = []
        for v in ('inicio', 'cuentas', 'personas', 'analisis', 'plan', 'asistente', 'ajustes'):
            e.js('v => go(v)', v); e.p.wait_for_timeout(200); x = e.js('() => [document.documentElement.scrollWidth - innerWidth, document.querySelector("#main").innerText.length]')
            if x[0] > 0 or x[1] < 20: mal.append((v, x))
        # los totales de Cuentas se abren y se guardan ahí mismo, uno a la vez, y nada se sale
        e.js("go('cuentas')")
        for k in ('total', 'otros', 'disp'):
            if not e.js('k => { const b = document.querySelector(`button[data-ctasver="${k}"]`); if (b) b.click(); return !!b; }', k): continue
            x = e.js('k => [document.querySelectorAll("#ctapila .on").length, !!document.querySelector(`#ctapila .on [data-ctasver="${k}"]`), document.querySelector("#sheet").hidden, document.documentElement.scrollWidth - innerWidth]', k)
            if x[:3] != [1, True, True] or x[3] > 0: mal.append(('total de Cuentas', k, x))
        e.js('() => document.querySelector("#ctapila .on [data-ctasver]").click()')
        if e.js('document.querySelectorAll("#ctapila .on").length'): mal.append('el total abierto no se guarda')
        ok(not mal and not e.errores, f'{ancho} px: las siete secciones abren y nada se sale', (mal, e.errores))
        # despliegues en la misma pantalla (linea.js): se abren ahí, resisten un redibujo, se guardan y no dejan nada tapado. Inicio sigue con ventana
        mal = []
        for v, antes, q in (('plan', '', '[data-pbud]'), ('cuentas', '[data-ctaver],[data-ctalado]', '[data-cqm=cuadre]'), ('inicio', '', '[data-tx]')):
            x = e.js('''([v, antes, q]) => { const toca = s => { const b = [...document.querySelectorAll('#main :is(' + s + ')')].find(x => x.offsetParent); if (b) b.click(); return !!b; }, sh = document.querySelector('#sheet');
              if (v === 'plan') { S.plans = []; S.budgets = { [S.categories.find(c => c.type === 'gasto').id]:100000 }; } go(v); if (antes) toca(antes); const foto = JSON.stringify([S.transactions, S.bills, S.budgets, S.accounts]);
              if (!toca(q)) return 'no hay ' + q; const r = [!sh.hidden, !!LINEA, document.body.classList.contains('lock')]; render(); r.push(!sh.hidden && !!sh.closest('#main') === !!LINEA, document.documentElement.scrollWidth <= innerWidth);
              lineaCierra(); r.push(sh.hidden && !LINEA && !document.querySelector('.linea-no,.linea-tr') && !document.body.classList.contains('lock'), foto === JSON.stringify([S.transactions, S.bills, S.budgets, S.accounts])); return r; }''', [v, antes, q])
            if x != [True, v != 'inicio', v == 'inicio', True, True, True, True]: mal.append((v, q, x))
        ok(not mal and not e.errores, f'{ancho} px: lo que se toca se despliega en la misma pantalla y se guarda sin cambiar datos', (mal, e.errores))
        # las carpetas generales de Cuentas y Personas, abiertas, solo informan: adentro no hay nada que tocar (pedido de Yeferson, 31 dic)
        x = e.js('''() => { const n = S.transactions.length, r = []; for (const tipo of ['debo', 'guardo', 'preste']) deudaNuevaAplicar({ tipo, persona:'Gente ' + tipo, amt:1000, acc:tipo === 'debo' ? null : cuentasOrden().find(a => esPropia(a)).id, note:'Algo', date:iso(new Date()) });
          for (const [v, s] of [['cuentas', 'data-ctasver'], ['personas', 'data-pvt']]) { go(v); const ks = [...document.querySelectorAll('#main [' + s + ']')].map(b => b.getAttribute(s)); for (const k of ks) { document.querySelector('#main [' + s + '="' + k + '"]').click(); const c = document.querySelector('.tb-pc-c'); r.push(!!c && c.textContent.length > 5 && !c.querySelector('button,a,[role=button]')); } }
          S.transactions.splice(n); save(); go('inicio'); return r; }''')
        ok(len(x) == 6 and all(x) and not e.errores, f'{ancho} px: los totales de Cuentas y Personas se abren y solo informan', (x, e.errores))
        # lo que crea algo nuevo y Acomodar abren ventana, nunca una carpeta salida de la nada; se cierran y guardan bien (pedido del 1 ene)
        x = e.js('''async () => { const T = S.transactions.slice(), r = [], sh = $('#sheet'), esp = m => new Promise(f => setTimeout(f, m)); deudaNuevaAplicar({ tipo:'guardo', persona:'Gente', amt:9000, acc:cuentasOrden().find(a => esPropia(a) && !isCard(a)).id, note:'Algo', date:iso(new Date()) }); DCACHE = null;
          for (const [v, sec, q] of [['cuentas', '', '[data-acomodar]'], ['personas', '', '[data-acomodar]'], ['plan', '', '[data-newbill]'], ['plan', '', '[data-ingnuevo]'], ['ajustes', 'categorias', '[data-newcat]'], ['ajustes', 'cuentas', '[data-accedit=""]'], ['ajustes', 'cuentas', '[data-perad=""]']]) {
            go(v); if (sec) { ui.setSec = sec; render(); } const b = [...document.querySelectorAll('#main ' + q)].find(x => x.offsetParent); if (!b) { r.push('no hay ' + v + q); continue; } b.click(); r.push(!sh.hidden && !LINEA && !sh.closest('#main') && document.documentElement.scrollWidth <= innerWidth); closeSheet(); await esp(350); r.push(sh.hidden && !document.body.classList.contains('lock')); }
          go('ajustes', 'cuentas'); document.querySelector('#main [data-perad=""]').click(); $('#pe-n').value = 'Nadia'; document.querySelector('[data-pergo]').click(); await esp(350); go('personas'); document.querySelector('#main [data-persona=nadia]').click(); document.querySelector('[data-pnueva=debo]').click(); $('#dn-amt').value = '7.000'; $('#dn-note').value = 'Algo'; document.querySelector('[data-dngo]').click(); await esp(350); r.push(ui.view === 'personas' && personasLista().find(p => p.key === 'nadia').debes === 7000); closeSheet(); await esp(350); S.transactions = T; personaFichaQuita('nadia'); DCACHE = null; save(); go('inicio'); return r; }''')
        ok(len(x) == 15 and all(v is True for v in x) and not e.errores, f'{ancho} px: Acomodar y todo + Nuevo abren su ventana', (x, e.errores))
        # en computador, las tablas de Últimos 12 meses se ven completas aunque haya muchas categorías (error del 1 ene: quedaban cortadas abajo)
        if ancho > 900:
            x = e.js('''() => { const T = S.transactions.slice(), C = S.categories.slice(); for (let i = 0; i < 16; i++) { S.categories.push({ id:'mm' + i, name:'Categoría larga ' + i, type:'gasto', emoji:'🧾', sort:200 + i }); for (let k = 0; k < 12; k++) S.transactions.push({ id:'mm' + i + '_' + k, type:'gasto', amount:(i + 1) * 20000, date:period(-k).s, ts:i, accountId:S.accounts[0].id, categoryId:'mm' + i, note:'x' }); } sortTx(S); go('analisis'); ui.anv = 'historia'; render();
              const r = [...document.querySelectorAll('#main .card')].map(c => { const b = c.getBoundingClientRect().bottom; return [c.querySelector('h2').textContent, [...c.querySelectorAll('tr,p')].filter(n => n.offsetParent && n.getBoundingClientRect().bottom > b).length]; }); S.transactions = T; S.categories = C; ui.anv = 'periodo'; save(); go('inicio'); return r; }''')
            ok(any('Mes a mes' in t for t, _ in x) and not any(n for _, n in x) and not e.errores, f'{ancho} px: las tablas de Últimos 12 meses se ven completas', (x, e.errores))
        # al armar cada pantalla las deudas se calculan una sola vez: debe dar lo mismo que calcularlas siempre de nuevo
        x = e.js('''() => { const o = deudasTodas, T = S.transactions.slice(), a = cuentasOrden().find(a => esPropia(a) && !isCard(a)).id; let n = 0, mal = 0, v = '';
          for (const [q, t, m] of [['Gente', 'guardo', 50000], ['Otra', 'debo', 20000], ['Gente', 'preste', 9000]]) deudaNuevaAplicar({ tipo:t, persona:q, amt:m, acc:a, note:'Algo', date:iso(new Date()) });
          deudasTodas = () => { const r = o(); if (CALMA) { const c = CALMA, D = DCACHE; CALMA = 0; DCACHE = null; n++; if (JSON.stringify(o()) !== JSON.stringify(r)) { mal++; v += ui.view + ' '; } CALMA = c; DCACHE = D; } return r; };
          for (const s of ['inicio', 'cuentas', 'personas', 'analisis', 'plan', 'asistente', 'ajustes']) { go(s); S.transactions.find(t => t.type === 'gasto').amount += 1000; S.transactions.find(t => t.persona === 'Gente' && t.type === 'transferencia').amount += 1000; render(); }
          deudasTodas = o; S.transactions = T; DCACHE = null; save(); go('inicio'); return [n, mal, v, CALMA]; }''')
        ok(x[0] > 20 and x[1] == 0 and x[3] == 0 and not e.errores, f'{ancho} px: calcular las deudas una vez por pantalla da lo mismo', (x, e.errores))
        # los valores de Mes a mes abren ventana; un movimiento sube encima y al cerrarlo se vuelve a ella (pedido del 1 ene)
        if ancho > 900:
            x = e.js('''async () => { const r = [], sh = $('#sheet'), esp = m => new Promise(f => setTimeout(f, m)), v = () => !sh.hidden && !LINEA && !sh.closest('#main'); go('analisis'); ui.anv = 'historia'; render();
              document.querySelector('#main [data-xcell]').click(); const t = $('#sheet-title').textContent; r.push(v(), sh.querySelectorAll('[data-tx]').length > 0); sh.querySelector('[data-tx]').click(); await esp(350); r.push(v() && $('#sheet-title').textContent !== t); sh.querySelector('[data-close]').click(); await esp(400); r.push(v() && $('#sheet-title').textContent === t);
              sh.querySelector('[data-close]').click(); await esp(400); r.push(sh.hidden && !document.body.classList.contains('lock')); ui.anv = 'periodo'; go('inicio'); return r; }''')
            ok(len(x) == 5 and all(x) and not e.errores, f'{ancho} px: los valores de Mes a mes abren su ventana', (x, e.errores))
        # el cierre del periodo: el gesto o la flecha solo lo mandan al final; se termina dentro de su ventana y no vuelve (pedido del 1 ene)
        x = e.js('''async () => { const r = [], esp = m => new Promise(f => setTimeout(f, m)), ai = SAMPLE, dia = cierrePeriod, caja = S.inbox, demo = S.demo, p = period(-1), hay = () => !!document.querySelector('#pend [data-cierre]'); S.demo = false; PEND_MAS = true;
          SAMPLE = true; cierrePeriod = () => ({ prev:p, day:1 }); S.transactions.push({ id:'cz', type:'gasto', amount:5000, date:p.s, ts:1, accountId:S.accounts[0].id, categoryId:S.categories.find(c => c.type === 'gasto').id, note:'x' });
          const banco = delBanco().length, f = () => document.querySelector('#pend [data-cierre]').closest('[data-quita]'), abre = () => { CIE = { p, texto:'Bien', ajustes:[] }; document.querySelector('#pend [data-cierre]').click(); return document.querySelector('#sheet [data-cielisto]'); };
          go('inicio'); PEND_MAS = true; pendRepinta(); r.push(hay() && PBAN.length > 1); mandarAlFinal(PBAN.find(g => /cierre/.test(g.ir)).q[0]); PEND_MAS = true; pendRepinta(); r.push(hay() && !f().nextElementSibling); pendSaca(f()); await esp(600); r.push(hay() && !cierreListo(p.s));
          r.push(!!abre()); closeSheet(); await esp(350); PEND_MAS = true; pendRepinta(); r.push(hay()); abre().click(); await esp(350); PEND_MAS = true; pendRepinta(); r.push(!hay() && $('#sheet').hidden && cierreListo(p.s));
          cierreDraw(); r.push(!document.querySelector('#sheet [data-cielisto]')); closeSheet(); mandarAlFinal('bill:x'); quitarAvisos(['plan:x']); r.push(cierreListo(p.s) && !!marca('plan:x') && !!alFinal('bill:x')); r.push(delBanco().length === banco);
          S.transactions = S.transactions.filter(t => t.id !== 'cz'); S.inbox = caja; S.demo = demo; SAMPLE = ai; cierrePeriod = dia; CIE = null; PEND_MAS = false; save(); render(); return r; }''')
        ok(len(x) == 9 and all(x) and not e.errores, f'{ancho} px: el cierre del periodo solo se termina en su ventana; deslizarlo lo manda al final', (x, e.errores)); e.p.wait_for_timeout(400)
        # el círculo, sus categorías y Dónde cuidarte abren su ventana en todo tamaño; A este mismo día se despliega en su tarjeta (pedido de Yeferson, 31 dic)
        x = e.js('''() => { go('analisis'); const sh = document.querySelector('#sheet'), abre = q => { closeSheet(); go('analisis'); const b = document.querySelector('#main ' + q); if (!b) return q === '.cui'; b.click(); return !sh.hidden && !LINEA; }, r = ['[data-circ=gasto]', '[data-circ=queda]', '.cui'].map(abre);
          abre('[data-circ=gasto]'); sh.querySelector('[data-cid]').click(); r.push(!sh.hidden && !!sh.querySelector('.stats3')); closeSheet(); pilaFuera(); closeSheet(); go('analisis'); const h = () => ['.mdia-k', '.cuidar', '.ritmo'].map(q => Math.round(document.querySelector('#main ' + q).getBoundingClientRect().height)).join(), h0 = h();
          document.querySelector('[data-mdia]').click(); r.push(sh.hidden && !!document.querySelector('.mdia-v'), !isDesk() || h() === h0); document.querySelector('[data-mdia]').click(); r.push(!document.querySelector('.mdia-v'), h() === h0); return r; }''')
        ok(all(x) and not e.errores, f'{ancho} px: el círculo y Dónde cuidarte abren su ventana, y A este mismo día se despliega', (x, e.errores))
        # un toque en el anillo lo activa para girar y otro lo suelta; el dibujo nunca abre nada (decisión de Yeferson, 31 dic). Con clics reales
        x = []; e.js("() => { closeSheet(); go('analisis'); window.scrollTo(0, 0); }"); e.p.wait_for_timeout(500)
        for k, r in (('gasto', .65), ('ingreso', .89), ('gasto', .65)):
            m = e.js('''() => { const s = document.querySelector('.circ-g svg'); s.scrollIntoView({ block:'center' }); const b = s.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.width / 2]; }''')
            for _ in range(2): e.p.mouse.click(m[0] - m[2] * r, m[1]); e.p.wait_for_timeout(500); x.append(e.js("() => [GIRO && GIRO.k, document.querySelector('#sheet').hidden]"))
        ok(x == [['gasto', True], [None, True], ['ingreso', True], [None, True], ['gasto', True], [None, True]] and not e.errores, f'{ancho} px: un toque activa el anillo, otro lo suelta y el dibujo no abre nada', (x, e.errores))
        x = e.js('''() => ['cuentas', 'personas'].map(v => { go(v); const n = S.transactions.length; deudaNuevaAplicar({ tipo:'guardo', persona:'Gente', amt:1000, acc:cuentasOrden().find(a => esPropia(a)).id, note:'Algo', date:iso(new Date()) }); render(); const l = [...document.querySelectorAll('#main .hello .tb-acc button')].map(b => b.textContent.trim()).join('|'), otros = document.querySelectorAll('#main [data-acomodar]').length; S.transactions.splice(n); save(); return l + otros; })''')
        ok([y.split('|')[-2:] for y in x] == [['Acomodar1'], ['Acomodar1']] or ancho == 1366 and [y.split('|')[-1] for y in x] == ['Acomodar1'] * 2, f'{ancho} px: junto al título va Acomodar; crear cuentas y personas solo se hace en Ajustes', x)
        if ancho >= 1200:
            x = e.js('''() => { const n = S.transactions.length, m = () => [...document.querySelectorAll('#perspila .tb-pc')].map(c => c.offsetHeight), r = []; for (const k of [2, 9]) { for (let i = 0; i < k; i++) for (const tipo of ['debo', 'guardo']) deudaNuevaAplicar({ tipo, persona:'Gente ' + k + i, amt:1000 + i, acc:tipo === 'debo' ? null : cuentasOrden().find(a => esPropia(a)).id, note:'Algo', date:iso(new Date()) });
              ui.pvt = ''; go('personas'); r.push(m()); document.querySelector('[data-pvt]').click(); const c = document.querySelector('.tb-pc-c'); r.push([...m(), c.scrollHeight <= c.clientHeight + 1]); } S.transactions.splice(n); save(); go('inicio'); return r; }''')
            ok(x[0] == x[2] and x[1][1:3] == x[0][1:] == x[3][1:3] and x[3][0] > x[1][0] > x[0][0] and x[1][3] and x[3][3] and not e.errores, f'{ancho} px: contraídas, las carpetas de Personas miden siempre lo mismo; abierta, crece solo esa', (x, e.errores))
        # movimiento temporal en Pendientes, con toques reales: no cambia saldos, no ofrece contarlo ya, cancelar no lo quita, y se aprueba, se modifica o se elimina
        p, foto, x = e.p, "() => JSON.stringify([S.transactions, balances()])", []; e.js("() => { closeSheet(); go('inicio'); window.scrollTo(0, 0); }"); f0 = e.js(foto); rica = e.js("() => { const b = balances(); return cuentasOrden().filter(a => esPropia(a) && !isCard(a)).sort((x, y) => b[y.id] - b[x.id])[0].id }"); cg = e.js("() => S.categories.find(c => c.type === 'gasto' && !c.hidden).id")
        def anota(t, v, k=''):
            p.click('#pend [data-apunte=""]'); p.fill('#ap-t', t); p.fill('#ap-v', v); p.select_option('#ap-c', rica); p.select_option('#ap-k', k)
            p.click('[data-apguarda]'); p.wait_for_timeout(400)
        def abre(t): e.js('() => { PEND_MAS = true; pendRepinta(); }'); p.locator('#pend .pfol-b', has_text=t).click(); p.wait_for_timeout(400)
        def va(k): p.click(f'[data-apva={k}]'); p.wait_for_timeout(400)
        n = "() => apuntes().map(x => x.src.t)"; p.click('#pend [data-apunte=""]'); p.click('[data-apguarda]'); x.append(bool(p.inner_text('#ap-err')) and not e.js(n)); p.click('#sheet [data-close]'); p.wait_for_timeout(400)
        anota('Almuerzo con Ana, me debe', '45000'); anota('Revisar el recargo', ''); x += [len(e.js(n)) == 2, e.js(foto) == f0, e.js("() => { openInbox(); return $('#sheet').hidden }")]
        abre('Almuerzo'); va('queda'); x.append(e.js("() => [F.type, F.amount, $('#f-note').value]") == ['gasto', 45000, 'Almuerzo con Ana, me debe']); p.click('#sheet [data-close]'); p.wait_for_timeout(400); x += [len(e.js(n)) == 2, e.js(foto) == f0]
        abre('Almuerzo'); va('cambia'); p.click('[data-aptipo=persona]'); p.select_option('#ap-p', 'Ana'); p.click('[data-apguarda]'); p.wait_for_timeout(400); x.append(e.js(foto) == f0 and p.locator('[data-apva]').count() == 3); va('queda'); x.append(e.js("() => [DN.tipo, DN.persona, DN.amt]") == ['preste', 'Ana', 45000]); p.click('[data-dngo]'); p.wait_for_timeout(400)
        x += [e.js(n) == ['Revisar el recargo'], e.js("() => S.transactions.some(t => t.persona === 'Ana' && t.amount === 45000 && t.note === 'Almuerzo con Ana, me debe')")]
        f1 = e.js(foto); e.js("go('inicio')"); abre('recargo'); va('quita'); x.append(len(e.js(n)) == 1); va('quita'); x += [e.js(n) == [], e.js(foto) == f1]
        sal = f"() => balances()['{rica}']"; s0 = e.js(sal); anota('Cena por definir', '30000', cg); x.append(e.js(sal) == s0); abre('Cena'); va('queda'); x += [e.js(sal) == s0 - 30000, e.js(n) == [], e.js("() => S.transactions.some(t => t.note === 'Cena por definir' && !t.pending)")]
        # un valor por confirmar (voz o registro) sí cuenta y se revisa en la misma ventana
        e.js("([a, c]) => { for (const q of ['Taxi', 'Bus']) S.transactions.push({ id:'pc' + q, type:'gasto', amount:20000, date:iso(new Date()), ts:Date.now(), accountId:a, categoryId:c, note:q + ' por confirmar', pending:true }); save(); render(); }", [rica, cg])
        abre('Taxi'); va('quita'); va('quita'); x.append(e.js(sal) == s0 - 50000); abre('Bus'); va('queda'); x.append(e.js(sal) == s0 - 50000 and not e.js("() => S.transactions.some(t => t.pending && t.note.startsWith('Bus'))"))
        # entre cuentas y con una persona: solo se anotan, y nada cambia hasta aprobarlos
        otra = e.js("(r) => cuentasOrden().find(a => esPropia(a) && !isCard(a) && a.id !== r).id", rica); f2 = e.js(foto); so = e.js(f"() => balances()['{otra}']"); s1 = e.js(sal)
        p.click('#pend [data-apunte=""]'); p.click('[data-aptipo=transferencia]'); p.fill('#ap-t', 'Pasar para el arriendo'); p.fill('#ap-v', '25000'); p.select_option('#ap-c', rica); p.select_option('#ap-a', rica); p.click('[data-apguarda]'); x.append('distintas' in p.inner_text('#ap-err') and p.locator('[data-apya]').count() == 0)
        p.select_option('#ap-a', otra); p.click('[data-apguarda]'); p.wait_for_timeout(400); x.append(e.js(foto) == f2); abre('arriendo'); va('queda'); x.append([e.js(sal), e.js(f"() => balances()['{otra}']"), e.js(n)] == [s1 - 25000, so + 25000, []])
        f3 = e.js(foto); p.click('#pend [data-apunte=""]'); p.click('[data-aptipo=persona]'); p.fill('#ap-t', 'Cuadrar el paseo'); p.select_option('#ap-q', 'debo'); p.select_option('#ap-p', 'Beto'); p.fill('#ap-v', '12000'); p.click('[data-apguarda]'); p.wait_for_timeout(400); x.append(e.js(foto) == f3)
        abre('paseo'); va('queda'); x.append(e.js('() => [DN.tipo, DN.persona, DN.amt, DN.note]') == ['debo', 'Beto', 12000, 'Cuadrar el paseo'] and len(e.js(n)) == 1); p.click('[data-dngo]'); p.wait_for_timeout(400); x.append(e.js(n) == [] and e.js("() => { DCACHE = null; return personasLista().find(p => p.name === 'Beto' || p.key === 'beto').debes }") == 12000); e.js("go('inicio')")
        ok(all(x) and len(x) == 26 and not e.errores, f'{ancho} px: un movimiento temporal solo se anota, y se aprueba, se modifica o se elimina sin dañar saldos', (x, e.errores))
        # miles cerrados: el primer toque corrige lo escrito y no guarda; lo que ya estaba con pesos sueltos no cambia si no se toca; pagar el total que se ve salda la deuda
        x = []; e.js("() => { closeSheet(); txForm(null, 'gasto'); }"); p.wait_for_timeout(400); q = e.js('() => S.transactions.length'); p.fill('#f-amt', '23799'); p.click('#sheet [type=submit]'); x.append((p.input_value('#f-amt'), e.js('() => S.transactions.length') == q)); p.fill('#f-amt', '1800'); p.keyboard.press('Tab'); x.append(p.input_value('#f-amt')); p.fill('#f-amt', '500'); p.keyboard.press('Tab'); x.append(p.input_value('#f-amt'))
        x.append(e.js("""() => { closeSheet(); const c = S.categories.find(c => c.type === 'gasto').id; S.transactions.push({ id:'viejo', type:'gasto', amount:23450, date:iso(new Date()), ts:Date.now(), accountId:'%s', categoryId:c, note:'Viejo' }); txForm(S.transactions.find(t => t.id === 'viejo')); const ve = $('#f-amt').value; $('#f-note').value = 'Otro'; submitForm(); const t = S.transactions.find(t => t.id === 'viejo'), r = [ve, t.amount, t.note]; S.transactions = S.transactions.filter(t => t.id !== 'viejo');
          deudaNuevaAplicar({ tipo:'debo', persona:'Zoe', amt:23450, note:'x' }); DCACHE = null; personaPagoAplicar('zoe', 'debes', 23000, '%s', null, 'x'); DCACHE = null; r.push(personasLista().find(p => p.key === 'zoe').debes, [1799, 1800, 1750, -2900, 799, 0, 24000].map(redondo), money(-1750)); closeSheet(); go('inicio'); return r; }""" % (rica, rica)))
        ok(x == [('23.000', True), '2.000', '', ['23.000', 23450, 'Otro', 0, [1000, 2000, 1000, -3000, 0, 0, 24000], '−$\u00a01.000']] and not e.errores, f'{ancho} px: los valores van en miles cerrados, sin tocar lo guardado', (x, e.errores))
        # las carpetas generales miden siempre lo mismo, haya poco o mucho al lado (pedido de Yeferson, 1 ene)
        x = e.js("""() => { const T = S.transactions.slice(), A = S.accounts.slice(), I = S.inbox, m = () => { const r = []; for (const [v, q] of [['inicio', '.view .tile'], ['cuentas', '#ctapila .tb-pc'], ['personas', '#perspila .tb-pc']]) { go(v); if (v === 'inicio') { PEND_MAS = true; pendRepinta(); } r.push([...document.querySelectorAll('#main ' + q)].map(c => c.offsetHeight + 'x' + c.offsetWidth).join()); } return r; }, antes = m();
          S.inbox = Array.from({ length:12 }, (_, i) => apunteFila('m' + i, { kind:'nota', t:'Temporal ' + i, monto:5000, date:iso(new Date()), ts:i })); for (let i = 0; i < 10; i++) { S.accounts.push({ id:'x' + i, name:'Cuenta ' + i, group:'Cuentas', order:90 + i }); deudaNuevaAplicar({ tipo:'debo', persona:'Gente ' + i, amt:1000, note:'x' }); } DCACHE = null; const luego = m(); S.transactions = T; S.accounts = A; S.inbox = I; DCACHE = null; go('inicio'); return [antes, luego]; }""")
        ok(x[0] == x[1] and all(x[0]) and not e.errores, f'{ancho} px: las carpetas generales de Inicio, Cuentas y Personas no cambian de tamaño', (x, e.errores))
        # las fechas: un toque abre la lista y dos seguidos vuelven al periodo actual
        x = []; p.wait_for_timeout(500); e.js("() => { ui.offset = -3; go('inicio'); window.scrollTo(0, 0); }"); m = p.locator('#plabel').bounding_box(); c = (m['x'] + m['width'] / 2, m['y'] + m['height'] / 2); est = "() => [ui.offset, !!document.getElementById('permenu')]"
        p.mouse.click(*c); x.append(e.js(est)); p.wait_for_timeout(600); p.mouse.click(*c); x.append(e.js(est)); p.wait_for_timeout(600); p.mouse.dblclick(*c); x.append(e.js(est)); p.wait_for_timeout(600); p.mouse.dblclick(*c); x.append(e.js(est))
        ok(x == [[-3, True], [-3, False], [0, False], [0, False]] and not e.errores, f'{ancho} px: dos toques en las fechas vuelven al periodo actual', (x, e.errores))
        # ningún texto se monta sobre otro ni se sale de su cuadro, con cifras grandes y nombres largos (pedido de Yeferson, 31 dic). Va de último porque llena los datos
        e.js(GRANDE); mal = []
        for v, q in [(v, '') for v in ('inicio', 'cuentas', 'personas', 'analisis', 'plan', 'ajustes')] + [('inicio', '[data-apunte]'), ('inicio', '[data-quita^=nt] .pfol-b'), ('inicio', '[data-mesver]'), ('analisis', '[data-circ=gasto]'), ('analisis', '[data-circ=queda]'), ('analisis', '.cui'), ('analisis', '[data-circ=gasto]>cat'), ('personas', '[data-persona]'), ('personas', '[data-pvt]'), ('cuentas', '[data-ctasver]'), ('cuentas', '[data-ctaver],[data-ctalado]')] + [('ajustes/cuentas', ''), ('ajustes/cuentas', '[data-accedit^=c],[data-accedit]:not([data-accedit=""])'), ('ajustes/cuentas', '[data-perad]:not([data-perad=""])'), ('ajustes/categorias', ''), ('ajustes/categorias', '[data-cated]'), ('ajustes/seguridad', '')]:
            e.js('''([v, q]) => { closeSheet(); pilaFuera(); closeSheet(); S.settings.pin = v === 'ajustes/seguridad' ? { salt:'a', hash:'b', iter:1 } : null; const [v0, sec] = v.split('/'); v = v0; go(v, sec); if (v === 'inicio') { PEND_MAS = true; pendRepinta(); } const [a, c] = q.split('>'); if (a) document.querySelector(a.split(',').map(x => '#main ' + x).join(','))?.click(); if (c) document.querySelector('#sheet [data-cid]').click(); }''', [v, q])
            e.p.wait_for_timeout(80); mal += [(v, q, y) for y in e.js(MONTADOS)]
        ok(not mal and not e.errores, f'{ancho} px: ningún texto se monta ni se sale, con cifras grandes', (mal[:8], e.errores))
    # Pendientes: quitar uno no toca los datos; ingresos fijos: rendimiento, sin duplicar, ida y vuelta de la nube y nunca como pago
    r = e.js("""() => { const h = new Date(), hoy = iso(h), a = cuentasOrden()[0].id, cg = S.categories.find(c => c.type === 'gasto').id, ci = S.categories.find(c => c.type === 'ingreso').id, ay = new Date(h); ay.setDate(h.getDate() - 1);
      S.bills = [{ id:'p1', name:'Pago de prueba', categoryId:cg, accountId:a, dueDay:h.getDate(), lead:0, estimate:98765432, cycles:{}, active:true, every:1, desde:hoy },
        { id:'i1', tipo:'ingreso', active:false, on:true, clase:'fijo', name:'Ingreso de prueba', categoryId:ci, accountId:a, dueDay:h.getDate(), lead:0, estimate:700000, cycles:{}, every:1, auto:true, desde:hoy }]; S.recurring = [];
      const n = S.transactions.length; runRecurring(); runRecurring(); const dos = S.transactions.length - n, tx = S.transactions.find(t => t.id.startsWith('if-i1-'));
      go('inicio'); const antes = document.querySelectorAll('#pend [data-quita]').length, av1 = pendAviso(hoy).some(x => x.n === 'Pago de prueba'), foto = JSON.stringify([S.transactions, S.bills]); const q0 = PBAN[0].q[0]; mandarAlFinal(q0); pendRepinta();
      const av2 = pendAviso(hoy).some(x => x.n === 'Pago de prueba');
      const s = snapshot(S), filas = [...s.bills.values()].map(x => JSON.parse(x)), R = {}; for (const t of TABLAS) R[t] = [...s[t].values()].map(x => JSON.parse(x)); const z = snapshot(fromRows(R));
      const g = { accountId:'solo', tasa:1, per:'mes', dueDay:1, every:1 }, T = S.transactions; S.transactions = [{ id:'x', type:'ingreso', amount:1e7, date:'2020-01-01', accountId:'solo' }]; const m = rendCalc(g, { k:2026 * 12 + 10, base:new Date(2026, 10, 1, 12) }); S.transactions = T;
      return { avisa:av1 && av2, fin:PBAN[PBAN.length - 1].q[0] === q0, dos, tipo:tx && tx.type, antes, luego:document.querySelectorAll('#pend [data-quita]').length, igual:foto === JSON.stringify([S.transactions, S.bills]), pausa:filas.find(b => b.id === 'i1').active, nube:[...s.bills].every(([k, v]) => canon(JSON.parse(v)) === canon(JSON.parse(z.bills.get(k)))), pagos:pagosFijos().length, m }; }""")
    ok(r['dos'] == 1 and r['tipo'] == 'ingreso' and r['pagos'] == 1 and r['pausa'] is False and r['nube'], 'un ingreso fijo se registra una vez, sube bien y no se confunde con un pago', r)
    ok(r['avisa'], 'la notificación de pagos pendientes sigue nombrando lo que se mandó al final', r)
    ok(r['antes'] >= 1 and r['luego'] == r['antes'] and r['fin'] and r['igual'], 'mandar un pendiente al final no lo quita ni cambia ningún dato', r); ok(r['m'] == 100000, 'rendimiento mensual: 1 % de 10 millones son 100.000', r['m'])
    # el comentario y la categoría de un ingreso fijo los decide la persona, también en un rendimiento; ninguno crea categorías (pedido del 1 ene)
    r = e.js("""() => { const hoy = iso(new Date()), l = S.categories.filter(c => c.type === 'ingreso' && !c.parentId), ci = l[0].id, c2 = l[1].id, a = cuentasOrden().find(x => esPropia(x) && !isCard(x) && balances()[x.id] > 1e6).id, nc = S.categories.length, pon = (q, v) => { $(q).value = v; }, B = S.bills, T = S.transactions.slice(), R = []; S.bills = []; go('plan');
      const crea = (clase, f) => { ingSheet(null); document.querySelector('[data-ingclase=' + clase + ']').click(); pon('#ing-fecha', hoy); f(); $('#ingf').requestSubmit(); return $('#ing-err') ? $('#ing-err').textContent : ''; }, ult = () => S.transactions.filter(t => t.auto === S.bills[S.bills.length - 1].id).map(t => [t.note, t.categoryId]);
      R.push(crea('rend', () => { pon('#ing-acc', a); pon('#ing-tasa', '20'); }), crea('rend', () => { pon('#ing-acc', a); pon('#ing-tasa', '20'); pon('#ing-nota', 'Mi ganancia'); })); closeSheet();
      crea('rend', () => { pon('#ing-acc', a); pon('#ing-tasa', '20'); pon('#ing-nota', 'Mi ganancia'); pon('#ing-cat', c2); document.querySelector('[data-ingauto="1"]').click(); }); R.push(ult()); const id = S.bills[0].id, z = cyclesLee(cyclesFila(S.bills[0])).nota;
      ingSheet(ingreso(id)); pon('#ing-nota', 'Otro texto'); pon('#ing-cat', ci); $('#ingf').requestSubmit(); R.push([S.bills[0].nota, S.bills[0].categoryId === ci, ult()[0][0], z]);
      crea('fijo', () => { pon('#ing-name', 'Sueldo de prueba'); pon('#ing-est', '900000'); pon('#ing-cat', ci); }); const g = S.bills[1]; ingSheet(ingreso(g.id)); R.push($('#ing-nota1').value); pon('#ing-nota1', 'Solo este'); pon('#ing-cat1', c2); document.querySelector('[data-ingllego]').click(); R.push(ult(), g.categoryId === ci, S.categories.length === nc);
      INT = { amt:{ [a]:5000 } }; intDraw(); pon('#int-nota', ''); document.querySelector('[data-intgo]').click(); R.push($('#int-err').textContent); pon('#int-nota', 'Del banco'); pon('#int-cat', c2); document.querySelector('[data-intgo]').click(); const t = S.transactions.find(t => t.src === 'intereses' && t.note === 'Del banco'); R.push(!!t && t.categoryId === c2, S.categories.length === nc);
      S.bills = B; S.transactions = T; DCACHE = null; go('inicio'); return [JSON.parse(JSON.stringify(R).replaceAll(c2, 'C2').replaceAll(ci, 'C1'))]; }""")[0]
    ok(r == ['Escribe el comentario con que va a quedar.', 'Elige una categoría.', [['Mi ganancia', 'C2']], ['Otro texto', True, 'Mi ganancia', 'Mi ganancia'], 'Sueldo de prueba', [['Solo este', 'C2']], True, True, 'Escribe el comentario.', True, True] and not e.errores, 'el comentario y la categoría de un ingreso fijo los decide la persona', (r, e.errores))
    # Plan: apagarlo no toca nada y un plan de los de antes se lee y se edita sin perder lo demás. Dictado: varios movimientos de una vez
    r = e.js("""() => { const cs = S.categories.filter(c => c.type === 'gasto' && !c.parentId), a = cuentasOrden()[0].id; S.plans = []; S.budgets = { [cs[0].id]:100000 }; const p = period(0), uno = planFor(p).items.length, foto = JSON.stringify([S.budgets, S.transactions]);
      const on = v => avGuardar(c => { c.plan = v; }); on(false); const off = planFor(p) === null && foto === JSON.stringify([S.budgets, S.transactions]); on(true);
      S.plans = [{ id:'v', name:'Plan', income:5, start:'2020-01-01', from:a, surplus:null, items:[{ id:'x', name:'Comida', amount:70000, cls:'Esenciales', cats:[cs[0].id, cs[1].id], acc:a }, { id:'y', name:'Ahorro', amount:9, cls:'Ahorro', cats:[], acc:a }] }];
      const viejo = planFor(p).items.map(i => i.amount); presPoner('x', 80000); presPoner(cs[2].id, 5000); const it = S.plans[0].items.map(i => i.amount), pres = JSON.stringify(S.budgets) === JSON.stringify({ [cs[0].id]:100000 }); S.plans = []; S.budgets = {};
      const lee = t => { const r = personaParse(numerosDichos(t)); return r.items.concat(r.resto ? localParse(r.resto) : []).map(i => (i.pt || i.type) + ' ' + i.amount); };
      return { uno, off, viejo, it, pres, voz:[lee('María me dejó cincuenta mil en Efectivo y treinta mil en ' + accById(a).name), lee('gasto almuerzo 20 mil taxi 10 mil'), lee('almuerzo, 20 mil, me pagaron 90 mil, mercado, 50 mil')] }; }""")
    ok(r['uno'] == 1 and r['off'] and r['viejo'] == [70000] and r['it'] == [80000, 9, 5000] and r['pres'], 'apagar el plan no cambia nada y uno de los de antes se edita sin perder lo demás', r)
    # Tu presupuesto: ninguna categoría pasa de lo que queda por repartir, lo que ya estaba por encima no se recorta solo y sin ingreso no hay límite
    u = e.js("""() => { const cs = S.categories.filter(c => c.type === 'gasto' && !c.parentId).slice(0, 3).map(c => c.id), pon = (k, v) => { PRSE = null; presCambia(k, v); return presValor(k); }; S.plans = []; S.budgets = { [cs[0]]:500000 };
      const antes = JSON.stringify(S.transactions), libre = pon(cs[1], 700000); mesPoner(1000000, 800000); const pasado = presTotal(), baja = pon(cs[1], 200000), sube = pon(cs[1], 900000), nada = pon(cs[2], 50000); pon('_i', 2000000); const { i, g } = mesPlan(), m = { i, g }; pon('_g', 9e6);
      return { libre, pasado, baja, sube, nada, m, g:mesPlan().g, igual:antes === JSON.stringify(S.transactions) }; }""")
    ok(u == {'libre': 700000, 'pasado': 1200000, 'baja': 200000, 'sube': 300000, 'nada': 0, 'm': {'i': 2000000, 'g': 1600000}, 'g': 2000000, 'igual': True}, 'el presupuesto por categoría no pasa de lo que es para gastar', u)
    # Ahorro y excedente: siempre suman el ingreso, lo extra se reparte según la regla y solo cambia ese periodo
    u = e.js("""() => { const cs = S.categories.filter(c => c.type === 'gasto' && !c.parentId), ac = cuentasOrden().filter(esPropia).map(a => a.id), p = period(0), tx = S.transactions; S.plans = []; S.budgets = { [cs[0].id]:400000 };
      S.settings.avisos = { ...S.settings.avisos, mes:{ i:1000000, g:800000, a:{ [ac[0]]:150000 } } }; PRSE = null; presCambia('_g', 900000); const tope = mesPlan().g; mesPoner(1000000, 800000);
      S.transactions = tx.filter(t => !(t.type === 'ingreso' && inP(t, p))).concat([{ id:'zz', type:'ingreso', amount:1500000, date:p.s, ts:1, accountId:ac[0], categoryId:S.categories.find(c => c.type === 'ingreso').id, note:'x' }]);
      const f = r => { mesGuarda({ r }); const R = mesReal(p); return [R.g, R.ahorro, R.e, R.i, planFor(p).items[0].amount, presValor(cs[0].id)]; }, out = { tope, e:f('e'), a:f('a'), p:f('p') };
      S.transactions = tx; const { mes, ...av } = S.settings.avisos; S.settings.avisos = av; return out; }""")
    ok(u == {'tope': 850000, 'e': [800000, 150000, 550000, 1500000, 400000, 400000], 'a': [800000, 650000, 50000, 1500000, 400000, 400000], 'p': [1200000, 225000, 75000, 1500000, 600000, 400000]}, 'gasto, ahorro y excedente suman lo que entró, también con ingreso extra', u)
    ok(r['voz'] == [['guardo 50000', 'guardo 30000'], ['gasto 20000', 'gasto 10000'], ['gasto 20000', 'ingreso 90000', 'gasto 50000']], 'el dictado separa varios movimientos', r['voz'])
    # plata de otros: pasarla entre cuentas propias nunca pregunta y sigue siendo suya; gastarla, toda o en parte, sí
    r = e.js("""() => { const foto = JSON.stringify([S.transactions, S.accounts]), h = iso(new Date()), cg = S.categories.find(c => c.type === 'gasto').id, tx = (o, i) => ({ id:'dq' + i, date:h, ts:Date.now() + i, note:'n', ...o });
      for (const n of ['A1', 'A2']) S.accounts.push({ id:n, name:n, group:'Cuentas', order:90 }); S.transactions = []; DCACHE = null; S.transactions.push(tx({ type:'ingreso', amount:20000, accountId:'A1', categoryId:S.categories.find(c => c.type === 'ingreso').id }, 1)); deudaNuevaAplicar({ tipo:'guardo', persona:'Prueba', amt:100000, acc:'A1', note:'x', date:h });
      const hace = t => { let ok = false; conReglas(() => { S.transactions.push({ ...t }); }, () => { ok = true; }); const q = !!DQ; duenoCerrar(); return [ok, q]; };
      const mueve = hace(tx({ type:'transferencia', amount:70000, accountId:'A1', toAccountId:'A2' }, 5)); DCACHE = null; const p = [...ajenaPersonas().values()][0], donde = [p.acc.A1, p.acc.A2, p.usado], gasta = hace(tx({ type:'gasto', amount:60000, accountId:'A2', categoryId:cg }, 9));
      const [t, a] = JSON.parse(foto); S.transactions = t; S.accounts = a; DCACHE = null; return { mueve, donde, gasta }; }""")
    ok(r['mueve'] == [True, False] and r['donde'] == [50000, 50000, 0] and r['gasta'] == [False, True], 'pasar plata de otro entre cuentas no pregunta; gastarla sí', r)
    r = e.js('() => { const r = cuentasReparto(); return [r.total, r.disp + r.otros + r.apartado + r.debe] }'); ok(r[0] == r[1], 'en tus cuentas = disponible + de otros + apartado + por pagar', r)
    # eliminar una cuenta con historial la deja inactiva: no cambia movimientos, sale de listas y totales, lo fijo no sigue entrando a ella y se puede volver a activar (pedido del 2 ene)
    r = e.js("""() => { const F = JSON.stringify([S.transactions, S.accounts, S.bills, S.recurring, S.settings]), r = {}, h = iso(new Date()), ay = iso(new Date(Date.now() - 864e5 * 70)), cg = S.categories.find(c => c.type === 'gasto').id;
      S.accounts.push({ id:'Z', name:'Zeta', group:'Cuentas', order:90 }, { id:'Z1', name:'Parte', group:'Cuentas', order:91, parentAcc:'Z' }, { id:'Y', name:'Vacía', group:'Cuentas', order:92 }); const o = cuentasOrden()[0].id;
      S.transactions.push({ id:'z1', type:'ingreso', amount:500000, date:ay, ts:1, accountId:'Z', categoryId:S.categories.find(c => c.type === 'ingreso').id, note:'x' }, { id:'z2', type:'transferencia', amount:500000, date:h, ts:2, accountId:'Z', toAccountId:o, note:'x' });
      S.bills = [{ id:'zb', name:'Arriendo', categoryId:cg, accountId:'Z', dueDay:1, lead:0, estimate:9000, cycles:{}, active:true, every:1, auto:true, desde:h }]; S.recurring = []; sortTx(S); DCACHE = null;
      const ult = S.transactions.find(t => t.id === 'z2'), deja = (v, a) => { ult.amount = v; if (a) ult.accountId = a; DCACHE = null; go('ajustes', 'cuentas'); accEditSheet('Z'); const r = [!!document.querySelector('[data-aedel]'), $('#sheet').textContent.includes('debe quedar en $ 0')]; closeSheet(); return r; };
      r.plata = [deja(400000), deja(600000), deja(500000)]; S.transactions.push({ id:'z3', type:'transferencia', amount:3000, date:h, ts:3, accountId:o, toAccountId:'Z1', note:'x' }); r.plata.push(deja(500000)); S.transactions = S.transactions.filter(t => t.id !== 'z3'); DCACHE = null;
      const tx = JSON.stringify(S.transactions), pat = JSON.stringify(patrimonioDatos().v), tot = cuentasReparto().total; r.queda = cuentaRetirar('Z'); r.vacia = cuentaRetirar('Y'); DCACHE = null;
      r.tx = tx === JSON.stringify(S.transactions); r.pat = pat === JSON.stringify(patrimonioDatos().v); r.tot = tot === cuentasReparto().total; r.cuentas = [!!accById('Z').hidden, !!accById('Z1'), !!accById('Y')]; r.fijo = [S.bills[0].auto, S.bills[0].accountId !== 'Z']; r.nombre = accShort('Z');
      r.lista = !accOptions('').includes('Zeta') && accOptions('Z').includes('Zeta (inactiva)'); go('ajustes', 'cuentas'); document.querySelector('#main [data-accedit="Z"]').click(); document.querySelector('[data-aevuelve]').click(); r.vuelve = !accById('Z').hidden && cuentasOrden().some(a => a.id === 'Z');
      S.accounts.push({ id:'T', name:'Tarje', group:'Tarjetas', order:95, card:{ pocket:'Z' } }); r.tarjeta = !!cuentaTarjeta('Z'); closeSheet(); [S.transactions, S.accounts, S.bills, S.recurring, S.settings] = JSON.parse(F); DCACHE = null; save(); return r; }""")
    ok(r == {'plata': [[False, True], [False, True], [True, False], [False, True]], 'queda': True, 'vacia': False, 'tx': True, 'pat': True, 'tot': True, 'cuentas': [True, False, False], 'fijo': [False, True], 'nombre': 'Zeta (inactiva)', 'lista': True, 'vuelve': True, 'tarjeta': True}, 'una cuenta eliminada queda inactiva con su historial y se puede volver a activar', r)
    # las personas se crean, se cambian de nombre y se eliminan solo en Ajustes; lo demás elige entre las que existen
    r = e.js("""() => { const F = JSON.stringify([S.transactions, S.inbox]), r = {}, toca = q => document.querySelector(q).click(), h = iso(new Date()), pon = n => { go('ajustes', 'cuentas'); toca('#main [data-perad=""]'); $('#pe-n').value = n; toca('[data-pergo]'); };
      pon('Ñoño Pérez'); const f = personaFicha('nono perez'); r.crea = [!!f, personaExiste('ñoño perez'), !marcaVieja(f)]; marcar(['fin:prueba']); r.sigue = personaExiste('Ñoño Pérez'); pon('ñoño pérez'); r.doble = $('#pe-err').textContent; closeSheet();
      const R = {}, s0 = snapshot(S); for (const t of TABLAS) R[t] = [...s0[t].values()].map(x => JSON.parse(x)); r.nube = fromRows(R).inbox.some(x => x.src.per === 'nono perez' && x.src.v === 'Ñoño Pérez');
      go('personas'); r.sale = !!document.querySelector('#main [data-persona="nono perez"]'); deudaNuevaAplicar({ tipo:'debo', persona:'nono perez', amt:5000, note:'Mi nota de Ñoño Pérez', date:h }); DCACHE = null; personaEditSheet('nono perez'); r.pendiente = !document.querySelector('[data-perdel]');
      $('#pe-n').value = 'Toño'; toca('[data-pergo]'); DCACHE = null; const t = S.transactions.find(x => x.note === 'Mi nota de Ñoño Pérez'); r.cambia = [t.persona, personaExiste('nono perez'), personasLista().find(p => p.key === 'tono').debes];
      personaPagoAplicar('tono', 'debes', 5000, cuentasOrden().find(a => esPropia(a)).id, h, 'x'); DCACHE = null; personaEditSheet('tono'); toca('[data-perdel]'); toca('[data-perdel]'); r.fuera = [personasLista().find(p => p.key === 'tono').off, personasActivas().some(p => p.key === 'tono'), S.transactions.includes(t)];
      go('personas'); r.noSale = !document.querySelector('#main [data-persona=tono]'); personaEditSheet('tono'); toca('[data-pervuelve]'); r.vuelve = personasActivas().some(p => p.key === 'tono');
      SM = { items:[{ type:'persona', pt:'debo', persona:'Nadie Conocido', amount:5000, date:h, note:'x', accountId:null }], origin:'texto' }; drawReview(); r.voz = !!document.querySelector('#sheet .dup') && $('#sheet [data-f=persona]').value === ''; SM = null; closeSheet();
      [S.transactions, S.inbox] = JSON.parse(F); DCACHE = null; save(); return r; }""")
    ok(r == {'crea': [True, True, True], 'sigue': True, 'doble': 'Ya tienes a Ñoño Pérez.', 'nube': True, 'sale': True, 'pendiente': True, 'cambia': ['Toño', False, 5000], 'fuera': [True, False, True], 'noSale': True, 'vuelve': True, 'voz': True}, 'las personas se crean, se cambian de nombre y se eliminan en Ajustes, sin perder historial', r)
    # una categoría usada solo se elimina pasando todo a otra de su mismo tipo; ya no se ocultan
    r = e.js("""() => { const F = JSON.stringify([S.transactions, S.categories, S.budgets, S.inbox]), r = []; for (const tipo of ['gasto', 'ingreso']) { const a = { id:'K1' + tipo, name:'Vieja ' + tipo, emoji:'•', type:tipo, order:900 }, b = { id:'K2' + tipo, name:'Otra ' + tipo, emoji:'•', type:tipo, order:901 }; S.categories.push(a, b); S.transactions.push({ id:'k' + tipo, type:tipo, amount:7000, date:iso(new Date()), ts:1, accountId:cuentasOrden()[0].id, categoryId:a.id, note:'x' }); S.inbox.push(apunteFila('kn' + tipo, { kind:'nota', t:'x', tipo, monto:1000, cat:a.id, date:iso(new Date()), ts:1 }));
        closeSheet(); catForm(a); r.push(!document.querySelector('#sheet [data-cathide],#sheet [data-catdel]'), [...$('#c-unir').options].every(o => !o.value || cat(o.value).type === tipo)); $('#c-unir').value = b.id; const q = '#sheet [data-catunir]'; document.querySelector(q).click(); r.push(!!cat(a.id)); document.querySelector(q).click(); r.push(!cat(a.id), S.transactions.find(t => t.id === 'k' + tipo).categoryId === b.id, S.inbox.find(x => x.rowId === 'kn' + tipo).src.cat === b.id); }
      closeSheet(); [S.transactions, S.categories, S.budgets, S.inbox] = JSON.parse(F); DCACHE = null; save(); return r; }""")
    ok(len(r) == 12 and all(r), 'eliminar una categoría usada pasa todo a otra del mismo tipo, en gastos e ingresos', r)
    # los cuatro datos del calendario salen siempre: sin gastos, con uno solo, en un periodo cerrado y en uno que no ha empezado
    r = e.js("""() => { const tx = S.transactions, o = ui.offset, de = k => { ui.offset = k; DCACHE = null; const d = document.createElement('div'); d.innerHTML = chartCalendario(period(k)); return [...d.querySelectorAll('.cdatos div')].map(x => [...x.children].map(y => y.textContent.replace(/\\s/g, ' '))); };
      const p = period(0), n = todayIdx(p) + 1, N = daysIn(p), g = (id, k, amount) => ({ id, type:'gasto', amount, date:period(k).s, ts:1, accountId:cuentasOrden().filter(esPropia)[0].id, categoryId:S.categories.find(c => c.type === 'gasto').id, note:'x' });
      S.transactions = [g('v', -1, 50000)]; const nada = de(0), cerrado = de(-1), futuro = de(1); S.transactions = [g('v', -1, 50000), g('h', 0, 23900)]; const uno = de(0);
      S.transactions = tx; ui.offset = o; DCACHE = null; return { nada, cerrado, futuro, uno, n, N, pct:Math.round(n / N * 100) + '%' }; }""")
    av = ['Avance', r['pct'], f"día {r['n']} de {r['N']}"]; dias = lambda n: f"{n} {'día' if n == 1 else 'días'}"
    ok(r['nada'] == [['Un día normal', '$ 0', 'sin gastos'], ['Gastas más los', '-', 'sin gastos'], ['Sin gastos', dias(r['n']), 'del periodo'], av]
       and r['uno'][0][1:] == ['$ 24.000', 'es lo usual'] and r['uno'][1][1] != '-' and r['uno'][2][1] == dias(r['n'] - 1) and r['uno'][3] == av
       and r['cerrado'][0][1] == '$ 50.000' and r['cerrado'][3] == ['Avance', '100%', 'periodo cerrado'] and r['futuro'][3] == ['Avance', '0%', 'no ha empezado'], 'el calendario dice siempre sus cuatro datos y el avance del periodo', r)
    pct = lambda t: float(re.sub(r'[^\d.]', '', t) or 0); mal = []
    for i, s in ((1000000, 650000), (1000000, 1650000), (60000, 149900), (1000000, 1000000), (300000, 290000), (1000000, 0)):
        c = e.js(CIRCULO, [i, s]); ent, sal, falta = map(pct, c['l']); dib = lambda l, k: l[k] if len(l) > k else 0
        # el corte entre tramos se come hasta 1 punto por tramo
        if s <= i: bien = ent == 100 and sal + falta == 100 and abs(dib(c['sal'], 0) - (sal or 100)) < 2
        else: bien = sal == 100 and ent + falta == 100 and abs(dib(c['ent'], 0) - ent) < 2 and abs(dib(c['ent'], 1) - falta) < 2
        if not bien or any(abs(a - b) > 1 for a, b in c['cats']): mal.append((i, s, c))
    ok(not mal, 'el círculo ocupa justo los porcentajes que dice, y cada categoría también', mal[:1])

    j = lambda l, k='gasto': e.js("([l, k]) => aroJuntar(l.map((v, i) => ['c' + i, v]), l.reduce((s, v) => s + v, 0), k).map(x => (x[0] === '*' ? 'Otras ' : '') + x[1])", [l, k])
    casos = [(j([50, 20, 15, 8, 7]), [50, 20, 15], 15), (j([26, 20, 15, 12, 11, 10, 6]), [26, 20, 15, 12, 11], 16), (j([60, 35, 5]), [60, 35, 5], 0), (j([9] * 8 + [8, 8, 8, 4]), [9, 9, 9], 73),
             (j([90, 6, 4], 'ingreso'), [90, 6, 4], 0), (j([80, 9, 5, 4, 2], 'ingreso'), [80, 9, 5, 4, 2], 0), (j([75, 9, 5, 5, 4, 2], 'ingreso'), [75], 25), (j([25, 20, 20, 20, 15]), [25, 20, 20, 20, 15], 0), (j([100]), [100], 0)]
    mal = [(a, b, o) for a, b, o in casos if a != [str(x) for x in b] + ([f'Otras {o}'] if o else [])]
    ok(not mal, 'el círculo junta en Otras lo que no llega al 10%, con máximo 5 aparte', mal)


if __name__ == '__main__':
    puerto = servir()
    with sync_playwright() as pw:
        nav = pw.chromium.launch(args=['--host-resolver-rules=MAP *.supabase.co 127.0.0.1'])  # ni por error se llega a la base de verdad
        for f in (sincronizacion, cuidados, avisos, lambda n, p: azar(n, p, int(os.environ.get('RONDAS', 12))), pantallas):
            try: f(nav, puerto)
            except Exception as x: ok(False, getattr(f, '__name__', '') + ' se detuvo', str(x).replace('\n', ' '))
        nav.close()
    print('\nTodo bien' if not fallas else f'\n{len(fallas)} fallas'); sys.exit(1 if fallas else 0)
