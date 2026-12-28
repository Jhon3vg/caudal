/* ---------- Tablero: las pantallas en computador ----------
   Aquí solo se organiza: los cálculos y las gráficas son los mismos del celular. Las usa render() cuando isDesk().
   Regla (pedido de Yeferson, 28 dic): que cada pantalla se lea como un cuadro de control, sin huecos. Las tarjetas van en filas
   de igual alto (tbFila) y las gráficas se dibujan a la medida de su recuadro (grAjustar). Una tarjeta nueva entra en una fila, nunca suelta.
   Análisis reúne lo que antes era Explorar, en tres vistas: Periodo, Últimos 12 meses y Movimientos (ui.anv). */
const tbCab = (titulo, sub, acciones) => '<div class="hello con"><div><h1>' + titulo + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (acciones ? '<div class="pills">' + acciones + '</div>' : '') + '</div>';
const tbFila = (l, cls) => { l = l.filter(Boolean); return l.length ? '<div class="tb-f' + (l.length > 1 && cls ? ' ' + cls : '') + '">' + l.join('') + '</div>' : ''; };

/* ----- Análisis ----- */
const TB_AN = {
  periodo:['Periodo', p => 'Del ' + fmtShort(p.start) + ' al ' + fmtShort(p.end) + ' · solo tu plata', p => tbFila([mesCirculo(p), chartRitmo(p)], 'uno-dos') + tbFila([tbCategorias(p), chartCalendario(p)], 'dos') + (planFor(p) ? '' : tbFila([chartPresupuestos(p)], ''))],
  historia:['Últimos 12 meses', () => 'Cómo cambian tu patrimonio, lo que te queda y tus categorías', () => tbFila([patrimonioCard()]) + tbFila([quedaCard()]) + tbFila([xMonthly()]) + tbFila([xWorth()])],
  movs:['Movimientos', () => 'Todos, con filtros y descarga a Excel', () => tbFila([xExplorer()])]
};
const tbVista = () => TB_AN[ui.anv] ? ui.anv : 'periodo';
function tbAnalisis(p){
  if (!hayGastos()) return vAnalisis(p);
  const v = tbVista();
  return tbCab('Análisis', TB_AN[v][1](p), Object.entries(TB_AN).map(([k, x]) => '<button type="button" class="pill" data-anv="' + k + '" aria-pressed="' + (k === v) + '">' + x[0] + '</button>').join('')) + TB_AN[v][2](p);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-anv]'); if (!b) return; ui.anv = b.dataset.anv; go('analisis'); });
/* las categorías del periodo a la vista: en el celular se llega a ellas tocando el círculo */
function tbCategorias(p){
  const l = catsDe(p, 'gasto'), max = 8, libres = l.length < 6 ? 7 - l.length : 0;
  /* con pocas categorías, el resto de la tarjeta muestra los gastos más grandes */
  const top = libres ? S.transactions.filter(t => t.type === 'gasto' && inP(t, p) && !hiddenTx(t)).sort((a, b) => b.amount - a.amount).slice(0, libres) : [];
  return '<section class="card tb-cats" data-tono="sale"><div class="card-h"><h2>En qué se va</h2>' + (l.length > max ? '<button type="button" class="pill" data-tbcats>Ver las ' + l.length + '</button>' : '<span class="aside">' + plural(l.length, 'categoría', 'categorías') + '</span>') + '</div>' + catsLista(p, 'gasto', max) + (top.length ? '<div class="tb-top"><span class="label">Los gastos más grandes</span>' + top.map(txRow).join('') + '</div>' : '') + '</section>';
}
document.addEventListener('click', e => { if (e.target.closest('[data-tbcats]')) catsSheet('gasto'); });
/* cuánto queda cada periodo: a la izquierda las cifras y a la derecha la gráfica, como el patrimonio */
function quedaCard(){
  const ps = xPeriodos(), hoy = iso(new Date()), l = ps.filter(q => q.e < hoy).map(q => { const t = totalsTuyo(q); return { q, v:t.inc - t.exp, inc:t.inc }; }).filter(x => x.inc > 0);
  if (!ps.length) return '';
  const mejor = l.reduce((a, x) => !a || x.v > a.v ? x : a, null), peor = l.reduce((a, x) => !a || x.v < a.v ? x : a, null), prom = l.length ? l.reduce((s, x) => s + x.v, 0) / l.length : 0;
  const c = (t, v, sub) => tbCifra(t, money(v, true), sub, v < 0 ? 'warn' : '');
  return '<section class="card"><div class="card-h"><h2>Cuánto te queda cada mes</h2><span class="aside">lo que entró menos lo que gastaste</span></div><div class="tb-g"><div class="tb-c">' +
    (l.length ? c(prom < 0 ? 'Te falta al mes' : 'Te queda al mes', prom, 'promedio de ' + plural(l.length, 'periodo cerrado', 'periodos cerrados')) + c('El mejor', mejor.v, MESL[mejor.q.end.getMonth()]) + c('El más ajustado', peor.v, MESL[peor.q.end.getMonth()]) : tbCifra('Promedio', '–', 'aún sin periodos cerrados')) +
    '</div><div class="chart" data-kind="cols" data-gr="cols">' + periodosSvg(ps, GR.cols.W, GR.cols.H).svg + '</div></div></section>';
}
const tbCifra = (n, v, sub, cls) => '<div><span>' + n + '</span><b class="num' + (cls ? ' ' + cls : '') + '">' + v + '</b><small>' + sub + '</small></div>';

/* cuántas columnas para que la última fila no quede con una sola tarjeta */
const tbCols = n => n < 4 ? n : n % 3 === 1 ? (n === 4 ? 2 : 4) : 3;
/* ----- Cuentas: los totales en una fila, las cuentas en carpetas y el detalle de cada una en el panel de la derecha ----- */
function tbCuentas(){
  const p = period(0), r = cuentasReparto(), foto = aiOn() ? '<button type="button" class="pill" data-foto>Cuadrar con captura</button>' : '';
  return tbCab('Cuentas', plural(r.tops.length, 'cuenta activa', 'cuentas activas'), foto + (ajenaTotales().suya ? '<button type="button" class="pill" data-acomodar="">Acomodar la plata</button>' : '') + '<button type="button" class="pill solid" data-newacc>+ Nueva</button>') +
    cuentasTotales() +
    (r.tops.length ? '<div class="tb-ctas" style="--n:' + tbCols(r.tops.length) + '">' + r.tops.map((a, i) => { const x = tuyoYAjeno(r.b, r.aj, a, true), mv = mvCuenta([a.id].concat(subsDe(a.id).map(z => z.id)), p), n = subsDe(a.id).length;
      return '<button type="button" class="folder tb-cta ' + (i % 2 ? 'c-gray' : 'c-gray2') + '" data-ctalado="' + esc(a.id) + '"><span class="ctan" title="' + esc(a.name) + '">' + esc(a.name) + '</span><b class="num' + (x.tot < 0 ? ' neg' : '') + '">' + signo(x.tot) + '</b>' +
        '<span class="tb-pie"><span>' + (mv ? money(mv, true) + ' este periodo' : 'Sin movimiento este periodo') + '</span><span>' + (x.ajeno ? money(x.ajeno) + ' de otros' : n ? plural(n, 'bolsillo', 'bolsillos') : cuentaTipo(a)) + '</span></span></button>'; }).join('') + '</div>'
      : '<section class="card"><p class="insight">Aún no tienes cuentas. Agrega dónde guardas tu plata: efectivo, Nequi, tu banco…</p></section>') +
    tbFila([cardSummary()], '');
}
/* el detalle de una cuenta en el panel de la derecha (en el celular se abre en su sitio, cuentaCarpeta) */
function ctaLado(id){
  const a = accById(id); if (!a) return closeSheet();
  const r = cuentasReparto(), ids = [id].concat(subsDe(id).map(s => s.id)), x = tuyoYAjeno(r.b, r.aj, a, true), ult = S.transactions.filter(t => (ids.includes(t.accountId) || ids.includes(t.toAccountId)) && !hiddenTx(t)).slice(0, 10);
  openSheet('<div class="sheet-h"><b id="sheet-title">' + esc(a.name) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="folder cta front c-lila"><div class="ctat num">' + signo(x.tot) + '</div>' + cuentaDetalle(a, x, { b:r.b, aj:r.aj, p:period(0) }) + '</section>' +
    '<div class="two"><button type="button" class="btn accent" data-accsheet="' + esc(id) + '">Cuadrar con el banco</button><button type="button" class="btn ghost" data-accedit="' + esc(id) + '">Editar</button></div>' +
    '<section class="card" data-tono="movs"><div class="card-h"><h2>Últimos movimientos</h2></div>' + (ult.length ? '<div>' + ult.map(txRow).join('') + '</div><button type="button" class="btn ghost block" data-cqlist="' + esc(id) + '">Ver todos sus movimientos</button>' : '<p class="insight">Aún no tiene movimientos.</p>') + '</section></div>', 'cuentas');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-ctalado]'); if (b) ctaLado(b.dataset.ctalado); });

/* ----- gráficas a la medida de su recuadro -----
   GR guarda el tamaño con que se dibuja cada una; grAjustar mide y, si cambió, la dibuja otra vez. Así la letra no se agranda con el ancho */
const TABLERO = { analisis:tbAnalisis, cuentas:tbCuentas };
const GR_DIBUJA = { patri:() => patrimonioSvg(GR.patri.W, GR.patri.H), cols:() => periodosSvg(xPeriodos(), GR.cols.W, GR.cols.H).svg, saldo:() => saldoSvg(GR.saldo.W, GR.saldo.H) };
function grAjustar(){
  if (!isDesk() || ui.view !== 'analisis') return;
  for (const c of document.querySelectorAll('#main [data-gr]')) { const k = c.dataset.gr, d = GR[k], W = Math.max(280, Math.round(c.clientWidth)), H = Math.max(150, Math.round(c.clientHeight)); if (W === d.W && H === d.H) continue;
    d.W = W; d.H = H; if (k === 'ritmo') c.closest('.ritmo').outerHTML = chartRitmo(period(ui.offset)); else c.innerHTML = GR_DIBUJA[k](); }
}
{ let t = 0; window.addEventListener('resize', () => { cancelAnimationFrame(t); t = requestAnimationFrame(grAjustar); }); }
if (document.fonts) document.fonts.ready.then(grAjustar);
