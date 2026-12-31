/* ---------- Comparar (Análisis): cómo vas frente a otras veces, dónde cuidarte y tus días más caros ----------
   Se traen del Caudal original (pedido de Yeferson, 28 dic). Solo leen. No repiten la lista de categorías, que se abre al tocar
   Salió bajo el círculo: Dónde cuidarte solo nombra las que se pasarían o gastan mucho más de lo normal. */

/* hasta n periodos anteriores al que está a la vista, solo los que tienen movimientos */
function previosConDatos(n){ const r = []; for (let o = 1; o <= n; o++) { const q = period(ui.offset - o); if (S.transactions.some(t => inP(t, q))) r.push(q); } return r; }
/* un periodo anterior contado hasta el mismo día en que va el actual; si el que se mira ya cerró, completo */
function hastaMismoDia(m, q){ if (!m.actual) return q; const d = new Date(q.start.getFullYear(), q.start.getMonth(), q.start.getDate() + m.ti), f = iso(d); return { ...q, e:f < q.e ? f : q.e }; }

/* ----- A este mismo día: tu promedio, el periodo anterior y hoy ----- */
function mismoDiaCard(p){
  const m = mesDatos(p), prevs = previosConDatos(6); if (m.ti < 0 || !prevs.length) return '';
  const g = prevs.map(q => totalsTuyo(hastaMismoDia(m, q)).exp), prom = g.reduce((a, v) => a + v, 0) / g.length, ant = m.antes.exp, mx = Math.max(1, m.exp, ant, prom), f = v => v / mx * .86;
  const vs = b => { if (!b) return ''; const d = (m.exp - b) / b, v = m.actual ? 'vas ' : '';
    return '<span class="delta">' + (Math.abs(d) < .05 ? 'casi igual' : d >= 2 ? v + Math.round(d + 1) + ' veces más' : v + Math.round(Math.abs(d) * 100) + '% ' + (d > 0 ? 'más' : 'menos')) + '</span>'; };
  const col = (n, v, x, cls, attr) => '<button type="button" class="mdia-c' + cls + '" ' + attr + (isDesk() ? '' : ' aria-expanded="' + !!ui.mdia + '"') + '><span class="mdia-b"><i style="height:' + (f(v) * 100).toFixed(1) + '%"></i></span><span class="mdia-n">' + n + '</span><b class="num">' + (cls === ' prom' ? aprox : money)(v) + '</b>' + x + '</button>';
  return '<section class="card mdia-k" data-tono="sale"><div class="card-h"><h2>' + (m.actual ? 'A este mismo día' : 'Todo el periodo') + '</h2><span class="aside">' + (m.actual ? 'día ' + (m.ti + 1) + ' de ' + m.N : 'lo que gastaste') + '</span></div>' +
    '<div class="mdia" style="--n:' + (prevs.length > 1 ? 3 : 2) + ';--f:' + f(m.exp).toFixed(3) + '">' + (prevs.length > 1 ? col('Tu promedio', prom, vs(prom), ' prom', 'data-mdia') : '') + col('El anterior', ant, vs(ant), '', 'data-mdia') + col(m.actual ? 'Hoy' : 'Este periodo', m.exp, '', ' hoy', isDesk() ? 'data-mesver="gasto"' : 'data-mdia') + '</div>' + (ui.mdia && !isDesk() ? mismoDiaVer(m, p, prevs, prom) : '') + '</section>';
}
/* en computador, en su ventana, como siempre (decisión de Yeferson, 31 dic) */
function mismoDiaSheet(){
  const p = period(ui.offset), m = mesDatos(p), prevs = previosConDatos(6), l = [[p, m.exp]].concat(prevs.map(q => [q, totalsTuyo(hastaMismoDia(m, q)).exp])), mx = Math.max(1, ...l.map(x => x[1])), prom = prevs.length ? l.slice(1).reduce((s, x) => s + x[1], 0) / prevs.length : 0;
  openSheet('<div class="sheet-h"><b id="sheet-title">' + (m.actual ? 'Hasta el día ' + (m.ti + 1) : 'Tus últimos periodos') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow"><span class="label">Lo que sueles gastar' + (m.actual ? ' hasta este día' : ' en un periodo') + '</span><div class="tile-v num">' + aprox(prom) + '</div><span class="tile-s">promedio de ' + plural(prevs.length, 'periodo', 'periodos') + '</span></section><div>' +
    l.map(([q, v], i) => '<div class="ctaparte"><span class="l1"><span>' + esc(pLabel(q)) + '</span><small>' + (i ? '' : 'este periodo') + '</small><b class="num' + (i ? '' : ' gas') + '">' + money(v) + '</b></span><span class="ctaparte-b"><i style="width:' + (v / mx * 100).toFixed(1) + '%;background:' + (i ? PAL.gris : PAL.rojo) + '"></i></span></div>').join('') + '</div></div>', 'sale');
}
/* de qué está hecho el promedio, en el celular desplegado en la misma tarjeta: cada periodo anterior contado hasta el mismo día */
function mismoDiaVer(m, p, prevs, prom){
  const l = [[p, m.exp]].concat(prevs.map(q => [q, totalsTuyo(hastaMismoDia(m, q)).exp])), mx = Math.max(1, ...l.map(x => x[1]));
  return '<div class="mdia-v"><p class="insight">Sueles gastar <b>' + aprox(prom) + '</b>' + (m.actual ? ' hasta el día ' + (m.ti + 1) : ' en un periodo') + ', promedio de ' + plural(prevs.length, 'periodo', 'periodos') + '.</p><div>' +
    l.map(([q, v], i) => '<div class="ctaparte"><span class="l1"><span>' + esc(pLabel(q)) + '</span><small>' + (i ? '' : 'este periodo') + '</small><b class="num' + (i ? '' : ' gas') + '">' + money(v) + '</b></span><span class="ctaparte-b"><i style="width:' + (v / mx * 100).toFixed(1) + '%;background:' + (i ? PAL.gris : PAL.rojo) + '"></i></span></div>').join('') + '</div></div>';
}

/* ----- Dónde cuidarte -----
   Con Plan mira sus presupuestos de todos los días; sin Plan, lo que se gasta normalmente en cada categoría. Los recibos y pagos fijos no entran: ya tienen su valor.
   El cierre no alarga el ritmo de estos días (una compra grande al comienzo lo dispararía): es el punto medio entre a) lo que llevas
   más tu gasto normal por día en los días que faltan y b) tu total normal, o lo que llevas si ya lo pasaste. En la última semana
   manda a). Normal es la mediana de los últimos 4 periodos, para que un mes raro no la mueva. */
const medianaDe = l => { const a = l.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : 0; };
function cuidarDatos(p){
  const ti = todayIdx(p); if (ti < 0) return [];
  const pl = planFor(p), vivo = iso(new Date()) <= p.e, N = daysIn(p), falta = vivo ? N - ti - 1 : 0, w = .5 * Math.min(1, falta / 7), fijas = billCats();
  const grupo = t => { if (pl) { const i = itemOfCat(pl, t.categoryId); return i && !isFijo(i) ? i.id : null; } const c = parentOf(cat(t.categoryId)); return c && !fijas.has(c.id) ? c.id : null; };
  const suma = q => { const r = {}; for (const t of S.transactions) if (t.type === 'gasto' && inP(t, q)) { const k = grupo(t); if (k) r[k] = (r[k] || 0) + t.amount; } return r; };
  const hoy = pl ? planReal(pl, p).r : suma(p), prevs = previosConDatos(4).map(q => ({ r:suma(q), n:daysIn(q) }));
  const l = (pl ? pl.items.filter(i => !isFijo(i)).map(i => { const c = cat(i.cats[0]); return { id:i.id, n:partirEmoji(i.name).name, ico:(c && c.emoji) || '•', b:itemBudget(pl, i, p) }; })
    : [...new Set(Object.keys(hoy))].map(cat).filter(c => c && c.type === 'gasto' && !c.parentId && !fijas.has(c.id)).map(c => ({ id:c.id, n:c.name, ico:c.emoji || '•', b:0 }))).map(x => {
    const s = hoy[x.id] || 0, dia = medianaDe(prevs.map(q => (q.r[x.id] || 0) / q.n)), normal = dia * N, tope = x.b || normal;
    const cierre = !vivo || prevs.length < 2 ? s : Math.max(s, (1 - w) * (s + dia * falta) + w * Math.max(s, normal));
    return { ...x, s, cierre, tope, usual:!x.b, pasa:cierre - tope }; });
  /* solo lo que vale la pena mirar: más de 5% y de $ 10.000 por encima del límite, o 25% si se compara con lo normal */
  return l.filter(x => x.tope > 0 && x.pasa > Math.max(1e4, x.tope * (x.usual ? .25 : .05))).sort((a, b) => b.pasa - a.pasa);
}
/* renglones con su barra (lo que llevas, dónde cerraría y el límite) y la leyenda: los usa la tarjeta */
function cuidarFilas(l, p){
  const vivo = iso(new Date()) <= p.e, pl = planFor(p), corto = v => short(Math.round(v / 1e4) * 1e4 || v);
  return '<div class="cuidar-l">' + l.map(x => { const mx = Math.max(x.cierre, x.tope) * 1.05, w = v => (v / mx * 100).toFixed(1) + '%', ya = x.s > x.tope;
    const msg = x.usual ? (ya ? corto(x.s - x.tope) + ' más de lo normal' : 'Va para ' + corto(x.pasa) + ' más') : ya ? 'Te pasaste ' + money(x.s - x.tope) : 'Se pasaría unos ' + corto(x.pasa);
    return '<button type="button" class="cui" ' + (pl ? 'data-pbud' : 'data-cs') + '="' + esc(x.id) + '"><span class="cui-n"><span class="em">' + esc(x.ico) + '</span><b>' + esc(x.n) + '</b><span class="num ' + (ya && !x.usual ? 'neg' : 'warn') + '">' + msg + '</span></span>' +
      '<span class="cui-b"><i class="cui-p" style="width:' + w(x.cierre) + '"></i><i class="cui-s" style="width:' + w(x.s) + '"></i><u style="left:' + w(x.tope) + '"></u></span>' +
      '<span class="cui-m num"><span>Llevas ' + money(x.s) + '</span><span>' + (vivo && x.cierre > x.s * 1.01 ? 'al cierre ' + short(x.cierre) + ' · ' : '') + (x.usual ? 'normal ' : 'límite ') + short(x.tope) + '</span></span></button>'; }).join('') + '</div>' +
    '<div class="legend"><span><i class="box" style="background:var(--rojo)"></i>Llevas</span>' + (vivo ? '<span><i class="box" style="background:color-mix(in srgb,var(--rojo) 34%,var(--surface-3))"></i>Al cierre</span>' : '') + '<span><i style="width:2px;height:12px;border:0;background:var(--ink)"></i>' + (l.every(x => x.usual) ? 'Lo normal' : l.some(x => x.usual) ? 'Límite o lo normal' : 'Límite') + '</span></div>';
}
function cuidarSheet(){ const p = period(ui.offset); openSheet('<div class="sheet-h"><b id="sheet-title">Dónde cuidarte</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' + cuidarFilas(cuidarDatos(p), p) + '</div>', 'avisos'); }
function cuidarCard(p, max){
  if (todayIdx(p) < 0) return '';
  const l = cuidarDatos(p), vivo = iso(new Date()) <= p.e, todas = !!ui.cuiTodo && !isDesk(), head = '<section class="card cuidar" data-tono="avisos"><div class="card-h"><h2>' + (vivo ? 'Dónde cuidarte' : 'Dónde te pasaste') + '</h2>' + (l.length > max ? '<button type="button" class="pill" data-cuidar aria-expanded="' + todas + '">' + (todas ? 'Ver menos' : 'Ver las ' + l.length) + '</button>' : '') + '</div>';
  if (!l.length) return isDesk() ? head + '<div class="empty"><span>' + (vivo ? 'Todo en orden: ninguna categoría va a pasarse.' : 'Ninguna categoría se pasó en este periodo.') + '</span></div></section>' : '';
  return head + cuidarFilas(l.slice(0, todas ? l.length : max), p) + '</section>';
}

/* ----- Tus días más caros: al lado del calendario. Tocar uno abre ese día -----
   Los que juntos se acercan más a la mitad del gasto del periodo: uno solo si con ese basta, o todos los que hagan falta. Los mismos en celular y computador */
const CAROS_META = .5;
function carosCuantos(vals, total){
  let s = 0, k = 0, mejor = Infinity;
  for (const v of vals) { const d = Math.abs((s + v) / total - CAROS_META); if (d >= mejor) break; mejor = d; s += v; k++; }
  return k;
}
function diasCaros(p){
  const d = {}; for (const t of S.transactions) if (t.type === 'gasto' && inP(t, p)) { const x = d[t.date] = d[t.date] || { v:0, c:{} }, c = parentOf(cat(t.categoryId)), k = c ? c.id : '_'; x.v += t.amount; x.c[k] = (x.c[k] || 0) + t.amount; }
  const orden = Object.entries(d).sort((a, b) => b[1].v - a[1].v), total = orden.reduce((a, x) => a + x[1].v, 0), l = orden.slice(0, carosCuantos(orden.map(x => x[1].v), total)); if (!l.length) return '';
  /* en computador, con pocos días hay espacio para decir también en qué fue: un renglón por gasto, de mayor a menor */
  const cab = !isDesk() ? 0 : [0, 8, 4, 2, 1][l.length] || 0;
  const que = f => { const g = S.transactions.filter(t => t.type === 'gasto' && t.date === f).sort((a, b) => b.amount - a.amount), ver = g.length > cab ? g.slice(0, Math.max(1, cab - 1)) : g, r = g.length - ver.length;
    return ver.map(t => '<small><span>' + esc(t.note || (cat(t.categoryId) || {}).name || 'Gasto') + '</span><span class="num">' + money(t.amount) + '</span></small>').join('') + (r ? '<small><span>y ' + r + ' más</span></small>' : ''); };
  return '<section class="card caros' + (l.length > 7 ? ' muchos' : '') + '" data-tono="sale"><div class="card-h"><h2>Tus días más caros</h2><span class="aside num">' + pctDe(l.reduce((a, x) => a + x[1].v, 0), total) + '% del gasto</span></div><div class="caros-l">' + l.map(([f, x]) => { const c = cat(Object.entries(x.c).sort((a, b) => b[1] - a[1])[0][0]), dt = parseISO(f);
    return '<button type="button" class="caro" data-diacaro="' + f + '"><span class="fico">' + esc(c && c.emoji ? c.emoji : '•') + '</span><b>' + DIAL[dt.getDay()] + ' ' + dt.getDate() + ' ' + MES[dt.getMonth()] + '</b><span class="delta">' + esc(c ? c.name : 'Sin categoría') + '</span><b class="num">' + money(x.v) + '</b><i class="cbar"><i style="width:' + (x.v / l[0][1].v * 100).toFixed(1) + '%"></i></i>' + (cab ? que(f) : '') + '</button>'; }).join('') + '</div></section>';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-diacaro],[data-mdia],[data-cuidar]'); if (!b) return; if (b.dataset.diacaro) return daySheet(b.dataset.diacaro);
const m = b.dataset.mdia !== undefined; if (isDesk()) return m ? mismoDiaSheet() : cuidarSheet(); if (m) ui.mdia = !ui.mdia; else ui.cuiTodo = !ui.cuiTodo; render(); });
