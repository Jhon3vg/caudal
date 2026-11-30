/* Análisis: gráficas de ritmo, categorías, presupuestos, calendario y periodos. */
/* ----- ritmo: acumulado o diario -----
   Colores con intención, siempre con su leyenda: lo que llevas gastado en blanco (los gastos van en blanco),
   el ritmo ideal en gris punteado, el tope (presupuesto o, sin plan, lo que entró) en rosa y la proyección
   en rojo si te pasas o en verde si alcanza. */
function ritmoTope(p){
  const B = paceBudget(p), bud = B > 0 && !!planFor(p);
  if (B > 0) return { B, bud, nombre:'Presupuesto', de:'tu presupuesto' };
  const inc = totalsTuyo(p).inc; if (inc > 0) return { B:inc, bud:false, nombre:'Lo que entró', de:'lo que entró' };
  return { B:0, bud:false, nombre:'', de:'' };
}
const lgLinea = (color, tipo, txt) => '<span><svg width="22" height="8" aria-hidden="true"><line x1="1" x2="21" y1="4" y2="4" stroke="' + color + '" stroke-width="' + (tipo === 'grueso' ? 3 : 1.8) + '" stroke-linecap="round"' + (tipo === 'dash' ? ' stroke-dasharray="3 4"' : tipo === 'dot' ? ' stroke-dasharray="1.5 3.5"' : '') + '/></svg>' + txt + '</span>';
function chartRitmo(p){
  const N = daysIn(p), ti = todayIdx(p), mode = ui.ritmo || 'acum', showPrev = !!ui.ritPrev;
  const head = '<div class="card-h"><h2>Ritmo del gasto</h2><div class="pills">' + [['acum','Acumulado'],['dia','Día a día']].map(([k, l]) => '<button class="pill" data-rit="' + k + '" aria-pressed="' + (mode === k) + '">' + l + '</button>').join('') + '</div></div>';
  if (ti < 0) return '<section class="card">' + head + '<div class="empty">Este periodo aún no empieza.</div></section>';
  const TP = ritmoTope(p), B = TP.B, bud = TP.bud, dc = dailyExp(p, bud ? 'var' : false), pp = period(ui.offset - 1), dp = dailyExp(pp, bud ? 'var' : false);
  const isCur = iso(new Date()) <= p.e;
  const cumc = cum(dc), spent = cumc[ti], ideal = B * (ti + 1) / N, diff = spent - ideal;
  const daysLeft = N - ti - 1;
  const proj = !isCur ? spent : spent + (spent / (ti + 1)) * daysLeft, pasa = B > 0 && proj > B;
  const colProj = pasa ? PAL.rosa : PAL.lima;
  /* veredicto en palabras: lo primero que se lee */
  let verdict = '';
  if (B > 0) {
    const malo = diff > B * 0.02;
    verdict = '<div class="rit-v"><b class="' + (malo ? 'neg' : 'pos') + '">' + (Math.abs(diff) < B * 0.01 ? 'Vas justo al ritmo' : malo ? 'Vas gastando más rápido de lo que alcanza' : 'Vas bien: gastas más lento de lo que alcanza') + '</b>' +
      '<span>' + (isCur ? 'A hoy lo ideal era llevar ' + money(ideal) + ' y llevas <b>' + money(spent) + '</b>' + (Math.abs(diff) >= B * 0.01 ? ' (' + money(Math.abs(diff)) + (diff > 0 ? ' de más' : ' de menos') + ')' : '') + '.' : 'Cerraste con ' + money(spent) + ' de ' + money(B) + '.') +
      (isCur ? ' A este paso cerrarías en <b class="' + (pasa ? 'neg' : 'pos') + '">' + money(proj) + '</b>' + (pasa ? ', ' + money(proj - B) + ' más que ' + TP.de + '.' : ', ' + money(B - proj) + ' menos que ' + TP.de + '.') : '') + '</span></div>';
  } else verdict = '<div class="rit-v"><b>Llevas ' + money(spent) + ' gastados</b><span>Cuando registres ingresos o armes tu Plan, aquí verás si el gasto va más rápido de lo que alcanza.</span></div>';
  const W = 340, H = 210, L = 40, R = 12, T = 18, Bm = 24, pw = W - L - R, ph = H - T - Bm;
  const X = i => L + (N <= 1 ? 0 : i * pw / (N - 1)), xb = i => L + (i + .5) * pw / N;
  let g = '<defs><linearGradient id="gLleva" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + PAL.tinta + '" stop-opacity=".16"/><stop offset="1" stop-color="' + PAL.tinta + '" stop-opacity="0"/></linearGradient></defs>', maxY, Y;
  const ticks = N > 20 ? [0, 7, 14, 21, N - 1] : [0, Math.floor((N - 1) / 2), N - 1];
  const axis = (fx) => { let s = ''; const step = niceStep(maxY / 4);
    for (let v = 0; v <= maxY; v += step) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="' + PAL.velo(.06) + '"/><text x="' + (L - 8) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + (v ? short(v) : '0') + '</text>';
    ticks.forEach((i, k) => { const d = new Date(p.start); d.setDate(d.getDate() + i);
      s += '<text x="' + fx(i).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="' + (k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle') + '">' + d.getDate() + ' ' + MES[d.getMonth()] + '</text>'; });
    return s; };
  let cur, prev = [], legend = [];
  if (mode === 'acum') {
    cur = cumc.slice(0, ti + 1); if (showPrev) prev = cum(dp).slice(0, N);
    maxY = Math.max(1, ...cur, B, proj, ...(prev.length ? [prev[prev.length - 1]] : [])) * 1.08;
    Y = v => T + ph - v / maxY * ph;
    g += axis(X);
    if (B > 0) {
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(B).toFixed(1) + '" y2="' + Y(B).toFixed(1) + '" stroke="' + PAL.rosa + '" stroke-opacity=".7" stroke-width="1.4"/>' +
        '<text x="' + (L + 4) + '" y="' + (Y(B) - 5).toFixed(1) + '" style="fill:' + PAL.rosa + ';font-size:10px">' + TP.nombre + ' ' + short(B) + '</text>';
      g += '<path d="M' + X(0) + ',' + Y(0) + ' L' + X(N - 1) + ',' + Y(B).toFixed(1) + '" stroke="' + PAL.gris + '" stroke-opacity=".8" stroke-width="1.4" stroke-dasharray="3 4" fill="none"/>';
      legend.push(lgLinea(PAL.tinta, 'grueso', 'Lo que llevas'), lgLinea(PAL.gris, 'dash', 'Ritmo ideal'), lgLinea(PAL.rosa, '', TP.nombre));
      if (isCur && daysLeft > 0) legend.push(lgLinea(colProj, 'dot', 'A este paso'));
    } else legend.push(lgLinea(PAL.tinta, 'grueso', 'Lo que llevas'));
    if (prev.length) { g += '<path d="' + mono(prev.map((v, i) => [X(i), Y(v)])) + '" stroke="' + PAL.velo(.3) + '" stroke-width="1.5" fill="none"/>'; legend.push(lgLinea(PAL.velo(.35), '', 'Mes pasado')); }
    const cp = mono(cur.map((v, i) => [X(i), Y(v)]));
    g += '<path d="' + cp + ' L' + X(cur.length - 1).toFixed(1) + ',' + Y(0) + ' L' + X(0) + ',' + Y(0) + ' Z" fill="url(#gLleva)"/>';
    g += '<path d="' + cp + '" stroke="' + PAL.tinta + '" stroke-width="2.6" fill="none" stroke-linecap="round" style="filter:drop-shadow(0 0 5px rgba(255,255,255,.55))"/>';
    const ex = X(ti), ey = Y(spent);
    if (B > 0 && isCur && daysLeft > 0) {
      g += '<path d="M' + ex.toFixed(1) + ',' + ey.toFixed(1) + ' L' + X(N - 1).toFixed(1) + ',' + Y(proj).toFixed(1) + '" stroke="' + colProj + '" stroke-width="1.8" stroke-dasharray="1.5 3.5" stroke-linecap="round" fill="none"/>' +
        '<circle cx="' + X(N - 1).toFixed(1) + '" cy="' + Y(proj).toFixed(1) + '" r="3.2" fill="' + colProj + '"/>' +
        '<text x="' + (X(N - 1) - 4).toFixed(1) + '" y="' + (Y(proj) + (pasa ? -8 : 14)).toFixed(1) + '" text-anchor="end" style="font-size:9.5px;fill:' + colProj + '">a este paso ' + short(proj) + '</text>'; }
    g += '<circle cx="' + ex.toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="7" fill="' + PAL.tinta + '" opacity=".18"/><circle cx="' + ex.toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="4" fill="' + PAL.tinta + '"/>' +
      '<text x="' + (ex - 8).toFixed(1) + '" y="' + (ey - 10).toFixed(1) + '" text-anchor="end" style="fill:' + PAL.tinta + ';font-size:10.5px;font-weight:600">' + (isCur ? 'Hoy ' : '') + short(spent) + '</text>';
  } else {
    /* día a día: lo gastado cada día, en barras; la línea punteada es lo que alcanza por día */
    cur = dc.slice(0, ti + 1); if (showPrev) prev = dp.slice(0, N);
    const porDia = B > 0 ? B / N : 0, avg = cur.reduce((a, v) => a + v, 0) / (ti + 1);
    maxY = Math.max(1, ...cur, ...prev, porDia) * 1.1; Y = v => T + ph - v / maxY * ph;
    g += axis(xb);
    const bw = Math.max(3, pw / N - 3);
    cur.forEach((v, i) => { if (!v) return; const sobre = porDia && v > porDia;
      g += '<rect x="' + (xb(i) - bw / 2).toFixed(1) + '" y="' + Y(v).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (Y(0) - Y(v)).toFixed(1) + '" rx="2.5" fill="' + (sobre ? PAL.rosa : PAL.tinta) + '" opacity="' + (i === ti ? .95 : .7) + '" style="filter:drop-shadow(0 0 4px ' + (sobre ? PAL.rosa : PAL.tinta) + ')"/>'; });
    if (porDia) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(porDia).toFixed(1) + '" y2="' + Y(porDia).toFixed(1) + '" stroke="' + PAL.gris + '" stroke-width="1.4" stroke-dasharray="3 4"/><text x="' + (W - R) + '" y="' + (Y(porDia) - 5).toFixed(1) + '" text-anchor="end" style="font-size:9.5px">alcanza ' + short(porDia) + ' por día</text>';
    if (prev.length) g += '<path d="' + mono(prev.map((v, i) => [xb(i), Y(v)])) + '" stroke="' + PAL.velo(.3) + '" stroke-width="1.3" fill="none"/>';
    legend.push('<span><i class="box" style="background:' + PAL.tinta + ';opacity:.75"></i>Lo que gastaste ese día</span>');
    if (porDia) legend.push('<span><i class="box" style="background:' + PAL.rosa + '"></i>Más de lo que alcanza</span>', lgLinea(PAL.gris, 'dash', 'Lo que alcanza por día'));
    if (prev.length) legend.push(lgLinea(PAL.velo(.35), '', 'Mes pasado'));
  }
  g += '<g id="xh" style="display:none"><line y1="' + T + '" y2="' + (T + ph) + '" stroke="' + PAL.tinta + '" stroke-opacity=".3" stroke-dasharray="3 4"/><circle r="5.5" fill="' + PAL.tinta + '" stroke="' + PAL.superficie + '" stroke-width="2" class="d1"/><circle r="3.5" fill="' + PAL.gris + '" stroke="' + PAL.superficie + '" stroke-width="2" class="d2"/></g>';
  g += '<rect x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '" fill="transparent"/>';
  CH.ritmo = { N, cur, prev, B, ref:mode === 'acum' ? B : B / N, mode, X:mode === 'acum' ? X : xb, Y, W, L, pw, p };
  const avg = cur.reduce((a, v) => a + v, 0) / (ti + 1);
  const foot = mode === 'dia'
    ? '<p class="insight">Gastas en promedio <b>' + money(avg) + ' por día</b>' + (B > 0 ? ' y te alcanza para ' + money(B / N) + '. Las barras rojas son días en que gastaste más de eso.' : '.') + ' Toca una barra para ver el valor.</p>'
    : B > 0 ? '<p class="insight">' + (bud ? 'Cuenta el gasto de los rubros variables de tu plan. ' : 'Como no tienes Plan, se compara con lo que entró en el periodo. ') + 'Si la <b>línea blanca</b> va por encima de la <b>gris punteada</b>, estás gastando más rápido de lo que alcanza. Toca la gráfica para ver cada día.</p>' : '';
  return '<section class="card">' + head + verdict + '<div class="legend">' + legend.join('') + '</div>' +
    '<div class="chart" data-kind="ritmo"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Ritmo del gasto del periodo">' + g + '</svg></div>' + foot +
    '<button class="pill" data-ritprev aria-pressed="' + showPrev + '" style="align-self:flex-start">' + (showPrev ? 'Ocultar mes pasado' : 'Comparar con el mes pasado') + '</button></section>';
}

/* ----- mapa de categorías ----- */
/* en qué se fue una categoría, según la nota de cada gasto: notas iguales (sin mayúsculas ni tildes) se suman */
function notasDe(p, catId){
  const m = new Map();
  for (const t of S.transactions) { if (t.type !== 'gasto' || !inP(t, p)) continue; const pc = parentOf(cat(t.categoryId)); if ((pc ? pc.id : '_') !== catId) continue;
    const n = String(t.note || '').trim(), k = n ? normP(n) : '_', x = m.get(k) || [n || 'Sin nota', 0, 0]; x[1] += t.amount; x[2]++; m.set(k, x); }
  const l = [...m.values()].sort((a, b) => b[1] - a[1]);
  return l.length > 8 ? l.slice(0, 7).concat([['Otras ' + (l.length - 7) + ' notas', l.slice(7).reduce((a, x) => a + x[1], 0), 1]]) : l;
}
/* dona de En qué se va (la usan Análisis e Inicio): { total, html } o null si no hay gastos */
function donaCategorias(p){
  const m = spentByParent(p, 'gasto'), rows = Object.entries(m).sort((a, b) => b[1].total - a[1].total);
  const total = rows.reduce((a, r) => a + r[1].total, 0); if (!rows.length) return null;
  const items = rows.slice(0, 6).map(([id, x]) => { const c = cat(id); return { id, v:x.total, name:c ? c.name : 'Sin categoría', emoji:c ? c.emoji : '' }; });
  const rest = rows.slice(6).reduce((a, r) => a + r[1].total, 0);
  if (rest > 0) items.push({ id:'_rest', v:rest, name:'Otras ' + (rows.length - 6), emoji:'' });
  /* dona: cada categoría con su porcentaje; las pequeñas también se ven, en el anillo y en la lista de al lado */
  const R = 62, C = 2 * Math.PI * R, gap = items.length > 1 ? 2.2 : 0;
  CH.tree = items.map(c => ({ title:(c.emoji ? c.emoji + ' ' : '') + c.name, rows:[[PAL.rosa, 'Gasto', money(c.v)], [PAL.gris, 'Del total', Math.round(c.v / total * 100) + '%']] }));
  let g = '<defs><filter id="dona-glow" filterUnits="userSpaceOnUse" x="-20" y="-20" width="200" height="200"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
    '<circle cx="80" cy="80" r="' + R + '" fill="none" style="stroke:var(--track)" stroke-width="22"/>', ac = 0;
  items.forEach((c, i) => { const len = c.v / total * C, vis = Math.max(1.2, len - gap);
    g += '<circle data-i="' + i + '" data-cid="' + esc(c.id) + '" cx="80" cy="80" r="' + R + '" fill="none" stroke="' + serieColor(i) + '" stroke-width="22" stroke-dasharray="' + vis.toFixed(2) + ' ' + (C - vis).toFixed(2) + '" stroke-dashoffset="' + (-ac).toFixed(2) + '" transform="rotate(-90 80 80)" filter="url(#dona-glow)" style="cursor:pointer"/>';
    ac += len; });
  g += '<text x="80" y="76" text-anchor="middle" style="fill:var(--muted);font-size:10px;letter-spacing:.08em">GASTASTE</text><text x="80" y="96" text-anchor="middle" style="fill:var(--ink);font-size:17px;font-weight:600">' + short(total) + '</text>';
  return { total, rows, html:'<div class="chart dona" data-kind="tree"><svg viewBox="0 0 160 160" role="img" aria-label="Proporción del gasto por categoría">' + g + '</svg><div class="dona-lg">' +
    items.map((c, i) => '<button type="button" data-cid="' + esc(c.id) + '"><i style="background:' + serieColor(i) + ';box-shadow:0 0 8px ' + serieColor(i) + '"></i><span>' + esc((c.emoji ? c.emoji + ' ' : '') + c.name) + '</span><b>' + (c.v / total < .005 ? '<1' : Math.round(c.v / total * 100)) + '%</b></button>').join('') + '</div></div>' };
}
function chartCategorias(p){
  const pm = spentByParent(period(ui.offset - 1), 'gasto'), d = donaCategorias(p);
  let out = '<section class="card"><div class="card-h"><h2>En qué se va</h2><span class="aside num">' + money(d ? d.total : 0) + '</span></div>';
  if (!d) return out + '<div class="empty">Sin gastos en este periodo.</div></section>';
  const rows = d.rows;
  out += d.html + '<div>';
  for (const [id, x] of rows) {
    const c = cat(id), open = ui.open.has(id), pv = pm[id] ? pm[id].total : 0;
    let dl; if (!pv) dl = '<span class="delta muted">Nuevo</span>';
    else { const d = (x.total - pv) / pv; dl = Math.abs(d) < .05 ? '<span class="delta muted">≈ igual</span>' : '<span class="delta ' + (d > 0 ? 'neg' : 'pos') + '">' + (d > 0 ? '↑ ' : '↓ ') + Math.round(Math.abs(d) * 100) + '%</span>'; }
    out += '<button class="catrow" data-open="' + esc(id) + '" aria-expanded="' + open + '"><div class="catline"><span class="em">' + esc(c ? c.emoji : '•') + '</span><span class="nm">' + esc(c ? c.name : 'Sin categoría') + '</span>' + dl + '<span class="am num">' + money(x.total) + '</span></div>';
    if (open) out += '<div class="subs">' + notasDe(p, id).map(([n, v, k]) => '<div><span>' + esc(n) + (k > 1 ? ' <small class="muted">×' + k + '</small>' : '') + '</span><span class="num">' + money(v) + '</span></div>').join('') + '</div>';
    out += '</button>';
  }
  return out + '</div><p class="insight">Toca una categoría para ver en qué se fue, según las notas de tus gastos. La flecha compara con el periodo anterior.</p></section>';
}

/* ----- presupuestos con ritmo ----- */
function chartPresupuestos(p){
  const pl = planFor(p);
  let buds = Object.entries(S.budgets || {}).filter(([id]) => { const c = cat(id); return c && c.type === 'gasto' && !c.parentId; });
  let PR = null;
  if (pl) { PR = planReal(pl, p); buds = pl.items.filter(isGastoItem).map(i => [i.id, itemBudget(pl, i, p)]); }
  if (!buds.length) return '<section class="card"><div class="card-h"><h2>Presupuestos</h2><button class="pill" data-go="ajustes" data-sec="presupuesto">Definir</button></div><div class="empty">Aún no tienes presupuestos por categoría.</div></section>';
  const m = spentByParent(p, 'gasto'), N = daysIn(p), ti = todayIdx(p);
  const today = iso(new Date()), isCurrent = today >= p.s && today <= p.e, el = isCurrent ? (ti + 1) / N : 1;
  const list = buds.map(([id, b]) => ({ id, b, s:PR ? PR.r[id] : (m[id] && m[id].total) || 0 })).sort((a, c) => c.s / c.b - a.s / a.b);
  let out = '<section class="card"><div class="card-h"><h2>Presupuestos</h2><button class="pill" data-go="' + (pl ? 'plan' : 'ajustes') + '">Editar</button></div>';
  out += '<div class="legend"><span><i class="box" style="background:var(--out)"></i>Gastado</span><span><i style="width:2px;height:12px;border:0;background:var(--ink)"></i>Límite</span>' + (isCurrent ? '<span><span style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid var(--muted)"></span>Dónde deberías ir hoy</span>' : '') + '</div><div>';
  for (const { id, b, s } of list) {
    let c = cat(id); if (pl) { const it = pl.items.find(i => i.id === id), c0 = cat(it.cats[0]); c = { name:it.name, emoji:(c0 && c0.emoji) || '•' }; }
    const mx = Math.max(b, s) * 1.04, ideal = b * el;
    let cls = '', msg;
    if (s > b) { cls = 'neg'; msg = 'Te pasaste ' + money(s - b); }
    else if (s === b) { cls = 'warn'; msg = 'Llegaste al límite'; }
    else if (isCurrent && s > ideal * 1.1 && s > 0) { cls = 'warn'; msg = 'Vas rápido · quedan ' + money(b - s); }
    else msg = 'Quedan ' + money(b - s);
    out += '<div class="bullet"><div class="catline"><span class="em">' + esc(c.emoji) + '</span><span class="nm">' + esc(c.name) + '</span><span class="am num ' + cls + '">' + msg + '</span></div>' +
      '<div class="btrack"><div class="fill ' + cls + '" style="width:' + (s / mx * 100).toFixed(1) + '%"></div><div class="cap" style="left:calc(' + (b / mx * 100).toFixed(1) + '% - 1px)"></div>' + (isCurrent ? '<div class="pace" style="left:' + (ideal / mx * 100).toFixed(1) + '%"></div>' : '') + '</div>' +
      '<div class="meta num"><span>' + money(s) + ' de ' + money(b) + '</span>' + (isCurrent ? '<span>Hoy: ' + money(ideal) + '</span>' : '') + '</div></div>';
  }
  return out + '</div></section>';
}

/* ----- calendario de calor ----- */
function chartCalendario(p){
  const N = daysIn(p), ti = todayIdx(p), daily = dailyExp(p);
  const max = Math.max(1, ...daily.slice(0, Math.max(0, ti + 1)));
  const off = (p.start.getDay() + 6) % 7, todayS = iso(new Date());
  CH.cal = [];
  let cells = ['L','M','M','J','V','S','D'].map(d => '<div class="wd">' + d + '</div>').join('');
  for (let k = 0; k < off; k++) cells += '<div class="c out"></div>';
  for (let i = 0; i < N; i++) {
    const d = new Date(p.start); d.setDate(d.getDate() + i); const v = daily[i];
    if (i > ti) { cells += '<div class="c fut">' + d.getDate() + '</div>'; continue; }
    const pc = v ? Math.round(20 + 80 * (v / max)) : 0;
    CH.cal.push({ title:longDate(d), rows:[[PAL.lima, 'Gastaste', money(v)], [PAL.gris, 'Movimientos', String(daily.counts[i])]] });
    cells += '<div class="c' + (pc > 50 ? ' hi' : '') + (iso(d) === todayS ? ' today' : '') + '" data-i="' + (CH.cal.length - 1) + '" data-day="' + iso(d) + '" role="button" tabindex="0" style="' + (v ? 'background:color-mix(in srgb,var(--brand) ' + pc + '%,var(--surface-2))' : '') + '">' + d.getDate() + '</div>';
  }
  const wsum = new Array(7).fill(0), wcnt = new Array(7).fill(0);
  for (let o = 0; o < 3; o++) { const q = period(ui.offset - o), qi = todayIdx(q); if (qi < 0) continue; const dq = dailyExp(q);
    for (let i = 0; i <= qi; i++) { const d = new Date(q.start); d.setDate(d.getDate() + i); wsum[d.getDay()] += dq[i]; wcnt[d.getDay()]++; } }
  const avg = wsum.map((s, i) => wcnt[i] ? s / wcnt[i] : 0), top = avg.indexOf(Math.max(...avg));
  const zero = daily.slice(0, ti + 1).filter(v => !v).length;
  let ins = avg[top] > 0 ? 'Gastas más los <b>' + DIAL[top].toLowerCase().replace(/([^s])$/, '$1s') + '</b>: ' + money(avg[top]) + ' en promedio ese día.' : '';
  if (ti >= 0) ins += ' Llevas <b>' + zero + (zero === 1 ? ' día' : ' días') + ' sin gastos</b> en este periodo.';
  return '<section class="card"><div class="card-h"><h2>Cuándo gastas</h2><span class="aside">toca un día para ver el detalle</span></div>' + (ins ? '<p class="insight">' + ins + '</p>' : '') +
    '<div class="chart cal" data-kind="cal">' + cells + '</div>' +
    '<div class="scale"><span>Menos</span>' + [0, 30, 55, 80, 100].map(x => '<i style="background:' + (x ? 'color-mix(in srgb,var(--brand) ' + x + '%,var(--surface-2))' : PAL.velo(.04)) + '"></i>').join('') + '<span>Más</span></div></section>';
}

/* ----- entra y sale, seis periodos ----- */
function chartPeriodos(compacto){
  const data = [];
  for (let i = 5; i >= 0; i--) { const q = period(ui.offset - i), t = totalsTuyo(q); data.push({ q, inc:t.inc, exp:t.exp, net:t.inc - t.exp, l:MES[q.end.getMonth()], cur:i === 0 }); }
  const isLive = iso(new Date()) <= data[5].q.e;
  const W = 340, H = 214, L = 8, R = 8, T = 26, Bm = 40, pw = W - L - R, ph = H - T - Bm;
  const hi = Math.max(1, ...data.map(d => d.net)), lo = Math.min(0, ...data.map(d => d.net)), span = (hi - lo) * 1.15 || 1;
  const Y = v => T + (hi * 1.08 - v) / span * ph, y0 = Y(0), cw = pw / data.length, bw = Math.min(34, cw * .56);
  let g = '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y0.toFixed(1) + '" y2="' + y0.toFixed(1) + '" stroke="' + PAL.velo(.18) + '"/>';
  CH.cols = [];
  data.forEach((d, i) => {
    const cx = L + cw * (i + .5), pos = d.net >= 0, top = Math.min(Y(d.net), y0), h = Math.max(2, Math.abs(Y(d.net) - y0));
    const col = pos ? PAL.lima : PAL.rosa, rate = d.inc ? Math.round(d.net / d.inc * 100) : null;
    g += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" fill="' + col + '" fill-opacity="' + (d.cur && isLive ? .45 : .85) + '"' + (d.cur && isLive ? ' stroke="' + col + '" stroke-dasharray="3 3"' : '') + ' style="filter:drop-shadow(0 0 6px ' + col + ')"/>';
    g += '<text x="' + cx.toFixed(1) + '" y="' + (pos ? top - 7 : top + h + 13).toFixed(1) + '" text-anchor="middle" style="fill:' + col + ';font-size:10.5px;font-weight:600">' + (pos ? '+' : '−') + short(Math.abs(d.net)) + '</text>';
    g += '<text x="' + cx.toFixed(1) + '" y="' + (H - 21) + '" text-anchor="middle" style="' + (d.cur ? 'fill:var(--ink);font-weight:600;' : '') + 'font-size:11px">' + d.l + (d.cur && isLive ? '*' : '') + '</text>';
    g += '<text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" style="font-size:9.5px;fill:var(--faint)">' + (rate !== null ? rate + '%' : '') + '</text>';
    g += '<rect data-i="' + i + '" x="' + (L + cw * i).toFixed(1) + '" y="0" width="' + cw.toFixed(1) + '" height="' + H + '" fill="transparent" style="cursor:pointer"/>';
    CH.cols.push({ title:pLabel(d.q) + (d.cur && isLive ? ' (en curso)' : ''), rows:[['var(--in)', 'Entró', money(d.inc)], [PAL.lima, 'Salió', money(d.exp)], [col, pos ? 'Te quedó' : 'Faltó', money(Math.abs(d.net))]] });
  });
  const closed = data.filter(d => !(d.cur && isLive) && d.inc > 0);
  const avgNet = closed.length ? closed.reduce((a, d) => a + d.net, 0) / closed.length : 0;
  const avgRate = closed.length ? Math.round(closed.reduce((a, d) => a + d.net / d.inc, 0) / closed.length * 100) : null;
  const neg = closed.filter(d => d.net < 0), cur = data[5];
  let ins = avgRate !== null ? 'En promedio te quedan <b>' + money(avgNet) + ' al mes</b>, el ' + avgRate + '% de lo que entra.' : '';
  if (neg.length) ins += ' En <b>' + neg.map(d => MESL[d.q.end.getMonth()]).join(' y ') + '</b> gastaste más de lo que entró.';
  if (isLive && cur.inc) ins += ' Este periodo, a falta de ' + (daysIn(cur.q) - todayIdx(cur.q) - 1) + ' días, vas en <b>' + money(cur.net, true) + '</b>.';
  if (compacto) return '<section class="card"><div class="card-h"><h2>Rendimiento</h2><span class="aside">últimos 6 periodos</span></div>' +
    '<div class="chart" data-kind="cols"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Lo que queda cada periodo: ingresos menos gastos">' + g + '</svg></div>' +
    '<div class="legend"><span><i class="box" style="background:' + PAL.lima + '"></i>Te sobró</span><span><i class="box" style="background:' + PAL.rosa + '"></i>Faltó</span></div>' +
    '<button class="foot" type="button" data-go="analisis">Ver el informe completo<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></section>';
  return '<section class="card glow"><div class="card-h"><h2>Cuánto te queda cada mes</h2><span class="aside">últimos 6 periodos</span></div>' + (ins ? '<p class="insight">' + ins + '</p>' : '') +
    '<div class="chart" data-kind="cols"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Lo que queda cada periodo: ingresos menos gastos">' + g + '</svg></div>' +
    '<div class="legend"><span><i class="box" style="background:' + PAL.lima + '"></i>Te sobró</span><span><i class="box" style="background:' + PAL.rosa + '"></i>Gastaste más de lo que entró</span></div>' +
    '<p class="note" style="padding:0">Cada barra es lo que entró menos lo que gastaste. Debajo del mes, el porcentaje de lo que entró que te quedó.' + (isLive ? ' * Periodo en curso.' : '') + ' Toca una barra para ver el detalle.</p></section>';
}

/* cómo vas este periodo, en una frase y una barra: cuánto de lo que entró ya se gastó */
function flowCard(p){
  const { inc, exp } = totalsTuyo(p), rate = inc ? Math.round((inc - exp) / inc * 100) : null, pct = inc ? Math.round(exp / inc * 100) : null;
  const saleW = inc ? Math.min(100, exp / inc * 100) : (exp ? 100 : 0), isCur = iso(new Date()) <= p.e;
  const frase = !inc ? (exp ? 'Este periodo no has registrado ingresos: llevas <b>' + money(exp) + '</b> gastados.' : 'Aún no hay movimientos en este periodo.')
    : exp > inc ? '<b class="neg">Gastaste ' + money(exp - inc) + ' más de lo que entró.</b> Ese faltante salió de lo que ya tenías.'
    : (isCur ? 'Llevas gastado ' : 'Gastaste ') + 'el <b>' + pct + '%</b> de lo que entró. ' + (isCur ? 'Te quedan ' : 'Te quedaron ') + '<b class="pos">' + money(inc - exp) + '</b>.';
  return '<section class="card"><div class="card-h"><h2>Cómo vas</h2><span class="aside">' + (rate !== null ? 'Te queda el ' + Math.max(0, rate) + '%' : '') + '</span></div>' +
    '<p class="insight" style="margin:0 0 10px">' + frase + '</p>' +
    '<div class="in-top"><span>Entró</span><b class="num">' + money(inc) + '</b></div>' +
    '<div class="flowbar" aria-hidden="true"><i style="width:' + saleW.toFixed(1) + '%;min-width:' + (saleW > 0 ? 6 : 0) + 'px;background:var(--out);box-shadow:0 0 12px -1px var(--out)"></i><i style="flex:1;background:var(--in);box-shadow:0 0 12px -1px var(--in)"></i></div>' +
    '<div class="stats3 two-col"><div><span><i style="background:var(--out)"></i>Gastaste' + (inc ? ' · ' + pct + '%' : '') + '</span><b class="num">' + money(exp) + '</b></div><div><span><i style="background:var(--in)"></i>' + (inc - exp < 0 ? 'Faltó' : 'Te queda') + (inc && inc >= exp ? ' · ' + (100 - pct) + '%' : '') + '</span><b class="num' + (inc - exp < 0 ? ' neg' : '') + '">' + money(Math.abs(inc - exp)) + '</b></div></div>' +
    '<p class="note" style="padding:0;margin:8px 0 0">En la barra, lo rojo es lo gastado y lo verde lo que queda. Lo que pasas a tus ahorros no es gasto: sigue contando como lo que te queda.</p></section>';
}
function vAnalisis(p){
  const { exp } = totalsTuyo(p);
  if (!S.transactions.some(t => t.type === 'gasto')) return '<div class="hello"><h1>Análisis</h1><p>En qué se va tu plata</p></div>' +
    '<section class="card vacio"><h2>Aquí vas a ver en qué se te va la plata</h2><p class="insight">Cuando registres tus gastos, esta pantalla te muestra cuánto gastas por categoría, si vas más rápido de lo que alcanza y cómo te va frente al mes pasado.</p>' +
    '<button class="btn accent block" data-paso="gasto">Registrar mi primer gasto</button></section>';
  return '<div class="hello"><h1>Análisis</h1><p>' + money(exp) + ' gastados del ' + fmtShort(p.start) + ' al ' + fmtShort(p.end) + '</p></div>' +
    flowCard(p) + chartRitmo(p) + chartCategorias(p) + (planFor(p) ? '' : chartPresupuestos(p)) + chartCalendario(p) + chartPeriodos();
}
