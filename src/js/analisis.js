/* Análisis: gráficas de ritmo, categorías, presupuestos, calendario y periodos. */
/* ----- ritmo: acumulado o diario -----
   Siempre con su leyenda: lo que llevas gastado en rojo, el ritmo ideal en gris punteado, el tope (presupuesto o,
   sin plan, lo que entró) en blanco y el cierre si sigues así, en rojo si te pasas o en verde si alcanza.
   Si va bien o mal lo dice solo el círculo de arriba (mesCirculo, mes.js): aquí van las cifras. */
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
  if (ti < 0) return '<section class="ritmo' + (isDesk() ? ' card' : '') + '">' + head + '<div class="empty">Este periodo aún no empieza.</div></section>';
  const TP = ritmoTope(p), B = TP.B, bud = TP.bud, dc = dailyExp(p, bud ? 'var' : false), pp = period(ui.offset - 1), dp = dailyExp(pp, bud ? 'var' : false);
  const isCur = iso(new Date()) <= p.e;
  const cumc = cum(dc), spent = cumc[ti], ideal = B * (ti + 1) / N;
  const daysLeft = N - ti - 1;
  const proj = !isCur ? spent : spent + (spent / (ti + 1)) * daysLeft, pasa = B > 0 && proj > B;
  const colProj = pasa ? PAL.rosa : PAL.turquesa;
  const cifras = B > 0
    ? '<div class="stats3"><div><span>' + (isCur ? 'Llevas' : 'Gastaste') + '</span><b class="num gas">' + money(spent) + '</b></div>' + (isCur ? '<div><span>Ideal a hoy</span><b class="num">' + money(ideal) + '</b></div><div><span>Si sigues así</span><b class="num ' + (pasa ? 'gas' : '') + '">' + money(proj) + '</b></div>' : '<div><span>' + TP.nombre + '</span><b class="num">' + money(B) + '</b></div>') + '</div>'
    : '<p class="insight">Registra tus ingresos o arma tu Plan para comparar.</p>';
  const desk = isDesk(), W = desk ? GR.ritmo.W : 340, H = desk ? GR.ritmo.H : 210, L = 40, R = 12, T = 18, Bm = 24, caja = '<section class="ritmo' + (desk ? ' card' : '') + '">', pw = W - L - R, ph = H - T - Bm;
  const X = i => L + (N <= 1 ? 0 : i * pw / (N - 1)), xb = i => L + (i + .5) * pw / N;
  let g = '<defs><linearGradient id="gLleva" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + PAL.rosa + '" stop-opacity=".22"/><stop offset="1" stop-color="' + PAL.rosa + '" stop-opacity="0"/></linearGradient><linearGradient id="gLinea" gradientUnits="userSpaceOnUse" x1="' + L + '" y1="0" x2="' + (W - R) + '" y2="0"><stop offset="0" stop-color="' + PAL.rojo + '"/><stop offset=".55" stop-color="' + PAL.rosa + '"/><stop offset="1" stop-color="' + PAL.naranja + '"/></linearGradient></defs>', maxY, Y;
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
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(B).toFixed(1) + '" y2="' + Y(B).toFixed(1) + '" stroke="' + PAL.tinta + '" stroke-opacity=".55" stroke-width="1.4"/>' +
        '<text x="' + (desk ? W - R : L + 4) + '" y="' + (Y(B) - 5).toFixed(1) + '"' + (desk ? ' text-anchor="end"' : '') + ' style="fill:' + PAL.tinta + ';font-size:10px">' + TP.nombre + ' ' + short(B) + '</text>';
      g += '<path d="M' + X(0) + ',' + Y(0) + ' L' + X(N - 1) + ',' + Y(B).toFixed(1) + '" stroke="' + PAL.gris + '" stroke-opacity=".8" stroke-width="1.4" stroke-dasharray="3 4" fill="none"/>';
      legend.push(lgLinea(PAL.rosa, 'grueso', 'Lo que llevas'), lgLinea(PAL.gris, 'dash', 'Ritmo ideal'), lgLinea(PAL.velo(.55), '', TP.nombre));
      if (isCur && daysLeft > 0) legend.push(lgLinea(colProj, 'dot', 'Si sigues así'));
    } else legend.push(lgLinea(PAL.rosa, 'grueso', 'Lo que llevas'));
    if (prev.length) { g += '<path d="' + mono(prev.map((v, i) => [X(i), Y(v)])) + '" stroke="' + PAL.velo(.3) + '" stroke-width="1.5" fill="none"/>'; legend.push(lgLinea(PAL.velo(.35), '', 'Mes pasado')); }
    const cp = mono(cur.map((v, i) => [X(i), Y(v)]));
    g += '<path d="' + cp + ' L' + X(cur.length - 1).toFixed(1) + ',' + Y(0) + ' L' + X(0) + ',' + Y(0) + ' Z" fill="url(#gLleva)"/>';
    g += '<path d="' + cp + '" stroke="url(#gLinea)" stroke-width="2.8" fill="none" stroke-linecap="round"/>';
    const ex = X(ti), ey = Y(spent);
    if (B > 0 && isCur && daysLeft > 0) {
      g += '<path d="M' + ex.toFixed(1) + ',' + ey.toFixed(1) + ' L' + X(N - 1).toFixed(1) + ',' + Y(proj).toFixed(1) + '" stroke="' + colProj + '" stroke-width="1.8" stroke-dasharray="1.5 3.5" stroke-linecap="round" fill="none"/>' +
        '<circle cx="' + X(N - 1).toFixed(1) + '" cy="' + Y(proj).toFixed(1) + '" r="3.2" fill="' + colProj + '"/>' +
        '<text x="' + (X(N - 1) - 4).toFixed(1) + '" y="' + (ex > X(N - 1) - 130 && Math.abs(Y(proj) + (pasa ? -8 : 14) - (ey - 23)) < 20 ? Math.max(ey, Y(proj)) + 17 : Y(proj) + (desk ? -10 : pasa ? -8 : 14)).toFixed(1) + '" text-anchor="end" style="font-size:9.5px;fill:' + colProj + '">cierre ' + short(proj) + '</text>'; }
    /* la marca de hoy: punto en la línea y globo con el valor */
    const txt = (isCur ? 'Hoy ' : '') + short(spent), tw = txt.length * 6.4 + 16, bx = Math.max(L + tw / 2, Math.min(W - R - tw / 2, ex)), by = Math.max(3, ey - 33);
    g += '<circle cx="' + ex.toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="4.5" fill="' + PAL.tinta + '" stroke="' + PAL.rosa + '" stroke-width="2.5"/>' +
      '<g><rect x="' + (bx - tw / 2).toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + tw.toFixed(1) + '" height="20" rx="5" fill="' + PAL.rosa + '"/><path d="M' + (ex - 4).toFixed(1) + ',' + (by + 20).toFixed(1) + 'h8l-4,5z" fill="' + PAL.rosa + '"/>' +
      '<text x="' + bx.toFixed(1) + '" y="' + (by + 14).toFixed(1) + '" text-anchor="middle" style="fill:' + PAL.tinta + ';font-size:10.5px;font-weight:600">' + txt + '</text></g>';
  } else {
    /* día a día: lo gastado cada día, en barras; la línea punteada es lo que alcanza por día */
    cur = dc.slice(0, ti + 1); if (showPrev) prev = dp.slice(0, N);
    const porDia = B > 0 ? B / N : 0;
    maxY = Math.max(1, ...cur, ...prev, porDia) * 1.1; Y = v => T + ph - v / maxY * ph;
    g += axis(xb);
    const bw = Math.max(3, pw / N - 3);
    cur.forEach((v, i) => { if (!v) return; const sobre = porDia && v > porDia;
      g += '<rect x="' + (xb(i) - bw / 2).toFixed(1) + '" y="' + Y(v).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (Y(0) - Y(v)).toFixed(1) + '" rx="2.5" fill="' + PAL.rosa + '" opacity="' + (sobre ? 1 : .45) + '"/>'; });
    if (porDia) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(porDia).toFixed(1) + '" y2="' + Y(porDia).toFixed(1) + '" stroke="' + PAL.gris + '" stroke-width="1.4" stroke-dasharray="3 4"/><text x="' + (W - R) + '" y="' + (Y(porDia) - 5).toFixed(1) + '" text-anchor="end" style="font-size:9.5px">alcanza ' + short(porDia) + ' por día</text>';
    if (prev.length) g += '<path d="' + mono(prev.map((v, i) => [xb(i), Y(v)])) + '" stroke="' + PAL.velo(.3) + '" stroke-width="1.3" fill="none"/>';
    legend.push('<span><i class="box" style="background:' + PAL.rosa + ';opacity:.45"></i>Gasto del día</span>');
    if (porDia) legend.push('<span><i class="box" style="background:' + PAL.rosa + '"></i>Más de lo que alcanza</span>', lgLinea(PAL.gris, 'dash', 'Lo que alcanza por día'));
    if (prev.length) legend.push(lgLinea(PAL.velo(.35), '', 'Mes pasado'));
  }
  g += '<g id="xh" style="display:none"><line y1="' + T + '" y2="' + (T + ph) + '" stroke="' + PAL.tinta + '" stroke-opacity=".3" stroke-dasharray="3 4"/><circle r="5.5" fill="' + PAL.rosa + '" stroke="' + PAL.superficie + '" stroke-width="2" class="d1"/><circle r="3.5" fill="' + PAL.gris + '" stroke="' + PAL.superficie + '" stroke-width="2" class="d2"/></g>';
  g += '<rect x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '" fill="transparent"/>';
  CH.ritmo = { N, cur, prev, B, ref:mode === 'acum' ? B : B / N, mode, X:mode === 'acum' ? X : xb, Y, W, L, pw, p };
  const avg = cur.reduce((a, v) => a + v, 0) / (ti + 1);
  const foot = '<p class="note">' + (mode === 'dia' ? 'Promedio: <b>' + money(avg) + '</b> por día' + (B > 0 ? ' (te alcanza para ' + money(B / N) + '). ' : '. ') : bud ? 'Solo cuenta los gastos variables de tu Plan. ' : '') + 'Toca la gráfica para ver cada día.</p>';
  return caja + head + cifras + '<div class="legend">' + legend.join('') + '</div>' +
    '<div class="chart" data-kind="ritmo"' + (desk ? ' data-gr="ritmo"' : '') + '><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Ritmo del gasto del periodo">' + g + '</svg></div>' + foot +
    '<button class="pill" data-ritprev aria-pressed="' + showPrev + '" style="align-self:flex-start">' + (showPrev ? 'Ocultar mes pasado' : 'Comparar con el mes pasado') + '</button></section>';
}

/* ----- presupuestos con ritmo ----- */
function chartPresupuestos(p){
  const pl = planFor(p);
  let buds = Object.entries(S.budgets || {}).filter(([id]) => { const c = cat(id); return c && c.type === 'gasto' && !c.parentId; });
  let PR = null;
  if (pl) { PR = planReal(pl, p); buds = pl.items.filter(isGastoItem).map(i => [i.id, itemBudget(pl, i, p)]); }
  if (!buds.length) return '<section data-tono="plan" class="card"><div class="card-h"><h2>Presupuestos</h2><button class="pill" data-go="ajustes" data-sec="presupuesto">Definir</button></div><div class="empty">Aún no tienes presupuestos por categoría.</div></section>';
  const m = spentByParent(p, 'gasto'), N = daysIn(p), ti = todayIdx(p);
  const today = iso(new Date()), isCurrent = today >= p.s && today <= p.e, el = isCurrent ? (ti + 1) / N : 1;
  const list = buds.map(([id, b]) => ({ id, b, s:PR ? PR.r[id] : (m[id] && m[id].total) || 0 })).sort((a, c) => c.s / c.b - a.s / a.b);
  let out = '<section data-tono="plan" class="card"><div class="card-h"><h2>Presupuestos</h2><button class="pill" data-go="' + (pl ? 'plan' : 'ajustes') + '">Editar</button></div>';
  out += '<div class="legend"><span><i class="box" style="background:var(--brand)"></i>Gastado</span><span><i style="width:2px;height:12px;border:0;background:var(--ink)"></i>Límite</span>' + (isCurrent ? '<span><span style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid var(--muted)"></span>Dónde deberías ir hoy</span>' : '') + '</div><div class="buds" style="--n:@n">';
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
  return out.replace('@n', list.length % 3 && list.length % 2 === 0 || list.length < 3 ? Math.min(2, list.length) : 3) + '</div></section>';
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
    CH.cal.push({ title:longDate(d), rows:[[PAL.rosa, 'Gastaste', money(v)], [PAL.gris, 'Movimientos', String(daily.counts[i])]] });
    cells += '<div class="c' + (pc >= 72 ? ' hi' : '') /* a partir de ahí el fondo es claro y el número va en negro */ + (iso(d) === todayS ? ' today' : '') + '" data-i="' + (CH.cal.length - 1) + '" data-day="' + iso(d) + '" role="button" tabindex="0" style="' + (v ? 'background:color-mix(in srgb,var(--coral) ' + pc + '%,var(--surface-2))' : '') + '">' + d.getDate() + '</div>';
  }
  const wsum = new Array(7).fill(0), wcnt = new Array(7).fill(0);
  for (let o = 0; o < 3; o++) { const q = period(ui.offset - o), qi = todayIdx(q); if (qi < 0) continue; const dq = dailyExp(q);
    for (let i = 0; i <= qi; i++) { const d = new Date(q.start); d.setDate(d.getDate() + i); wsum[d.getDay()] += dq[i]; wcnt[d.getDay()]++; } }
  const avg = wsum.map((s, i) => wcnt[i] ? s / wcnt[i] : 0), top = avg.indexOf(Math.max(...avg));
  const zero = daily.slice(0, ti + 1).filter(v => !v).length;
  let ins = avg[top] > 0 ? 'Gastas más los <b>' + DIAL[top].toLowerCase().replace(/([^s])$/, '$1s') + '</b> (' + money(avg[top]) + ' en promedio).' : '';
  if (ti >= 0) ins += ' <b>' + zero + (zero === 1 ? ' día' : ' días') + ' sin gastos</b>.';
  return '<section class="card"><div class="card-h"><h2>Cuándo gastas</h2><span class="aside">toca un día</span></div>' + (ins ? '<p class="insight">' + ins + '</p>' : '') +
    '<div class="chart cal" data-kind="cal">' + cells + '</div>' + constanciaResumen(p) +
    '<div class="scale"><span>Menos</span>' + [0, 30, 55, 80, 100].map(x => '<i style="background:' + (x ? 'color-mix(in srgb,var(--coral) ' + x + '%,var(--surface-2))' : PAL.velo(.04)) + '"></i>').join('') + '<span>Más</span></div></section>';
}

/* ----- entra y sale, periodo a periodo: seis en el celular, doce en el tablero ----- */
function periodosSvg(ps, W, H){
  const data = ps.map((q, i) => { const t = totalsTuyo(q); return { q, inc:t.inc, exp:t.exp, net:t.inc - t.exp, l:MES[q.end.getMonth()], cur:i === ps.length - 1 }; });
  const isLive = iso(new Date()) <= data[data.length - 1].q.e;
  const L = 8, R = 8, T = 26, Bm = 40, pw = W - L - R, ph = H - T - Bm;
  const hi = Math.max(1, ...data.map(d => d.net)), lo = Math.min(0, ...data.map(d => d.net)), span = (hi - lo) * 1.15 || 1;
  const Y = v => T + (hi * 1.08 - v) / span * ph, y0 = Y(0), cw = pw / data.length, bw = Math.min(W > 400 ? 56 : 34, cw * .56);
  let g = '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y0.toFixed(1) + '" y2="' + y0.toFixed(1) + '" stroke="' + PAL.velo(.18) + '"/>';
  CH.cols = [];
  data.forEach((d, i) => {
    const cx = L + cw * (i + .5), pos = d.net >= 0, top = Math.min(Y(d.net), y0), h = Math.max(2, Math.abs(Y(d.net) - y0));
    const col = pos ? PAL.turquesa : PAL.naranja, rate = d.inc ? Math.round(d.net / d.inc * 100) : null;
    g += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" fill="' + col + '" fill-opacity="' + (d.cur && isLive ? .45 : .85) + '"' + (d.cur && isLive ? ' stroke="' + col + '" stroke-dasharray="3 3"' : '') + '/>';
    g += '<text x="' + cx.toFixed(1) + '" y="' + (pos ? top - 7 : top + h + 13).toFixed(1) + '" text-anchor="middle" style="fill:' + col + ';font-size:10.5px;font-weight:600">' + (pos ? '+' : '−') + short(Math.abs(d.net)) + '</text>';
    g += '<text x="' + cx.toFixed(1) + '" y="' + (H - 21) + '" text-anchor="middle" style="' + (d.cur ? 'fill:var(--ink);font-weight:600;' : '') + 'font-size:11px">' + d.l + (d.cur && isLive ? '*' : '') + '</text>';
    g += '<text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" style="font-size:9.5px;fill:var(--faint)">' + (rate !== null ? rate + '%' : '') + '</text>';
    g += '<rect data-i="' + i + '" x="' + (L + cw * i).toFixed(1) + '" y="0" width="' + cw.toFixed(1) + '" height="' + H + '" fill="transparent" style="cursor:pointer"/>';
    CH.cols.push({ title:pLabel(d.q) + (d.cur && isLive ? ' (en curso)' : ''), rows:[['var(--in)', 'Entró', money(d.inc)], [PAL.rosa, 'Salió', money(d.exp)], [col, pos ? 'Te quedó' : 'Faltó', money(Math.abs(d.net))]] });
  });
  return { data, isLive, svg:'<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Lo que queda cada periodo: ingresos menos gastos">' + g + '</svg>' };
}
function chartPeriodos(){
  const { data, isLive, svg } = periodosSvg([5, 4, 3, 2, 1, 0].map(i => period(ui.offset - i)), 340, 214);
  const closed = data.filter(d => !(d.cur && isLive) && d.inc > 0);
  const avgNet = closed.length ? closed.reduce((a, d) => a + d.net, 0) / closed.length : 0;
  const avgRate = closed.length ? Math.round(closed.reduce((a, d) => a + d.net / d.inc, 0) / closed.length * 100) : null;
  let ins = avgRate !== null ? (avgNet < 0 ? 'En promedio te faltan <b>' : 'En promedio te quedan <b>') + money(Math.abs(avgNet)) + '</b> al mes (' + avgRate + '%).' : '';
  return '<section class="card"><div class="card-h"><h2>Cuánto te queda cada mes</h2><span class="aside">últimos 6 periodos</span></div>' + (ins ? '<p class="insight">' + ins + '</p>' : '') +
    '<div class="chart" data-kind="cols">' + svg + '</div>' +
    '<div class="legend"><span><i class="box" style="background:' + PAL.turquesa + '"></i>Te sobró</span><span><i class="box" style="background:' + PAL.naranja + '"></i>Te faltó</span></div>' +
    '<p class="note">El % es la parte de lo que entró que te quedó.' + (isLive ? ' * En curso.' : '') + '</p></section>';
}

/* ----- patrimonio: lo tuyo en tus cuentas, menos lo que debes y más lo que te deben, al cierre de cada periodo -----
   Se trae del Caudal original (28 dic). Sale de sumar todas las cuentas a la vista con las de deudas, así la plata de otras
   personas nunca cuenta como tuya. Una cuenta oculta solo suma si guarda plata de otros, porque esa sí se resta en las deudas */
const GR = { ritmo:{ W:700, H:300 }, patri:{ W:800, H:230 }, cols:{ W:800, H:230 }, saldo:{ W:600, H:280 } }; /* tamaños en computador (tablero.js) */
const PATRI = { ps:[], v:[] };
function patrimonioDatos(){
  const ps = xPeriodos(), hoy = iso(new Date()), aj = ajenaPorCuenta(), accs = S.accounts.filter(a => !a.hidden || esDeuda(a) || (aj[a.id] || {}).v);
  return { ps, v:ps.map(q => { const b = q.e < hoy ? balances(q.e) : balances(); return accs.reduce((s, a) => s + (b[a.id] || 0), 0); }) };
}
const signoCorto = v => (v < 0 ? '−' : '') + short(Math.abs(v));
function patrimonioSvg(W, H){
  const { ps, v } = PATRI, n = v.length, L = 44, R = 8, T = 16, B = 24, cw = (W - L - R) / n, hi = Math.max(1, ...v) * 1.08, lo = Math.min(0, ...v) * 1.08;
  const Y = x => T + (hi - x) / (hi - lo) * (H - T - B), X = i => L + cw * (i + .5), pts = v.map((x, i) => X(i).toFixed(1) + ',' + Y(x).toFixed(1)).join(' '), y0 = Y(0).toFixed(1), step = niceStep((hi - lo) / 4);
  CH.patri = ps.map((q, i) => ({ title:pLabel(q), rows:[[PAL.turquesa, 'Patrimonio', signo(v[i])]].concat(i ? [[PAL.gris, 'Cambio', money(v[i] - v[i - 1], true)]] : []) }));
  let g = ''; for (let x = Math.ceil(lo / step) * step; x <= hi; x += step) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(x).toFixed(1) + '" y2="' + Y(x).toFixed(1) + '" stroke="' + PAL.velo(x ? .06 : .18) + '"/><text x="' + (L - 6) + '" y="' + (Y(x) + 3.5).toFixed(1) + '" text-anchor="end">' + (x ? signoCorto(x) : '0') + '</text>';
  g += '<polygon points="' + X(0).toFixed(1) + ',' + y0 + ' ' + pts + ' ' + X(n - 1).toFixed(1) + ',' + y0 + '" fill="' + PAL.turquesa + '" fill-opacity=".12"/><polyline points="' + pts + '" fill="none" stroke="' + PAL.turquesa + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
  v.forEach((x, i) => { const act = i === n - 1; g += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(x).toFixed(1) + '" r="' + (act ? 5 : 3) + '" fill="' + (act ? PAL.tinta : PAL.turquesa) + '"' + (act ? ' stroke="' + PAL.turquesa + '" stroke-width="2.5"' : '') + '/><text x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" style="font-size:11px' + (act ? ';fill:var(--ink);font-weight:600' : '') + '">' + (cw < 30 && (n - 1 - i) % 2 ? '' : MES[ps[i].end.getMonth()]) + '</text>' +
    '<rect data-i="' + i + '" x="' + (L + cw * i).toFixed(1) + '" y="0" width="' + cw.toFixed(1) + '" height="' + H + '" fill="transparent"/>'; });
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Tu patrimonio al cierre de cada periodo">' + g + '</svg>';
}
function patrimonioCard(){
  const d = patrimonioDatos(), n = d.v.length, desk = isDesk(); if (n < 2) return '';
  PATRI.ps = d.ps; PATRI.v = d.v; const v = d.v, c = tbCifra;
  return '<section class="card"><div class="card-h"><h2>Tu patrimonio</h2><span class="aside">al cierre de cada periodo</span></div><div class="tb-g"><div class="tb-c">' +
    c(ui.offset ? 'Al cierre' : 'Hoy', signo(v[n - 1]), 'ya restado lo que debes') + c('En ' + plural(n - 1, 'periodo', 'periodos'), money(v[n - 1] - v[0], true), 'desde ' + MESL[d.ps[0].end.getMonth()]) + c('Frente al anterior', money(v[n - 1] - v[n - 2], true), 'era ' + signo(v[n - 2])) +
    '</div><div class="chart" data-kind="patri"' + (desk ? ' data-gr="patri"' : '') + '>' + (desk ? patrimonioSvg(GR.patri.W, GR.patri.H) : patrimonioSvg(340, 190)) + '</div></div></section>';
}

const hayGastos = () => S.transactions.some(t => t.type === 'gasto');
function vAnalisis(p){
  if (!hayGastos()) return '<div class="hello"><h1>Análisis</h1><p>En qué se va tu plata</p></div>' +
    '<section class="card vacio"><h2>Aquí vas a ver en qué se te va la plata</h2><p class="insight">Cuando registres tus gastos, esta pantalla te muestra cuánto gastas por categoría, si vas más rápido de lo que alcanza y cómo te va frente al mes pasado.</p>' +
    '<button class="btn accent block" data-paso="gasto">Registrar mi primer gasto</button></section>';
  return '<div class="hello"><h1>Análisis</h1><p>Del ' + fmtShort(p.start) + ' al ' + fmtShort(p.end) + ' · solo tu plata</p></div>' + mesCirculo(p) + chartRitmo(p) + mismoDiaCard(p) + cuidarCard(p, 3) + (planFor(p) ? '' : chartPresupuestos(p)) + chartCalendario(p) + diasCaros(p, 3) + chartPeriodos() + patrimonioCard();
}
