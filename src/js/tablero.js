/* Tablero de Inicio, con el diseño de la referencia de Yeferson (panel oscuro con rejilla de circuito y verde neón):
   - kpiCards: cuatro indicadores (Entró, Salió, Te quedó, Disponible) con su cambio y una mini línea.
   - crecCard: "Lo que te queda" acumulado día a día (ingresos tuyos menos gastos) con línea brillante y relleno,
     y rango Periodo / 3M / 6M / 1A, como la gráfica de crecimiento de la referencia.
   - donaCard: En qué se va (dona) con su leyenda y botón al detalle.
   Todo cuenta solo tu plata (totalsTuyo / esDeOtros). Las gráficas usan PAL (paleta.js) y var(--...). */

/* ingresos y gastos tuyos de cada día de un rango (desde, hasta en AAAA-MM-DD): { inc:[], exp:[], dias:[Date] } */
function diasTuyo(desde, hasta){
  const d0 = parseISO(desde), n = Math.max(1, Math.round((parseISO(hasta) - d0) / 864e5) + 1), inc = new Array(n).fill(0), exp = new Array(n).fill(0);
  for (const t of S.transactions) { if (t.date < desde || t.date > hasta || esDeOtros(t)) continue;
    const i = Math.round((parseISO(t.date) - d0) / 864e5); if (i < 0 || i >= n) continue;
    if (t.type === 'ingreso') inc[i] += t.amount; else if (t.type === 'gasto') exp[i] += t.amount; }
  const dias = Array.from({ length:n }, (_, i) => { const d = new Date(d0); d.setDate(d.getDate() + i); return d; });
  return { inc, exp, dias };
}
/* mini línea para un indicador: brilla en el color dado */
function sparkSVG(vals, color){
  if (!vals.length || vals.every(v => v === vals[0])) vals = [0, 0];
  const W = 86, H = 30, lo = Math.min(...vals), hi = Math.max(...vals), sp = hi - lo || 1;
  const pts = vals.map((v, i) => [2 + i * (W - 4) / Math.max(1, vals.length - 1), H - 3 - (v - lo) / sp * (H - 6)]);
  return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><path d="' + mono(pts) + '" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round" style="filter:drop-shadow(0 0 4px ' + color + ')"/></svg>';
}
const kpiDelta = (v, base, menosEsBueno) => { if (!base) return '';
  const d = Math.round((v - base) / base * 100); if (!d) return '<span class="kd muted">= que el periodo anterior</span>';
  const bueno = menosEsBueno ? d < 0 : d > 0;
  return '<span class="kd ' + (bueno ? 'pos' : 'neg') + '">' + (d > 0 ? '↑ ' : '↓ ') + Math.abs(d) + '%</span><span class="kd2">vs. periodo anterior</span>'; };
const ICO_BILLETERA = '<svg class="kico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 14.5h2"/><path d="M6 6l9-3 1.5 3"/></svg>';
function kpiCards(p){
  const { inc, exp } = totalsTuyo(p), ti = Math.max(0, todayIdx(p)), pp = period(ui.offset - 1);
  const hasta = iso(new Date(pp.start.getTime() + ti * 864e5)), D = diasTuyo(p.s, p.e), Dp = diasTuyo(pp.s, hasta < pp.e ? hasta : pp.e);
  const sum = a => a.reduce((s, v) => s + v, 0), pInc = sum(Dp.inc), pExp = sum(Dp.exp);
  const ci = cum(D.inc).slice(0, ti + 1), ce = cum(D.exp).slice(0, ti + 1), cn = ci.map((v, i) => v - ce[i]);
  const queda = inc - exp, rate = inc ? Math.round(queda / inc * 100) : null, disp = dispTotal(balances());
  const k = (lbl, val, sub, extra, cls) => '<div class="kpi"><div class="kpi-h"><span class="label">' + lbl + '</span>' + extra + '</div><b class="num ' + (cls || '') + '">' + val + '</b><small>' + sub + '</small></div>';
  return '<div class="kpis">' +
    k('Entró', money(inc), kpiDelta(inc, pInc) || 'En este periodo', sparkSVG(ci, PAL.lima)) +
    k('Salió', money(exp), kpiDelta(exp, pExp, true) || 'Día ' + (ti + 1) + ' de ' + daysIn(p), sparkSVG(ce, PAL.rosa)) +
    k('Te quedó', money(queda), rate !== null ? '<span class="kd ' + (queda < 0 ? 'neg' : 'pos') + '">' + (queda < 0 ? '↓ ' : '↑ ') + Math.abs(rate) + '%</span><span class="kd2">de lo que entró</span>' : 'Sin ingresos registrados', sparkSVG(cn, queda < 0 ? PAL.rosa : PAL.lima), queda < 0 ? 'neg' : '') +
    k('Disponible', money(disp), 'Tuyo para gastar · <button class="lnk" data-go="cuentas">ver cuentas</button>', ICO_BILLETERA) + '</div>';
}

/* ----- lo que te queda, acumulado: la gráfica grande del tablero ----- */
const CREC_RANGOS = [[1, 'Periodo'], [3, '3M'], [6, '6M'], [12, '1A']];
function crecCard(p){
  const k = ui.crec || 1, q0 = period(ui.offset - (k - 1)), today = iso(new Date()), hasta = p.e < today ? p.e : today;
  const head = '<div class="card-h"><h2>Lo que te queda</h2><div class="rng" role="group" aria-label="Rango">' + CREC_RANGOS.map(([n, l]) => '<button type="button" data-crec="' + n + '" aria-pressed="' + (k === n) + '">' + l + '</button>').join('') + '</div></div>';
  if (hasta < q0.s) return '<section class="card crec">' + head + '<div class="empty">Este periodo aún no empieza.</div></section>';
  const D = diasTuyo(q0.s, hasta), net = cum(D.inc.map((v, i) => v - D.exp[i])), inc = D.inc.reduce((s, v) => s + v, 0), fin = net[net.length - 1] || 0;
  const rate = inc ? Math.round(fin / inc * 100) : null;
  const W = isDesk() ? 640 : 360, H = isDesk() ? 230 : 200, L = isDesk() ? 52 : 42, R = 12, T = 14, Bm = 24, pw = W - L - R, ph = H - T - Bm, N = net.length;
  let hi = Math.max(0, ...net), lo = Math.min(0, ...net); if (hi === lo) hi = lo + 1;
  const step = niceStep((hi - lo) / 4); hi = Math.ceil(hi / step) * step; lo = Math.floor(lo / step) * step;
  const X = i => L + (N <= 1 ? pw : i * pw / (N - 1)), Y = v => T + (hi - v) / (hi - lo) * ph;
  let g = '<defs><linearGradient id="gCrec" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + PAL.lima + '" stop-opacity=".38"/><stop offset="1" stop-color="' + PAL.lima + '" stop-opacity="0"/></linearGradient>' +
    '<filter id="fCrec" filterUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
  for (let v = lo; v <= hi + 1e-6; v += step) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="' + PAL.velo(v === 0 ? .16 : .06) + '"/><text x="' + (L - 8) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + (v ? short(v) : '0') + '</text>';
  const nt = Math.min(6, N), marcas = [...new Set(Array.from({ length:nt }, (_, j) => Math.round(j * (N - 1) / Math.max(1, nt - 1))))];
  marcas.forEach((i, j) => { const d = D.dias[i]; g += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (j === 0 ? 'start' : j === marcas.length - 1 ? 'end' : 'middle') + '">' + (k > 1 ? MES[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2) : d.getDate() + ' ' + MES[d.getMonth()]) + '</text>'; });
  const pts = net.map((v, i) => [X(i), Y(v)]), path = mono(pts), base = Y(Math.max(lo, Math.min(0, hi)));
  g += '<path d="' + path + ' L' + X(N - 1).toFixed(1) + ',' + base.toFixed(1) + ' L' + X(0).toFixed(1) + ',' + base.toFixed(1) + ' Z" fill="url(#gCrec)"/>';
  g += '<path d="' + path + '" fill="none" stroke="' + PAL.lima + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" filter="url(#fCrec)"/>';
  g += '<circle cx="' + X(N - 1).toFixed(1) + '" cy="' + Y(fin).toFixed(1) + '" r="7" fill="' + PAL.lima + '" fill-opacity=".25"/><circle cx="' + X(N - 1).toFixed(1) + '" cy="' + Y(fin).toFixed(1) + '" r="3.5" fill="' + PAL.lima + '" filter="url(#fCrec)"/>';
  /* zonas invisibles para leer cada día al tocar (tooltips.js) */
  CH.crec = net.map((v, i) => ({ title:D.dias[i].getDate() + ' ' + MES[D.dias[i].getMonth()] + ' ' + D.dias[i].getFullYear(), rows:[[PAL.lima, 'Te quedaba', money(v)], ['var(--in)', 'Entró ese día', money(D.inc[i])], [PAL.rosa, 'Salió ese día', money(D.exp[i])]] }));
  const cw = pw / Math.max(1, N - 1);
  net.forEach((_, i) => { g += '<rect data-i="' + i + '" x="' + (X(i) - cw / 2).toFixed(1) + '" y="' + T + '" width="' + Math.max(1, cw).toFixed(1) + '" height="' + ph + '" fill="transparent"/>'; });
  const d0 = D.dias[0];
  return '<section class="card crec">' + head +
    '<div class="crec-v"><b class="num' + (fin < 0 ? ' neg' : '') + '">' + money(fin) + '</b>' + (rate !== null ? '<span class="' + (fin < 0 ? 'neg' : 'pos') + '">' + (fin < 0 ? '↓ ' : '↑ ') + Math.abs(rate) + '% de lo que entró (' + money(inc) + ')</span>' : '<span class="muted">Sin ingresos en este rango</span>') + '</div>' +
    '<div class="chart" data-kind="crec"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Lo que te queda acumulado día a día">' + g + '</svg></div>' +
    '<p class="crec-n"><i></i>Ingresos tuyos menos gastos, acumulado desde el ' + d0.getDate() + ' de ' + MESL[d0.getMonth()] + (k > 1 ? ' de ' + d0.getFullYear() : '') + '. La plata de otros no cuenta.</p></section>';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-crec]'); if (!b) return; ui.crec = +b.dataset.crec; render(); });

/* ----- En qué se va, en Inicio: la misma dona de Análisis, con botón al detalle ----- */
function donaCard(p){
  const d = donaCategorias(p);
  return '<section class="card"><div class="card-h"><h2>En qué se va</h2>' + (d ? '<span class="aside num">' + money(d.total) + '</span>' : '') + '</div>' +
    (d ? d.html : '<div class="empty">Sin gastos en este periodo.</div>') +
    '<button class="foot" type="button" data-go="analisis">Ver el detalle<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></section>';
}
