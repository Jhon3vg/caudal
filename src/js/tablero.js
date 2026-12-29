/* ---------- Tablero: las pantallas en computador ----------
   Acomodo del Caudal original con el contenido, el orden y los colores del celular (pedido de Yeferson, 28 dic): título con sus
   acciones, las cifras en carpetas (tbTile) y filas de tarjetas de igual alto (tbFila). Sin repetir información ni recargar. Lo que no cabe en una tarjeta queda tras
   "Ver más" (tbAjustar): ninguna crece más que sus vecinas ni se desliza por dentro. Aquí solo se organiza: los cálculos y las
   gráficas son los del celular. Las usa render() cuando isDesk(). Una tarjeta nueva entra en una fila, nunca suelta. */
const tbCab = (titulo, sub, acciones) => '<div class="hello con"><div><h1>' + titulo + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (acciones ? '<div class="tb-acc">' + acciones + '</div>' : '') + '</div>';
/* cifra clave en su carpeta: nombre, valor y una línea de contexto; con attrs se puede tocar */
function tbTile(color, nombre, valor, sub, attrs){
  const tag = attrs ? 'button' : 'div';
  return '<' + tag + (attrs ? ' type="button" ' + attrs : '') + ' class="folder tile c-' + color + '"><span class="fn">' + nombre + '</span><b class="num">' + valor + '</b><span class="fn num">' + (sub || '&nbsp;') + '</span>' + (attrs ? '<span class="tgo">' + CHEV + '</span>' : '') + '</' + tag + '>';
}
const tbTiles = l => '<div class="tiles tb-k">' + l.join('') + '</div>';
/* las vacías no ocupan lugar. cls: 'dos-uno' (la primera al doble), 'libre' (el alto de la más alta) o el nombre de un alto fijo */
const tbFila = (l, cls) => { l = l.filter(Boolean); return l.length ? '<div class="tb-f n' + l.length + (cls ? ' ' + cls : '') + '">' + l.join('') + '</div>' : ''; };
const tbVs = (v, antes) => { if (!antes) return ''; const d = Math.round((v - antes) / antes * 100); return d ? Math.abs(d) + '% ' + (d > 0 ? 'más' : 'menos') + ' que el anterior' : 'igual que el anterior'; };
/* un rubro o presupuesto en una fila: nombre, lo que queda, la barra y el porcentaje */
const tbRubro = (e, attrs) => '<button type="button" class="tb-r" ' + attrs + '><span class="ico sm" aria-hidden="true">' + esc(e.ico) + '</span><span class="nm">' + esc(e.nombre) + '</span><span class="am num ' + e.cls + '">' + e.msg + '</span>' +
  '<span class="tb-rb"><span class="btrack"><span class="fill ' + (e.cls === 'pos' ? '' : e.cls) + '" style="width:' + Math.min(100, e.s / (e.b || 1) * 100).toFixed(1) + '%"></span></span><span class="num">' + (e.b ? Math.round(e.s / e.b * 100) : 0) + '%</span></span></button>';

/* ----- Inicio: lo mismo del celular; los movimientos a la izquierda y lo que hay por pagar al lado ----- */
function tbInicio(p){
  const m = mesDatos(p), anota = '<div class="busca" data-tono="asistente"><button type="button" class="busca-t" data-smart="texto">' + SPARK + '<span>Anota un movimiento…</span></button><button type="button" class="busca-f" data-smart="voz" aria-label="Registrar por voz">' + MIC + '</button></div>';
  return tbCab('Inicio', 'Solo tu plata', anota) + offlineBanner() + installBanner() + (S.demo ? demoBanner() : '') +
    tbTiles([tbTile('rojo', 'Salió', money(m.exp), tbVs(m.exp, m.antes.exp), 'data-mesver="gasto"'), tbTile('blanco', 'Entró', money(m.inc), tbVs(m.inc, m.antes.inc), 'data-mesver="ingreso"'),
      tbTile(m.queda < 0 ? 'falta' : 'gris', m.queda < 0 ? (m.inc ? 'Gastaste de más' : 'Gastado sin ingresos') : m.actual ? 'Te queda' : 'Te quedó', money(Math.abs(m.queda)), m.actual ? 'día ' + (m.ti + 1) + ' de ' + m.N : 'periodo cerrado', 'data-mesver="queda"')]) +
    tbFila([pasosCard()], 'libre') + tbFila([semanalCard()], 'libre') + tbFila([inboxCard(), pendingCard(), movesCard()], 'libre') + (iaBanner() || diaPagoBanner() || interesesBanner() || cuadreReminder() || aiNudges()) +
    tbFila([movsDesk(p, S.transactions.filter(t => inP(t, p) && !hiddenTx(t))), tbPorPagar()], 'dos-uno movs');
}
/* los recibos completos (en el celular están tras Ver todos) y los próximos pagos fijos */
function tbPorPagar(){
  const l = billList(), h = (l.length ? '<div>' + l.filter(x => !billDone(x.b, x.c)).concat(l.filter(x => billDone(x.b, x.c))).map(x => billRow(x.b, x.c)).join('') + '</div>' : ''), u = upcomingCard();
  return !l.length ? u : '<section class="card" data-tono="avisos"><div class="card-h"><h2>Servicios</h2><button type="button" class="pill" data-billall>Ver todos</button></div>' + h + (u ? '<div class="tb-js">' + u + '</div>' : '') + '</section>';
}

/* ----- Análisis: Periodo lleva lo del celular en su orden; lo que compara varios meses va en Últimos 12 meses ----- */
const TB_AN = { periodo:['Periodo', tbPeriodo], historia:['Últimos 12 meses', tbHistoria], movs:['Movimientos', () => tbFila([xExplorer()], 'libre')] };
const tbVista = () => TB_AN[ui.anv] ? ui.anv : 'periodo';
function tbAnalisis(p){
  if (!hayGastos()) return vAnalisis(p);
  return tbCab('Análisis') + TB_AN[tbVista()][1](p);
}
/* las tres vistas van en la cabecera, junto al periodo, para cambiar en cualquier punto de la página */
function tbPestanas(){
  const el = $('#antabs'); if (!el) return;
  el.innerHTML = isDesk() && ui.view === 'analisis' && hayGastos() ? Object.entries(TB_AN).map(([k, x]) => '<button type="button" class="pill" data-anv="' + k + '" aria-pressed="' + (k === tbVista()) + '">' + x[0] + '</button>').join('') : '';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-anv]'); if (!b) return; ui.anv = b.dataset.anv; go('analisis'); });
function tbPeriodo(p){
  return tbFila([mesCirculo(p), chartRitmo(p)], 'uno-dos libre') + tbFila([mismoDiaCard(p), cuidarCard(p, 4)], 'tres-dos libre') + (planFor(p) ? '' : tbFila([chartPresupuestos(p)], 'libre')) +
    tbFila([chartCalendario(p), diasCaros(p)], 'dias');
}
function tbHistoria(){ return tbFila([patrimonioCard()], 'libre') + tbFila([quedaCard()], 'libre') + tbFila([xWorth()], 'libre') + tbFila([xMonthly()], 'libre'); }
/* cuánto queda cada periodo: a la izquierda las cifras y a la derecha la gráfica, como el patrimonio */
function quedaCard(){
  const ps = xPeriodos(), hoy = iso(new Date()), l = ps.filter(q => q.e < hoy).map(q => { const t = totalsTuyo(q); return { q, v:t.inc - t.exp, inc:t.inc }; }).filter(x => x.inc > 0);
  if (!ps.length) return '';
  const mejor = l.reduce((a, x) => !a || x.v > a.v ? x : a, null), peor = l.reduce((a, x) => !a || x.v < a.v ? x : a, null), prom = l.length ? l.reduce((s, x) => s + x.v, 0) / l.length : 0;
  const c = (t, v, sub, f) => tbCifra(t, (f || money)(v, true), sub, v < 0 ? 'warn' : '');
  return '<section class="card"><div class="card-h"><h2>Cuánto te queda cada mes</h2><span class="aside">lo que entró menos lo que gastaste</span></div><div class="tb-g"><div class="tb-c">' +
    (l.length ? c(prom < 0 ? 'Te falta al mes' : 'Te queda al mes', prom, 'promedio de ' + plural(l.length, 'periodo cerrado', 'periodos cerrados'), aprox) + c('El mejor', mejor.v, MESL[mejor.q.end.getMonth()]) + c('El más ajustado', peor.v, MESL[peor.q.end.getMonth()]) : tbCifra('Promedio', '–', 'aún sin periodos cerrados')) +
    '</div><div class="chart" data-kind="cols" data-gr="cols">' + periodosSvg(ps, GR.cols.W, GR.cols.H).svg + '</div></div></section>';
}
const tbCifra = (n, v, sub, cls) => '<div><span>' + n + '</span><b class="num' + (cls ? ' ' + cls : '') + '">' + v + '</b><small>' + sub + '</small></div>';

/* ----- Cuentas: los totales y la pila de carpetas. Al entrar todas están guardadas y al lado va cómo se
   reparte la plata; al tocar una, ese lugar lo toma la cuenta, en su mismo color. La pila no cambia de tamaño ----- */
function tbCuentas(){
  const r = cuentasReparto(), aparte = r.apartado + Math.max(0, r.debe);
  return tbCab('Cuentas', '', (aiOn() ? '<button type="button" class="pill" data-foto>Cuadrar con captura</button>' : '') + (ajenaTotales().suya ? '<button type="button" class="pill" data-acomodar="">Acomodar la plata</button>' : '') + '<button type="button" class="pill" aria-pressed="true" data-newacc>+ Nueva cuenta</button>') +
    tbTiles([tbTile('rojo', 'En tus cuentas', signo(r.total), aparte > 0 ? money(aparte) + ' ' + [r.apartado ? 'apartado' : '', r.debe > 0 ? 'por pagar' : ''].filter(Boolean).join(' y ') : plural(r.tops.length, 'cuenta activa', 'cuentas activas'), 'data-ctasver="total"'),
      tbTile('gris', 'De otras personas', money(r.otros), r.otros ? 'está en tus cuentas' : 'no guardas plata de nadie', 'data-persver="cuentas"'), tbTile('blanco', 'Disponible tuyo', signo(r.disp), r.disp === r.total ? 'todo es tuyo' : 'lo que puedes usar', 'data-ctasver="disp"')]) +
    (r.tops.length ? '<div class="tb-cc"><div class="tb-pila">' + r.tops.map((a, i) => { const x = tuyoYAjeno(r.b, r.aj, a, true);
        return '<button type="button" class="folder tb-cta" style="--i:' + i % 2 + '" data-ctalado="' + esc(a.id) + '" aria-expanded="' + (a.id === ctaVista(r)) + '"><span class="ctan" title="' + esc(a.name) + '">' + esc(a.name) + '</span><b class="num' + (x.tot < 0 ? ' neg' : '') + '">' + signo(x.tot) + '</b></button>'; }).join('') + '</div><section class="' + ctaClase() + '" id="ctapanel">' + (ctaVista(r) ? ctaPanel(ctaVista(r), r) : ctaReparto(r)) + '</section></div>'
      : '<section class="card"><p class="insight">Aún no tienes cuentas. Agrega dónde guardas tu plata: efectivo, Nequi, tu banco…</p></section>') +
    tbFila([cardSummary()], 'tarjetas libre');
}
/* la cuenta abierta; '' si están todas guardadas (go la limpia al entrar) */
const ctaVista = r => r.tops.some(a => a.id === ui.ctd) ? ui.ctd : '';
const ctaClase = () => ui.ctd ? 'folder front c-blanco tb-panel' : 'card tb-panel';
/* sin ninguna abierta: qué parte de la plata está en cada cuenta y cuánto se movió este periodo. No repite los saldos */
function ctaReparto(r){
  const p = period(0), l = r.tops.map(a => ({ a, v:tuyoYAjeno(r.b, r.aj, a, true).tot, mv:mvCuenta([a.id].concat(subsDe(a.id).map(s => s.id)), p) })).sort((x, y) => y.v - x.v), suma = l.reduce((s, x) => s + Math.max(0, x.v), 0);
  return '<div class="card-h"><h2>Dónde está la plata</h2><span class="aside">se movió este periodo</span></div><div class="tb-reps">' + l.map(({ a, v, mv }) => { const pc = suma ? Math.max(0, v) / suma * 100 : 0;
    return '<button type="button" class="tb-rep" data-ctalado="' + esc(a.id) + '"><span class="nm">' + esc(a.name) + '</span><b class="num">' + (v < 0 ? 'en negativo' : pc > 0 && pc < 1 ? '< 1%' : Math.round(pc) + '%') + '</b><span class="btrack">' + (pc ? '<span class="fill" style="width:' + pc.toFixed(1) + '%"></span>' : '') + '</span><small class="num">' + (mv ? money(mv, true) : 'sin movimiento') + '</small></button>'; }).join('') + '</div>';
}
/* el detalle de la abierta, en una carpeta blanca como ella. No repite el saldo, que ya está en su carpeta (en el celular se abre en su sitio, cuentaCarpeta) */
function ctaPanel(id, r){
  const a = accById(id), ids = [id].concat(subsDe(id).map(s => s.id)), x = tuyoYAjeno(r.b, r.aj, a, true), ult = S.transactions.filter(t => (ids.includes(t.accountId) || ids.includes(t.toAccountId)) && !hiddenTx(t)).slice(0, Math.max(5, Math.ceil(r.tops.length * 1.4)));
  return '<div class="card-h"><h2>' + esc(a.name) + '</h2><span class="tb-acc"><button type="button" class="pill" data-accsheet="' + esc(id) + '">Cuadrar con el banco</button><button type="button" class="pill" data-accedit="' + esc(id) + '">Editar</button></span></div>' +
    '<div class="tb-det">' + cuentaDetalle(a, x, { b:r.b, aj:r.aj, p:period(0) }) + '</div>' +
    '<div class="tb-ult" data-tono="movs"><div class="card-h"><h3>Últimos movimientos</h3>' + (ult.length ? '<button type="button" class="pill" data-cqlist="' + esc(id) + '">Ver todos</button>' : '') + '</div>' + (ult.length ? '<div data-cabe>' + ult.map(txRow).join('') + '</div>' : '<p class="insight">Aún no tiene movimientos.</p>') + '</div>';
}
/* tocar una la abre; tocar la abierta la guarda */
document.addEventListener('click', e => { const b = e.target.closest('[data-ctalado]'), el = b && $('#ctapanel'); if (!el) return;
  ui.ctd = b.dataset.ctalado === ui.ctd ? '' : b.dataset.ctalado; for (const c of document.querySelectorAll('.tb-cta')) c.setAttribute('aria-expanded', c.dataset.ctalado === ui.ctd);
  const r = cuentasReparto(); el.className = ctaClase(); el.innerHTML = ui.ctd ? ctaPanel(ui.ctd, r) : ctaReparto(r); tbCabe(); void el.offsetWidth; el.classList.add('entra'); });
/* últimos movimientos de la cuenta abierta (data-cabe): los que caben para terminar al mismo alto que las carpetas, mínimo 3 (pedido de Yeferson, 29 dic) */
function tbCabe(){
  for (const c of document.querySelectorAll('#main [data-cabe]')) {
    const l = [...c.children], el = c.closest('.tb-panel'); l.forEach(x => { x.hidden = false; });
    const lim = c.closest('.tb-cc').firstElementChild.lastElementChild.getBoundingClientRect().bottom - parseFloat(getComputedStyle(el).paddingBottom);
    l.forEach((x, i) => { x.hidden = i > 2 && x.getBoundingClientRect().bottom > lim; });
  }
}

/* ----- Personas: a un lado los totales, en carpetas montadas como las cuentas, y al otro la gente, con y sin pendientes
   (pedido de Yeferson, 29 dic). Tocar una carpeta la abre ahí mismo: quiénes son y el botón para pagar, devolver o cobrar ----- */
/* carpetas de color siempre en el orden rojo, gris, blanco, en toda la app (pedido de Yeferson, 29 dic) */
const PERS_PILA = [['debes', 'rojo', 'No le debes a nadie', 'a '], ['suya', 'gris', 'No guardas plata de nadie', 'de '], ['teDebe', 'blanco', 'Nadie te debe', '']];
function persPila(){
  const l = personasLista();
  return PERS_PILA.map(([k, color, nada, de]) => { const ps = l.filter(p => p[k] > 0).sort((a, b) => b[k] - a[k]), tot = ps.reduce((s, p) => s + p[k], 0), on = ui.pvt === k && ps.length;
    const cab = '<span class="ctan">' + PERS_VER[k].t + '</span><b class="num">' + money(tot) + '</b><small>' + (ps.length ? de + plural(ps.length, 'persona', 'personas') : nada) + '</small>' + (ps.length ? CHEV : ''), cls = 'folder tb-pc c-' + color;
    if (!ps.length) return '<div class="' + cls + '">' + cab + '</div>';
    return on ? '<section class="' + cls + ' front on"><button type="button" class="tb-pc-h" data-pvt="' + k + '" aria-expanded="true">' + cab + '</button><div class="tb-pc-c">' + persVerCuerpo(k, ps, false, tot) + '</div></section>'
      : '<button type="button" class="' + cls + '" data-pvt="' + k + '" aria-expanded="false">' + cab + '</button>'; }).join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-pvt]'), el = b && $('#perspila'); if (!el) return;
  const k = b.dataset.pvt; ui.pvt = ui.pvt === k ? '' : k; el.innerHTML = persPila(); const f = el.querySelector('[data-pvt="' + k + '"]'); if (f) f.focus({ preventScroll:true }); });
function tbPersonas(){
  const l = personasLista(), ab = l.filter(personaAbierta), paz = l.filter(x => !personaAbierta(x) && x.key !== '_'), AT = ajenaTotales();
  const grupo = (t, aside, ps, nada) => '<section class="card' + (ps.length ? '' : ' nada') + '"><div class="card-h"><h2>' + t + '</h2>' + (ps.length ? '<span class="aside">' + aside + '</span>' : '') + '</div>' + (ps.length ? '<div class="prows">' + ps.map(personaFila).join('') + '</div>' : '<p class="insight">' + nada + '</p>') + '</section>';
  return tbCab('Personas', 'Con quién tienes plata pendiente', (AT.suya ? '<button type="button" class="pill" data-acomodar="">Acomodar la plata</button>' : '') + '<button type="button" class="pill" aria-pressed="true" data-dnueva>+ Nuevo</button>') + deudasCierre() + personasSobrantes() +
    '<div class="tb-cc"><div class="tb-gente"><div id="perspila">' + persPila() + '</div>' + ajenaDesglose(AT, cuentasReparto().otros) + '</div><div class="tb-grupos">' +
    grupo('Con pendientes', plural(ab.length, 'persona', 'personas'), ab, 'No tienes nada pendiente con nadie. Con <b>+ Nuevo</b> registras lo que debes, lo que prestaste o la plata que te dejaron.') +
    grupo('Sin pendientes', plural(paz.length, 'persona', 'personas'), paz, l.length ? 'Cuando quedes al día con alguien, lo ves aquí.' : 'Aquí ves a las personas con las que ya estás al día.') + '</div></div>';
}

/* ----- Plan: el resumen en cuatro cifras, el reparto, los rubros a lo ancho, lo que quedó por fuera y las metas ----- */
function tbPlan(p){
  if (ui.plv === 'fijos') return tbCab('Plan', 'Lo que se repite cada mes') + planTabs() + tbFila([fijosCard(p)], 'libre') + tbFila([billsAdminCard(), recCard()], 'libre');
  const pl = planFor(p); if (!pl) return tbCab('Plan', 'Lo que planeas contra lo que pasa') + planTabs() + tbFila([planVacio(), metasCard()], 'libre') + tbFila(limitesCards(), 'libre');
  const R = planReal(pl, p), hoy = iso(new Date()), cur = hoy >= p.s && hoy <= p.e, left = planQueda(pl, p, R), libre = pl.income - planTotal(pl);
  const clase = (k, col, its) => { if (!its.length) return ''; const n = its.length, c = n < 4 ? n : n % 3 === 1 ? 2 : 3;
    return '<section class="card"><div class="card-h"><h2><i class="tb-cls" style="background:' + col + '"></i>' + k + '</h2><span class="aside num">' + money(its.reduce((a, i) => a + (R.r[i.id] || 0), 0)) + ' de ' + money(its.reduce((a, i) => a + itemBudget(pl, i, p), 0)) + '</span></div><div class="tb-rs" style="--n:' + c + '">' + its.map(i => tbRubro(rubroEstado(pl, i, p, R), (isGastoItem(i) ? 'data-pbud="' : 'data-pitem="') + esc(i.id) + '"')).join('') + '</div></section>'; };
  return tbCab('Plan', 'Lo que planeaste contra lo que pasó', (cur ? '<button type="button" class="pill" data-preac>Reacomodar</button>' : '') + '<button type="button" class="pill" data-padd>+ Rubro</button><button type="button" class="pill" aria-pressed="true" data-pedit>Editar plan</button>') + planTabs() +
    tbTiles([tbTile(left < 0 ? 'falta' : 'gris', cur ? 'Te queda por gastar' : 'Quedó sin gastar', signo(left), cur ? 'día ' + (todayIdx(p) + 1) + ' de ' + daysIn(p) : 'periodo cerrado'), tbTile('blanco', 'Ha entrado', money(R.inc), pl.income ? pctDe(R.inc, pl.income) + '% de lo planeado' : ''),
      tbTile('humo', 'Ingreso del plan', money(pl.income), 'cada mes'), tbTile(libre < 0 ? 'falta' : 'humo', libre < 0 ? 'Asignas de más' : 'Sin asignar', money(Math.abs(libre)), libre ? (libre < 0 ? 'supera tu ingreso' : 'aún sin destino') : 'todo tiene destino')]) +
    tbFila([repartirCard(pl, p, R, cur), planMezcla(pl, R)], 'libre') + CLS.map(([k, col]) => clase(k, col, pl.items.filter(i => i.cls === k))).join('') + clase('Otros', PAL.queda, pl.items.filter(i => !CLS.some(c => c[0] === i.cls))) +
    tbFila([excCard(pl, p, R), planFuera(R), metasCard()], 'libre');
}

/* ----- Asistente: la conversación a la izquierda y, al lado, lo de hoy siempre a la vista ----- */
function tbAsistente(){
  return tbCab('Asistente', 'Pregunta por tu plata o cuéntale un movimiento') + '<div class="tb-as">' + (aiOn() && !S.demo ? chatCard() : '<section class="card"><div class="card-h"><h2>Conversa</h2></div><div class="empty">La conversación funciona cuando inicias sesión con tu cuenta. Tus datos de ejemplo no se le envían.</div></section>') +
    '<aside class="tb-lado">' + paraHoyCard() + aiCard() + '</aside></div>';
}

const TABLERO = { inicio:tbInicio, analisis:tbAnalisis, cuentas:tbCuentas, personas:tbPersonas, plan:tbPlan, asistente:tbAsistente, ajustes:vAjustes };

/* ----- gráficas a la medida de su recuadro -----
   GR guarda el tamaño con que se dibuja cada una; grAjustar mide y, si cambió, la dibuja otra vez. Así la letra no se agranda con el ancho */
const GR_DIBUJA = { patri:() => patrimonioSvg(GR.patri.W, GR.patri.H), cols:() => periodosSvg(xPeriodos(), GR.cols.W, GR.cols.H).svg, saldo:() => saldoSvg(GR.saldo.W, GR.saldo.H) };
function grAjustar(){
  if (!isDesk() || ui.view !== 'analisis') return;
  for (const c of document.querySelectorAll('#main [data-gr]')) { const k = c.dataset.gr, d = GR[k], W = Math.max(280, Math.round(c.clientWidth)), H = Math.max(150, Math.round(c.clientHeight)); if (W === d.W && H === d.H) continue;
    d.W = W; d.H = H; if (k === 'ritmo') c.closest('.ritmo').outerHTML = chartRitmo(period(ui.offset)); else c.innerHTML = GR_DIBUJA[k](); }
}
/* solo se mueve la página, nunca una tarjeta por dentro: cada una muestra las filas completas que le caben y "Ver más" abre toda
   su fila, que sigue pareja. En las filas 'libre' no hace falta: miden lo que su contenido */
const TB_FILAS = '.tb-f:not(.libre,.dias)', tbClave = i => ui.view + (ui.view === 'analisis' ? tbVista() : '') + i;
ui.tbv = ui.tbv || {}; /* fila abierta → la tarjeta donde se tocó, que lleva el "Ver menos" */
/* esconde desde el final lo que pasa del límite; una lista se recorta por dentro y las gráficas nunca se quitan. Devuelve cuántas filas quitó */
function tbCorta(el, lim){
  const l = [...el.children].map(e => ({ e, r:e.getBoundingClientRect() })).filter(x => x.r.height && !x.e.matches('.chart,.legend,.card-h')), fuera = l.filter(x => x.r.bottom > lim); let n = 0;
  for (const { e, r } of fuera) {
    if (r.top < lim - 40 && e.matches('div:not([class]),section,.field,.cats,.prows,.tb-js,#mtbody')) { const k = tbCorta(e, lim); n += k; if (k && [...e.children].some(x => !x.matches('.tb-no,.card-h,.label'))) continue; n -= k; }
    e.classList.add('tb-no'); n += e.querySelectorAll('.catrow,.prow,.row,.bill').length || 1;
  }
  return n;
}
/* Inicio y Análisis › Movimientos miden justo la ventana: la página no se mueve (pedido de Yeferson, 29 dic). Si la ventana es muy
   baja o hay muchos avisos, la fila guarda un alto mínimo y ahí sí se baja */
const TB_PIE = 24;
function tbAlto(){
  const f = document.querySelector('#main .tb-f.movs,#main .xwide'); if (!f) return;
  f.style.setProperty('--h', Math.max(f.matches('.movs') ? (window.innerWidth < 1100 ? 340 : 290) : 420, Math.floor(window.innerHeight - TB_PIE - f.getBoundingClientRect().top - window.scrollY)) + 'px');
}
function tbAjustar(){
  if (!isDesk() || !TABLERO[ui.view]) return;
  tbAlto(); tbCabe();
  grAjustar();
  document.querySelectorAll('.tb-no').forEach(e => e.classList.remove('tb-no')); document.querySelectorAll('.tb-mas').forEach(e => { e.parentNode.style.minHeight = ''; e.remove(); });
  document.querySelectorAll(TB_FILAS).forEach((f, i) => {
    const k = tbClave(i), abierta = k in ui.tbv, cs = [...f.children].filter(c => c.matches('.card')); f.classList.toggle('abierta', abierta);
    const boton = (c, t, d) => c.insertAdjacentHTML('beforeend', '<button type="button" class="tb-mas" ' + d + '>' + t + '</button>');
    if (abierta) { const c = cs[ui.tbv[k]] || cs[0]; if (c) boton(c, 'Ver menos', 'data-tbmenos="' + k + '"'); return; }
    cs.forEach((c, j) => { if (c.matches('.circ,.ritmo')) return; /* gráficas con sus cifras */
      const lim = c.getBoundingClientRect().bottom - parseFloat(getComputedStyle(c).paddingBottom);
      if (![...c.children].some(e => { const r = e.getBoundingClientRect(); return r.height && r.bottom > lim + 2; })) return;
      const alto = c.getBoundingClientRect().height, n = tbCorta(c, lim - 46), movs = c.id === 'movs' && !ui.txq; if (!n) return; c.style.minHeight = alto + 'px'; /* conserva el alto que tenía sin recortar */
      boton(c, movs ? 'Ver los ' + MV.txs.length + ' en Análisis' : 'Ver ' + n + ' más', movs ? 'data-tbmovs' : 'data-tbmas="' + k + '" data-j="' + j + '"'); });
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest('.tb-mas'); if (!b) return; const d = b.dataset, f = b.closest('.tb-f');
  if (d.tbmovs !== undefined) { ui.xf = { ...xDefaults(), from:MV.p.s, to:MV.p.e, type:ui.txf && ui.txf !== 'todos' ? ui.txf : '', acc:ui.accFilter || '' }; ui.anv = 'movs'; return go('analisis'); }
  if (d.tbmas) ui.tbv[d.tbmas] = +d.j; else delete ui.tbv[d.tbmenos];
  tbAjustar(); if (f.getBoundingClientRect().top < 0) f.scrollIntoView({ block:'start' });
});
{ let t = 0; window.addEventListener('resize', () => { cancelAnimationFrame(t); t = requestAnimationFrame(tbAjustar); }); }
if (document.fonts) document.fonts.ready.then(tbAjustar);
