/* ---------- Tablero: las pantallas en computador ----------
   Mismo diseño del Caudal original (pedido de Yeferson, 28 dic), con las secciones y los colores de esta app: título con sus
   acciones, cuatro cifras en carpetas (tbTile) y filas de tarjetas de igual alto (tbFila). Lo que no cabe en una tarjeta queda tras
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
/* varias tarjetas pequeñas como secciones de una sola */
const tbJunta = (titulo, lado, partes, vacio) => { const h = partes.filter(Boolean).join('');
  return '<section class="card tb-j"><div class="card-h"><h2>' + titulo + '</h2>' + (lado || '') + '</div>' + (h ? '<div class="tb-js">' + h + '</div>' : '<div class="empty">' + vacio + '</div>') + '</section>'; };
/* un apartado: su nombre y la pregunta que responde, encima de sus tarjetas */
const tbApar = (nombre, pregunta, html) => html ? '<div class="apar"><h2>' + nombre + '</h2><p>' + pregunta + '</p></div>' + html : '';
const tbVs = (v, antes) => { if (!antes) return ''; const d = Math.round((v - antes) / antes * 100); return d ? Math.abs(d) + '% ' + (d > 0 ? 'más' : 'menos') + ' que el anterior' : 'igual que el anterior'; };
/* un rubro o presupuesto en una fila: nombre, lo que queda, la barra y el porcentaje */
const tbRubro = (e, attrs) => '<button type="button" class="tb-r" ' + attrs + '><span class="ico sm" aria-hidden="true">' + esc(e.ico) + '</span><span class="nm">' + esc(e.nombre) + '</span><span class="am num ' + e.cls + '">' + e.msg + '</span>' +
  '<span class="tb-rb"><span class="btrack"><span class="fill ' + (e.cls === 'pos' ? '' : e.cls) + '" style="width:' + Math.min(100, e.s / (e.b || 1) * 100).toFixed(1) + '%"></span></span><span class="num">' + (e.b ? Math.round(e.s / e.b * 100) : 0) + '%</span></span></button>';

/* ----- Inicio ----- */
function tbInicio(p){
  const m = mesDatos(p), r = cuentasReparto(), anota = '<div class="busca" data-tono="asistente"><button type="button" class="busca-t" data-smart="texto">' + SPARK + '<span>Anota un movimiento…</span></button><button type="button" class="busca-f" data-smart="voz" aria-label="Registrar por voz">' + MIC + '</button></div>';
  const atender = tbJunta('Por atender', '', [deudasCierre(), inboxCard(), pendingCard(), movesCard(), iaBanner() || diaPagoBanner() || interesesBanner() || cuadreReminder() || aiNudges(), billsCard(), upcomingCard(), tbConPersonas()], 'Todo al día: no hay nada pendiente.');
  return tbCab('Hola' + (userName() ? ', ' + esc(userName()) : ''), 'Solo tu plata', anota) + offlineBanner() + installBanner() + (S.demo ? demoBanner() : '') +
    tbTiles([tbTile('green', 'Entró', money(m.inc), tbVs(m.inc, m.antes.inc), 'data-mesver="ingreso"'), tbTile('coral', 'Salió', money(m.exp), tbVs(m.exp, m.antes.exp), 'data-mesver="gasto"'),
      tbTile(m.queda < 0 ? 'naranja' : 'turquesa', m.queda < 0 ? (m.inc ? 'Gastaste de más' : 'Gastado sin ingresos') : m.actual ? 'Te queda' : 'Te quedó', money(Math.abs(m.queda)), m.actual ? 'día ' + (m.ti + 1) + ' de ' + m.N : 'periodo cerrado', 'data-mesver="queda"'),
      tbTile('lila', 'En tus cuentas', signo(r.total), r.disp === r.total ? 'todo disponible' : signo(r.disp) + ' disponible tuyo', 'data-ctasver="total"')]) +
    tbFila([pasosCard(), semanalCard()], 'libre') +
    tbFila([mesCirculo(p), tbPresupuestos(p), atender], 'uno') +
    tbFila([movsDesk(p, S.transactions.filter(t => inP(t, p) && !hiddenTx(t))), tbTusCuentas(r)], 'dos-uno movs');
}
/* lo pendiente con personas, en una línea por tipo; el detalle vive en Personas */
function tbConPersonas(){
  const l = personasLista(), f = [['debes', 'Le debes', 'gas'], ['suya', 'Tienes de otras personas', 'per'], ['teDebe', 'Te deben', 'pos']].map(([k, n, c]) => { const x = l.filter(y => y[k] > 0); return x.length ? '<button type="button" class="tb-m" data-persver="' + k + '"><b>' + n + '</b><b class="num ' + c + '">' + money(x.reduce((s, y) => s + y[k], 0)) + '</b><span>' + esc(x.slice(0, 2).map(y => y.nombre).join(', ')) + (x.length > 2 ? ' y ' + (x.length - 2) + ' más' : '') + '</span><span></span></button>' : ''; }).join('');
  return f ? '<section class="card"><div class="card-h"><h2>Con personas</h2><button type="button" class="pill" data-go="personas">Ver</button></div><div>' + f + '</div></section>' : '';
}
/* presupuestos del plan o por categoría, primero lo que más se ha usado; sin ninguno, en qué se va la plata */
function tbPresupuestos(p){
  const pl = planFor(p); let l;
  if (pl) { const R = planReal(pl, p); l = pl.items.filter(isGastoItem).map(i => ({ ...rubroEstado(pl, i, p, R), a:'data-pbud="' + esc(i.id) + '"', fin:isFijo(i) && fijoPaid(R.r[i.id] || 0, itemBudget(pl, i, p)) })); }
  else { const g = spentByParent(p, 'gasto'); l = Object.entries(S.budgets || {}).map(([id, b]) => ({ c:cat(id), b, s:(g[id] || {}).total || 0 })).filter(x => x.b && x.c && x.c.type === 'gasto' && !x.c.parentId)
    .map(x => ({ ico:x.c.emoji || '•', nombre:x.c.name, b:x.b, s:x.s, cls:x.s > x.b ? 'neg' : x.s === x.b ? 'warn' : '', msg:x.s > x.b ? 'Te pasaste ' + money(x.s - x.b) : 'Quedan ' + money(x.b - x.s), a:'data-cs="' + esc(x.c.id) + '"' })); }
  if (!l.length) return tbCategorias(p, true);
  l.sort((a, b) => (a.fin || 0) - (b.fin || 0) || b.s / (b.b || 1) - a.s / (a.b || 1));
  return '<section class="card" data-tono="plan"><div class="card-h"><h2>Tus presupuestos</h2><button type="button" class="pill" ' + (pl ? 'data-go="plan">Ver plan' : 'data-go="ajustes" data-sec="presupuesto">Editar') + '</button></div><div>' + l.map(e => tbRubro(e, e.a)).join('') + '</div>' + gastosGrandes(p, 5 - l.length) + '</section>';
}
/* con pocos renglones, el resto de la tarjeta muestra los gastos más grandes del periodo */
function gastosGrandes(p, n){
  const l = n > 0 ? S.transactions.filter(t => t.type === 'gasto' && inP(t, p) && !hiddenTx(t)).sort((a, b) => b.amount - a.amount).slice(0, n) : [];
  return l.length ? '<span class="label tb-l">Los gastos más grandes</span><div>' + l.map(txRow).join('') + '</div>' : '';
}
function tbTusCuentas(r){
  const p = period(0), l = r.tops.map(a => [a, tuyoYAjeno(r.b, r.aj, a, true)]).sort((x, y) => y[1].tot - x[1].tot);
  return '<section class="card" data-tono="cuentas"><div class="card-h"><h2>Tus cuentas</h2><button type="button" class="pill" data-go="cuentas">Ver todas</button></div>' + (l.length ? '<div>' + l.map(([a, x]) => { const mv = mvCuenta([a.id].concat(subsDe(a.id).map(z => z.id)), p);
    return '<button type="button" class="tb-m" data-ctalado="' + esc(a.id) + '"><b>' + esc(a.name) + '</b><b class="num' + (x.tot < 0 ? ' neg' : '') + '">' + signo(x.tot) + '</b><span>' + (x.ajeno ? money(x.ajeno) + ' de otros' : cuentaTipo(a) || 'Todo tuyo') + '</span><span class="num">' + (mv ? money(mv, true) + ' este periodo' : 'Sin movimiento') + '</span></button>'; }).join('') + '</div>' : '<div class="empty">Aún no tienes cuentas.</div>') + '</section>';
}

/* ----- Análisis: cada vista mira un solo lapso y cada apartado junta las gráficas que responden una misma pregunta ----- */
const TB_AN = { periodo:['Periodo', tbPeriodo], historia:['Últimos 12 meses', tbHistoria], movs:['Movimientos', () => tbFila([xExplorer()], 'libre')] };
const tbVista = () => TB_AN[ui.anv] ? ui.anv : 'periodo';
function tbAnalisis(p){
  if (!hayGastos()) return vAnalisis(p);
  const v = tbVista();
  return tbCab('Análisis', '', Object.entries(TB_AN).map(([k, x]) => '<button type="button" class="pill" data-anv="' + k + '" aria-pressed="' + (k === v) + '">' + x[0] + '</button>').join('')) + TB_AN[v][1](p);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-anv]'); if (!b) return; ui.anv = b.dataset.anv; go('analisis'); });
function tbPeriodo(p){
  const m = mesDatos(p), top = catsDe(p, 'gasto')[0], c = top && cat(top[0]), dias = m.ti + 1, subio = mesSubio(m), de = v => m.inc ? pctDe(v, m.inc) + '% de lo que entró' : '';
  return tbTiles([tbTile('coral', m.actual ? 'Has gastado' : 'Gastaste', money(m.exp), tbVs(m.exp, m.antes.exp) || de(m.exp), 'data-mesver="gasto"'),
      tbTile(m.queda < 0 ? 'naranja' : 'turquesa', m.queda < 0 ? 'Faltó' : m.actual ? 'Te queda' : 'Te quedó', money(Math.abs(m.queda)), de(Math.abs(m.queda)), 'data-mesver="queda"'),
      tbTile('coral', 'Gastas al día', money(dias > 0 ? m.exp / dias : 0), dias > 0 ? 'promedio de ' + plural(dias, 'día', 'días') : 'el periodo no ha empezado'),
      tbTile('turquesa', 'En lo que más gastas', c ? esc(c.name) : 'Sin gastos', top ? money(top[1]) + ' · ' + pctDe(top[1], m.exp) + '%' : '', c ? 'data-cs="' + esc(top[0]) + '"' : '')]) +
    tbApar('Cómo vas', m.actual ? '¿Gastas más que otras veces?' : '¿Gastaste más que otras veces?', tbFila([mismoDiaCard(p), chartRitmo(p)], 'uno-dos ritmos')) +
    tbApar('En qué se va', subio ? 'Lo que más subió: ' + esc(subio.n) + ', ' + money(subio.v) + ' más' : '¿Qué pesa más?', tbFila([tbCategorias(p)], 'mapa')) +
    tbApar('Qué días', '¿Cuándo gastas más?', tbFila([chartCalendario(p), diasCaros(p, 7)], 'dias')) +
    (planFor(p) ? '' : tbApar('Presupuestos', '¿Cuánto le queda a cada uno?', tbFila([chartPresupuestos(p)], 'libre')));
}
function tbHistoria(){
  /* promedios de los periodos cerrados con ingresos: los mismos que muestran las gráficas */
  const hoy = iso(new Date()), ts = xPeriodos().filter(q => q.e < hoy).map(totalsTuyo).filter(t => t.inc > 0), prom = k => ts.length ? ts.reduce((a, t) => a + t[k], 0) / ts.length : 0;
  const d = patrimonioDatos(), e = prom('inc'), g = prom('exp'), sub = ts.length ? 'promedio de ' + plural(ts.length, 'periodo', 'periodos') : 'aún sin periodos cerrados';
  return tbTiles([tbTile('lila', ui.offset ? 'Patrimonio al cierre' : 'Patrimonio hoy', signo(d.v.length ? d.v[d.v.length - 1] : 0), 'ya restado lo que debes'), tbTile('green', 'Entra al mes', money(e), sub), tbTile('coral', 'Sale al mes', money(g), sub),
      tbTile(e < g ? 'naranja' : 'turquesa', e < g ? 'Falta al mes' : 'Te queda al mes', money(Math.abs(e - g)), e ? pctDe(Math.abs(e - g), e) + '% de lo que entra' : sub)]) +
    tbApar('Categorías', '¿Cómo cambia lo que gastas en cada una?', tbFila([xMonthly()], 'libre')) + tbApar('Lo que te queda', '¿Cuánto sobra cada mes?', tbFila([quedaCard()], 'libre')) +
    tbApar('Patrimonio', '¿Está creciendo y en qué cuentas?', tbFila([patrimonioCard()], 'libre') + tbFila([xWorth()], 'libre'));
}
/* lo gastado hasta hoy frente a lo mismo de los periodos anteriores, contados hasta el mismo día */
function previosConDatos(n){ const r = []; for (let o = 1; o <= n; o++) { const q = period(ui.offset - o); if (S.transactions.some(t => inP(t, q))) r.push(q); } return r; }
function mismoDiaCard(p){
  const m = mesDatos(p), hasta = q => { if (!m.actual) return q; const d = new Date(q.start.getFullYear(), q.start.getMonth(), q.start.getDate() + m.ti), f = iso(d); return { ...q, e:f < q.e ? f : q.e }; };
  const prevs = previosConDatos(6), prom = prevs.length ? prevs.reduce((a, q) => a + totalsTuyo(hasta(q)).exp, 0) / prevs.length : 0, mx = Math.max(1, m.exp, m.antes.exp, prom), f = v => (v / mx * .86);
  const vs = b => { if (!b) return ''; const d = (m.exp - b) / b, igual = Math.abs(d) < .05; return '<span class="delta">' + (igual ? 'casi igual' : d >= 3 ? 'ahora ' + Math.round(d + 1) + ' veces' : 'ahora ' + Math.round(Math.abs(d) * 100) + '% ' + (d > 0 ? 'más' : 'menos')) + '</span>'; };
  const col = (n, v, x, cls) => '<div class="mdia-c' + (cls || '') + '"><div class="mdia-t"><i style="height:' + (f(v) * 100).toFixed(1) + '%"></i></div><span>' + n + '</span><b class="num">' + money(v) + '</b>' + x + '</div>';
  return '<section class="card" data-tono="sale"><div class="card-h"><h2>' + (m.actual ? 'A este mismo día' : 'Todo el periodo') + '</h2><span class="aside">' + (m.actual ? 'día ' + (m.ti + 1) + ' de ' + m.N : 'gasto total') + '</span></div>' +
    (prevs.length ? '<div class="mdia" style="--n:' + (prevs.length > 1 ? 3 : 2) + '">' + (prevs.length > 1 ? col('Tu promedio', prom, vs(prom)) : '') + col('Periodo anterior', m.antes.exp, vs(m.antes.exp)) + col(m.actual ? 'Hoy' : 'Este periodo', m.exp, '<span class="delta">' + (m.actual ? 'llevas' : 'cerró') + '</span>', ' hoy') + '</div>'
      : '<div class="empty">Cuando cierres tu primer periodo, aquí lo comparas con el siguiente.</div>') + '</section>';
}
/* los días en que más se gastó y en qué: tocar uno abre ese día */
function diasCaros(p, n){
  const d = {}; for (const t of S.transactions) if (t.type === 'gasto' && inP(t, p)) { const x = d[t.date] = d[t.date] || { v:0, c:{} }, c = parentOf(cat(t.categoryId)), k = c ? c.id : '_'; x.v += t.amount; x.c[k] = (x.c[k] || 0) + t.amount; }
  const l = Object.entries(d).sort((a, b) => b[1].v - a[1].v).slice(0, n), total = Object.values(d).reduce((a, x) => a + x.v, 0);
  return '<section class="card" data-tono="sale"><div class="card-h"><h2>Tus días más caros</h2>' + (l.length ? '<span class="aside num">' + pctDe(l.reduce((a, x) => a + x[1].v, 0), total) + '% de lo que gastaste</span>' : '') + '</div>' + (l.length ? '<div>' + l.map(([f, x]) => { const c = cat(Object.entries(x.c).sort((a, b) => b[1] - a[1])[0][0]);
    return '<button type="button" class="catrow gasto" data-tbdia="' + f + '"><span class="fico">' + esc(c && c.emoji ? c.emoji : '•') + '</span><span class="nm"><span class="l1"><b>' + longDate(parseISO(f)) + '</b><b class="num">' + money(x.v) + '</b></span><i class="cbar"><i style="width:' + (x.v / l[0][1].v * 100).toFixed(1) + '%"></i></i><small>' + esc(c ? c.name : 'Sin categoría') + (Object.keys(x.c).length > 1 ? ' y ' + plural(Object.keys(x.c).length - 1, 'más', 'más') : '') + '</small></span></button>'; }).join('') + '</div>' + gastosGrandes(p, 7 - l.length) : '<div class="empty">Sin gastos en este periodo.</div>') + '</section>';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-tbdia]'); if (b) daySheet(b.dataset.tbdia); });
/* En qué se va: el mapa (cada carpeta, según lo que pesa) y la lista con los mismos colores. En Inicio va solo la lista */
function tbCategorias(p, soloLista){
  const l = catsDe(p, 'gasto'); let k = 0;
  const lista = catsLista(p, 'gasto').replace(/<i style="width:/g, x => soloLista ? x : '<i style="background:' + serieColor(Math.min(k++, MAPA_MAX)) + ';width:');
  return '<section class="card tb-cats" data-tono="sale"><div class="card-h"><h2>' + (soloLista ? 'En qué se va' : 'Categorías') + '</h2>' + (soloLista ? '<button type="button" class="pill" data-go="analisis">Ver análisis</button>' : '<span class="aside">' + plural(l.length, 'categoría', 'categorías') + '</span>') + '</div>' +
    (l.length && !soloLista ? '<div class="chart" data-kind="mapa" data-gr="mapa">' + mapaSvg(p, GR.mapa.W, GR.mapa.H) + '</div>' : '') + lista + '</section>';
}
const MAPA_MAX = 6; /* las que tienen color propio; el resto va junto, en gris */
/* reparte un rectángulo en partes según su valor, lo más cuadradas posible */
function mapaPartes(items, r){
  const total = items.reduce((a, b) => a + b.v, 0) || 1, nodos = items.map(it => ({ ...it, a:it.v / total * r.w * r.h })), out = []; let fila = [];
  const peor = (l, s) => { if (!l.length) return Infinity; const t = l.reduce((a, n) => a + n.a, 0), v = l.map(n => n.a); return Math.max(s * s * Math.max(...v) / (t * t), t * t / (s * s * Math.min(...v))); };
  const poner = l => { const t = l.reduce((a, n) => a + n.a, 0); if (r.w >= r.h) { const w = t / r.h; let y = r.y; for (const n of l) { const h = n.a / w; out.push({ ...n, x:r.x, y, w, h }); y += h; } r.x += w; r.w -= w; } else { const h = t / r.w; let x = r.x; for (const n of l) { const w = n.a / h; out.push({ ...n, x, y:r.y, w, h }); x += w; } r.y += h; r.h -= h; } };
  while (nodos.length) { const n = nodos[0], s = Math.min(r.w, r.h); if (!fila.length || peor(fila.concat(n), s) <= peor(fila, s)) { fila.push(n); nodos.shift(); } else { poner(fila); fila = []; } }
  if (fila.length) poner(fila); return out;
}
function mapaSvg(p, W, H){
  const l = catsDe(p, 'gasto'), total = l.reduce((a, x) => a + x[1], 0) || 1, it = l.slice(0, MAPA_MAX).map(([id, v], i) => { const c = cat(id); return { id, v, i, n:c ? c.name : 'Sin categoría' }; }), resto = l.slice(MAPA_MAX);
  if (resto.length) it.push({ id:'', v:resto.reduce((a, x) => a + x[1], 0), i:MAPA_MAX, n:plural(resto.length, 'más', 'más') });
  CH.mapa = [];
  const g = mapaPartes(it, { x:0, y:0, w:W, h:H }).map((c, i) => { const x = c.x + 3, y = c.y + 3, w = Math.max(2, c.w - 6), h = Math.max(2, c.h - 6), col = serieColor(c.i), pc = Math.round(c.v / total * 100) + '%', f = v => v.toFixed(1), r = Math.min(18, w / 4, h / 4), pest = w > 90 && h > 70;
    CH.mapa.push({ title:c.n, rows:[[col, 'Gastaste', money(c.v)], [PAL.gris, 'Del total', pc]] });
    const forma = !pest ? '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" rx="' + f(r) + '" fill="' + col + '"/>'
      : '<path d="M' + f(x) + ',' + f(y + r) + 'q0,' + -r + ' ' + r + ',' + -r + 'H' + f(x + w * .5) + 'c12,0 10,14 24,14H' + f(x + w - r) + 'q' + r + ',0 ' + r + ',' + r + 'V' + f(y + h - r) + 'q0,' + r + ' ' + -r + ',' + r + 'H' + f(x + r) + 'q' + -r + ',0 ' + -r + ',' + -r + 'Z" fill="' + col + '"/>';
    const cabe = Math.floor((w - 26) / 7.2), n = c.n.length > cabe ? c.n.slice(0, Math.max(3, cabe - 1)) + '…' : c.n;
    const txt = w > 70 && h > 58 ? '<text x="' + f(x + 14) + '" y="' + f(y + (pest ? 40 : 24)) + '" style="fill:#000;font-size:12.5px;font-weight:500">' + esc(n) + '</text><text x="' + f(x + 14) + '" y="' + f(y + (pest ? 64 : 46)) + '" style="fill:#000;font-size:20px;font-weight:600">' + pc + '</text>'
      : w > 30 && h > 20 ? '<text x="' + f(x + w / 2) + '" y="' + f(y + h / 2 + 4) + '" text-anchor="middle" style="fill:#000;font-size:11px;font-weight:600">' + pc + '</text>' : '';
    return '<g data-i="' + i + '" ' + (c.id ? 'data-cs="' + esc(c.id) + '"' : 'data-tbcats') + ' style="cursor:pointer">' + forma + txt + '</g>'; }).join('');
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Cuánto pesa cada categoría en lo que gastaste">' + g + '</svg>';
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
/* ----- Cuentas: las cuatro cifras, de qué está hecho lo tuyo, el cuadre con el banco y cada cuenta en su carpeta, que abre en el panel de la derecha ----- */
function tbCuentas(){
  const p = period(0), r = cuentasReparto(), T = tarjetasDeuda();
  const pat = S.accounts.filter(a => !a.hidden || esDeuda(a) || (r.aj[a.id] || {}).v).reduce((s, a) => s + (r.b[a.id] || 0), 0), aparte = r.apartado + Math.max(0, r.debe);
  const donde = '<section class="card"><div class="card-h"><h2>Dónde está</h2><button type="button" class="pill" data-ctasver="total">Ver detalle</button></div>' + (r.otros ? '<div class="legend"><span><i class="box" style="background:' + PAL.turquesa + '"></i>Tuyo</span><span><i class="box" style="background:' + PAL.rosado + '"></i>De otras personas</span></div>' : '') + '<div>' + cuentasPartes(r) + '</div></section>';
  return tbCab('Cuentas', '', (ajenaTotales().suya ? '<button type="button" class="pill" data-acomodar="">Acomodar la plata</button>' : '') + '<button type="button" class="pill" aria-pressed="true" data-newacc>+ Nueva cuenta</button>') +
    tbTiles([tbTile('lila', 'En tus cuentas', signo(r.total), aparte > 0 ? money(aparte) + ' ' + [r.apartado ? 'apartado' : '', r.debe > 0 ? 'por pagar' : ''].filter(Boolean).join(' y ') : plural(r.tops.length, 'cuenta activa', 'cuentas activas'), 'data-ctasver="total"'),
      tbTile('turquesa', 'Disponible tuyo', signo(r.disp), r.disp === r.total ? 'todo es tuyo' : 'lo que puedes usar', 'data-ctasver="disp"'), tbTile('rosado', 'De otras personas', money(r.otros), r.otros ? 'está en tus cuentas' : 'no guardas plata de nadie', 'data-persver="cuentas"'),
      T.n ? tbTile('coral', T.n > 1 ? 'Debes en tarjetas' : 'Debes en la tarjeta', money(T.v), T.v ? 'ya restado del total' : 'al día') : tbTile('lila', 'Tu patrimonio', signo(pat), 'ya restado lo que debes', 'data-anv="historia"')]) +
    (r.tops.length ? tbFila([donde, cardSummary() ? '<div class="tb-pila">' + cardSummary() + '</div>' : '', tbCuadre(r)], 'baja') +
      tbApar('Tus cuentas', 'Toca una para ver su detalle', '<div class="tb-ctas" style="--n:' + tbCols(r.tops.length) + '">' + r.tops.map((a, i) => { const x = tuyoYAjeno(r.b, r.aj, a, true), mv = mvCuenta([a.id].concat(subsDe(a.id).map(z => z.id)), p), n = subsDe(a.id).length;
        return '<button type="button" class="folder tb-cta ' + (i % 2 ? 'c-gray' : 'c-gray2') + '" data-ctalado="' + esc(a.id) + '"><span class="ctan" title="' + esc(a.name) + '">' + esc(a.name) + '</span><b class="num' + (x.tot < 0 ? ' neg' : '') + '">' + signo(x.tot) + '</b>' +
          '<span class="tb-pie"><span>' + (mv ? money(mv, true) + ' este periodo' : 'Sin movimiento este periodo') + '</span><span>' + (x.ajeno ? money(x.ajeno) + ' de otros' : n ? plural(n, 'bolsillo', 'bolsillos') : cuentaTipo(a)) + '</span></span></button>'; }).join('') + '</div>')
      : '<section class="card"><p class="insight">Aún no tienes cuentas. Agrega dónde guardas tu plata: efectivo, Nequi, tu banco…</p></section>');
}
function tarjetasDeuda(){ const b = balances(), l = S.accounts.filter(a => isCard(a) && !a.hidden); return { n:l.length, v:l.reduce((s, a) => s + Math.max(0, -(b[a.id] || 0)), 0) }; }
/* cuándo se comparó cada cuenta con el banco: primero las que llevan más tiempo */
function tbCuadre(r){
  const l = r.vis.map(a => { const c = lastCuadre(a.id); return { a, d:c ? daysAgo(c.date) : 1e9 }; }).sort((x, y) => y.d - x.d);
  return '<section class="card"><div class="card-h"><h2>Cuadrar tus cuentas</h2>' + (aiOn() ? '<button type="button" class="pill" data-foto>Con una captura</button>' : '') + '</div><div>' + l.map(({ a, d }) => '<button type="button" class="tb-m" data-accsheet="' + esc(a.id) + '"><b>' + esc(accShort(a.id)) + '</b><b class="num">' + signo(r.b[a.id] || 0) + '</b><span>' + cuadreTxt(a.id) + '</span><span>' + (d > 30 ? 'Cuadrar' : '') + '</span></button>').join('') + '</div></section>';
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

/* ----- Personas: las cuatro cifras, lo pendiente con cada quien y lo último que se movió ----- */
function tbPersonas(){
  const l = personasLista(), ab = l.filter(personaAbierta), paz = l.filter(x => !personaAbierta(x) && x.key !== '_'), s = k => ab.reduce((a, x) => a + x[k], 0), n = k => { const c = ab.filter(x => x[k] > 0).length; return c ? plural(c, 'persona', 'personas') : 'nadie'; };
  const neto = s('teDebe') - s('debes'), AT = ajenaTotales(), enC = cuentasReparto().otros, ult = S.transactions.filter(t => t.persona && !hiddenTx(t)).slice(0, 12);
  return tbCab('Personas', 'Con quién tienes plata pendiente', (AT.suya ? '<button type="button" class="pill" data-acomodar="">Acomodar la plata</button>' : '') + '<button type="button" class="pill" aria-pressed="true" data-dnueva>+ Nuevo</button>') + deudasCierre() +
    tbTiles([tbTile('coral', 'Le debes', money(s('debes')), s('debes') ? 'a ' + n('debes') : 'no le debes a nadie', 'data-persver="debes"'), tbTile('green', 'Te deben', money(s('teDebe')), s('teDebe') ? n('teDebe') : 'nadie te debe', 'data-persver="teDebe"'),
      tbTile('rosado', 'Tienes de otras personas', money(s('suya')), !s('suya') ? 'no guardas plata de nadie' : enC === s('suya') ? 'está en tus cuentas' : money(enC) + ' en tus cuentas', 'data-persver="suya"'),
      tbTile(neto < 0 ? 'naranja' : 'turquesa', 'Al quedar a paz y salvo', (neto > 0 ? '+' : '') + signo(neto), !neto ? 'nada cambia para ti' : neto > 0 ? 'te entra, entre cobros y pagos' : 'te sale, entre cobros y pagos')]) +
    ajenaDesglose(AT, enC) + personasSobrantes() +
    tbFila(['<section class="card"><div class="card-h"><h2>Pendientes</h2>' + (ab.length ? '<span class="aside">' + deudasConteo() + '</span>' : '') + '</div>' + (ab.length ? '<div class="prows">' + ab.map(personaFila).join('') + '</div>' : '<div class="empty"><span>No tienes nada pendiente con nadie. Con <b>+ Nuevo</b> registras lo que debes, lo que prestaste o la plata que te dejaron.</span></div>') +
        (paz.length ? '<span class="label">A paz y salvo</span><div class="prows">' + paz.map(personaFila).join('') + '</div>' : '') + '</section>',
      '<section class="card" data-tono="movs"><div class="card-h"><h2>Últimos movimientos</h2></div>' + (ult.length ? '<div>' + ult.map(txRow).join('') + '</div>' : '<div class="empty">Aún no hay movimientos con personas.</div>') + '</section>'], 'dos-uno personas');
}

/* ----- Plan: las cuatro cifras, los rubros a lo ancho y una fila con el reparto, lo que quedó por fuera y las metas ----- */
function tbPlan(p){
  const pl = planFor(p); if (!pl) return tbCab('Plan', 'Lo que planeas contra lo que pasa') + tbFila([planVacio(), metasCard()], 'libre') + (Object.keys(S.budgets || {}).length ? tbFila([chartPresupuestos(p)], 'libre') : '');
  const R = planReal(pl, p), hoy = iso(new Date()), cur = hoy >= p.s && hoy <= p.e, left = planQueda(pl, p, R), libre = pl.income - planTotal(pl);
  const clase = (k, col, its) => { if (!its.length) return ''; const n = its.length, c = n < 4 ? n : n % 3 === 1 ? 2 : 3;
    return '<section class="card"><div class="card-h"><h2><i class="tb-cls" style="background:' + col + '"></i>' + k + '</h2><span class="aside num">' + money(its.reduce((a, i) => a + (R.r[i.id] || 0), 0)) + ' de ' + money(its.reduce((a, i) => a + itemBudget(pl, i, p), 0)) + '</span></div><div class="tb-rs" style="--n:' + c + '">' + its.map(i => tbRubro(rubroEstado(pl, i, p, R), (isGastoItem(i) ? 'data-pbud="' : 'data-pitem="') + esc(i.id) + '"')).join('') + '</div></section>'; };
  return tbCab('Plan', 'Lo que planeaste contra lo que pasó', (cur ? '<button type="button" class="pill" data-preac>Reacomodar</button>' : '') + '<button type="button" class="pill" data-padd>+ Rubro</button><button type="button" class="pill" aria-pressed="true" data-pedit>Editar plan</button>') +
    tbTiles([tbTile(left < 0 ? 'naranja' : 'turquesa', cur ? 'Te queda por gastar' : 'Quedó sin gastar', signo(left), cur ? 'día ' + (todayIdx(p) + 1) + ' de ' + daysIn(p) : 'periodo cerrado'), tbTile('amarillo', 'Ingreso del plan', money(pl.income), 'cada mes'),
      tbTile('green', 'Ha entrado', money(R.inc), pl.income ? pctDe(R.inc, pl.income) + '% de lo planeado' : ''), tbTile(libre < 0 ? 'naranja' : 'amarillo', libre < 0 ? 'Asignas de más' : 'Sin asignar', money(Math.abs(libre)), libre ? (libre < 0 ? 'supera tu ingreso' : 'aún sin destino') : 'todo tiene destino')]) +
    CLS.map(([k, col]) => clase(k, col, pl.items.filter(i => i.cls === k))).join('') + clase('Otros', PAL.gris, pl.items.filter(i => !CLS.some(c => c[0] === i.cls))) +
    tbFila([planMezcla(pl, R), repartirCard(pl, p, R, cur)], 'libre') + tbFila([excCard(pl, p, R), planFuera(R), metasCard()], 'libre');
}

/* ----- Asistente: la conversación a la izquierda y, al lado, lo de hoy siempre a la vista ----- */
function tbAsistente(){
  return tbCab('Asistente', 'Pregunta por tu plata o cuéntale un movimiento') + '<div class="tb-as">' + (aiOn() && !S.demo ? chatCard() : '<section class="card"><div class="card-h"><h2>Conversa</h2></div><div class="empty">La conversación funciona cuando inicias sesión con tu cuenta. Tus datos de ejemplo no se le envían.</div></section>') +
    '<aside class="tb-lado">' + paraHoyCard() + aiCard() + '</aside></div>';
}

const TABLERO = { inicio:tbInicio, analisis:tbAnalisis, cuentas:tbCuentas, personas:tbPersonas, plan:tbPlan, asistente:tbAsistente, ajustes:vAjustes };

/* ----- gráficas a la medida de su recuadro -----
   GR guarda el tamaño con que se dibuja cada una; grAjustar mide y, si cambió, la dibuja otra vez. Así la letra no se agranda con el ancho */
const GR_DIBUJA = { patri:() => patrimonioSvg(GR.patri.W, GR.patri.H), cols:() => periodosSvg(xPeriodos(), GR.cols.W, GR.cols.H).svg, saldo:() => saldoSvg(GR.saldo.W, GR.saldo.H), mapa:() => mapaSvg(period(ui.offset), GR.mapa.W, GR.mapa.H) };
function grAjustar(){
  if (!isDesk() || ui.view !== 'analisis') return;
  for (const c of document.querySelectorAll('#main [data-gr]')) { const k = c.dataset.gr, d = GR[k], W = Math.max(k === 'mapa' ? 160 : 280, Math.round(c.clientWidth)), H = Math.max(150, Math.round(c.clientHeight)); if (W === d.W && H === d.H) continue;
    d.W = W; d.H = H; if (k === 'ritmo') c.closest('.ritmo').outerHTML = chartRitmo(period(ui.offset)); else c.innerHTML = GR_DIBUJA[k](); }
}
/* solo se mueve la página, nunca una tarjeta por dentro: cada una muestra las filas completas que le caben y "Ver más" abre toda
   su fila, que sigue pareja. En las filas 'libre' no hace falta: miden lo que su contenido */
const TB_FILAS = '.tb-f:not(.libre)', tbClave = i => ui.view + (ui.view === 'analisis' ? tbVista() : '') + i;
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
function tbAjustar(){
  if (!isDesk() || !TABLERO[ui.view]) return;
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
      boton(c, movs ? 'Ver los ' + MV.txs.length + ' en Análisis' : c.matches('.tb-j') ? 'Ver todo' : 'Ver ' + n + ' más', movs ? 'data-tbmovs' : 'data-tbmas="' + k + '" data-j="' + j + '"'); });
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
