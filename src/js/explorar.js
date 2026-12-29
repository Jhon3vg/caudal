/* ---------- Tablas de Análisis en computador: mes a mes, saldo por cuenta y todos los movimientos (tablero.js las ubica) ---------- */
/* las clases de estas tablas (xfila, xmovs) no se comparten con el formulario de dividir (xrow, xlist): si se repiten, la tabla se deforma */
/* los últimos 12 periodos, desde el primero con movimientos: sin columnas vacías al comienzo */
function xPeriodos(){
  const ps = []; for (let k = 11; k >= 0; k--) ps.push(period(ui.offset - k));
  const i = ps.findIndex(q => S.transactions.some(t => inP(t, q))); return i < 0 ? [] : ps.slice(i);
}
/* columnas que se quitan si la ventana es angosta, de la más vieja a la más nueva: la tabla siempre cabe sin deslizarse de lado */
const xVieja = (i, N) => i < N - 9 ? ' xv1' : i < N - 7 ? ' xv2' : '';
const xCuenta = (t, type) => t.type === type && (type !== 'ingreso' || !esDeOtros(t)); /* solo tu plata, como en Análisis */
/* ----- 1. mes a mes por categoría ----- */
let XM = null;
function xMonthly(){
  const type = ui.xmType || 'gasto', ps = xPeriodos(), N = ps.length, today = iso(new Date());
  const rows = {}, tot = new Array(N).fill(0), suma = v => v.reduce((a, x) => a + x, 0);
  for (const t of S.transactions) {
    if (!xCuenta(t, type)) continue; const i = ps.findIndex(q => inP(t, q)); if (i < 0) continue;
    const c = parentOf(cat(t.categoryId)), k = c ? c.id : '_'; (rows[k] = rows[k] || new Array(N).fill(0))[i] += t.amount; tot[i] += t.amount;
  }
  XM = { ps, type };
  const cerrado = ps.map(q => q.e < today), nc = cerrado.filter(Boolean).length, conProm = nc > 0, conTend = N >= 3;
  const prom = v => suma(v.filter((_, i) => cerrado[i])) / nc;
  const spark = v => { const mx = Math.max(1, ...v), w = 72, h = 20;
    return '<svg width="' + w + '" height="' + (h + 4) + '" viewBox="0 -2 ' + w + ' ' + (h + 4) + '" aria-hidden="true"><polyline points="' + v.map((x, i) => (i * w / (N - 1)).toFixed(1) + ',' + (h - x / mx * h).toFixed(1)).join(' ') + '" fill="none" stroke="' + (type === 'gasto' ? PAL.rojo : PAL.blanco) + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'; };
  const cola = v => (conProm ? '<td class="num xavg">' + short(prom(v)) + '</td>' : '') + (conTend ? '<td class="xtend">' + spark(v) + '</td>' : '');
  let h = '<section class="card xwide"><div class="card-h"><h2>Mes a mes por categoría</h2><div class="pills">' + [['gasto','Gastos'],['ingreso','Ingresos']].map(([k, l]) => '<button class="pill" data-xmtype="' + k + '" aria-pressed="' + (type === k) + '">' + l + '</button>').join('') + '</div></div>';
  const lista = Object.entries(rows).sort((a, b) => suma(b[1]) - suma(a[1]));
  if (!lista.length) return h + '<div class="empty">Aún no hay ' + (type === 'gasto' ? 'gastos' : 'ingresos') + ' en estos periodos.</div></section>';
  h += '<p class="insight">Más color, más plata en esa categoría. Toca un valor para ver sus movimientos.</p>' +
    '<div class="xscroll"><table class="xt xmes ' + type + (N > 8 ? ' muchos' : '') + '"><thead><tr><th class="xl">Categoría</th>' + ps.map((q, i) => '<th class="num' + xVieja(i, N) + '">' + MES[q.end.getMonth()] + ' <span>' + String(q.end.getFullYear()).slice(2) + '</span></th>').join('') + (conProm ? '<th class="num">Promedio</th>' : '') + (conTend ? '<th class="xtend">Tendencia</th>' : '') + '</tr></thead><tbody>';
  for (const [k, v] of lista) { const c = cat(k), mx = Math.max(...v);
    h += '<tr class="xfila"><td class="xl"><button class="xcat" data-buscar="catper:' + esc(k) + '"><span class="fico">' + esc(c && c.emoji ? c.emoji : '•') + '</span><span class="xn">' + esc(c ? c.name : 'Sin categoría') + '</span></button></td>' +
      v.map((x, i) => x ? '<td class="num' + xVieja(i, N) + '"><button class="xc num" data-xcell="' + esc(k) + '|' + i + '" style="--k:' + Math.round(10 + 45 * x / mx) + '%">' + short(x) + '</button></td>' : '<td class="num xcero' + xVieja(i, N) + '">·</td>').join('') + cola(v) + '</tr>'; }
  return h + '<tr class="xtot"><td class="xl">Total</td>' + tot.map((v, i) => '<td class="num' + xVieja(i, N) + '">' + (v ? short(v) : '·') + '</td>').join('') + cola(tot) + '</tr></tbody></table></div>' +
    (conProm && nc < N ? '<p class="note">El promedio no cuenta el periodo en curso.</p>' : '') + '</section>';
}
function xCellSheet(k, i){
  const q = XM.ps[+i], c = cat(k), list = S.transactions.filter(t => { if (!xCuenta(t, XM.type) || !inP(t, q)) return false; const pc = parentOf(cat(t.categoryId)); return (pc ? pc.id : '_') === k; }).sort((a, b) => b.amount - a.amount);
  openSheet('<div class="sheet-h"><b id="sheet-title">' + esc((c ? c.name : 'Sin categoría') + ' · ' + pLabel(q)) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow"><span class="label">Total</span><div class="tile-v num ' + (XM.type === 'gasto' ? 'gas' : 'pos') + '">' + money(list.reduce((a, t) => a + t.amount, 0)) + '</div><span class="tile-s">' + plural(list.length, 'movimiento', 'movimientos') + '</span></section>' +
    '<div>' + list.map(txRow).join('') + '</div></div>', XM.type === 'gasto' ? 'sale' : 'entra');
}

/* ----- 2. explorador de movimientos ----- */
function xDefaults(){ return { from:iso(new Date(Date.now() - 90 * 864e5)), to:iso(new Date()), type:'', cat:'', acc:'', min:'', q:'', sort:'date', dir:-1, limit:150 }; }
function xExplorer(){
  const f = ui.xf = ui.xf || xDefaults();
  const cats = '<option value="">Todas</option>' + [['gasto','Gastos'],['ingreso','Ingresos']].map(([ty, l]) => '<optgroup label="' + l + '">' + S.categories.filter(c => !c.parentId && c.type === ty && !c.hidden).map(c =>
    '<option value="' + esc(c.id) + '"' + (f.cat === c.id ? ' selected' : '') + '>' + esc(c.emoji + ' ' + c.name) + '</option>').join('') + '</optgroup>').join('');
  return '<section class="card xwide"><div class="card-h"><h2>Todos los movimientos</h2><div class="pills"><button class="pill" data-xreset>Limpiar filtros</button><button class="pill solid" data-xcsv>Descargar a Excel</button></div></div>' +
    '<div class="xfil">' +
    '<label>Desde<input type="date" class="inp" data-xf="from" value="' + esc(f.from) + '"></label>' +
    '<label>Hasta<input type="date" class="inp" data-xf="to" value="' + esc(f.to) + '"></label>' +
    '<label>Tipo<select class="inp" data-xf="type">' + [['','Todos'],['ingreso','Ingresos'],['gasto','Gastos'],['transferencia','Transferencias']].map(([k, l]) => '<option value="' + k + '"' + (f.type === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
    '<label>Categoría<select class="inp" data-xf="cat">' + cats + '</select></label>' +
    '<label>Cuenta<select class="inp" data-xf="acc"><option value="">Todas</option>' + S.accounts.filter(a => !a.hidden && !esDeuda(a)).map(a => '<option value="' + esc(a.id) + '"' + (f.acc === a.id ? ' selected' : '') + '>' + esc(accShort(a.id)) + '</option>').join('') + '</select></label>' +
    '<label>Monto mínimo<input class="inp num" inputmode="numeric" data-xf="min" value="' + (f.min ? nf.format(f.min) : '') + '" placeholder="0"></label>' +
    '<label class="xq">Buscar en el comentario<input class="inp" data-xf="q" value="' + esc(f.q) + '" placeholder="Ej. almuerzo, tienda" autocomplete="off"></label>' +
    '</div><div id="xtable">' + xTable() + '</div></section>';
}
function xFiltered(){
  const f = ui.xf, q = norm(f.q || '').trim(), min = +f.min || 0;
  const catOk = t => { if (!f.cat) return true; const c = cat(t.categoryId); return t.categoryId === f.cat || (c && c.parentId === f.cat); };
  let list = S.transactions.filter(t => t.type !== 'ajuste' && (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to) && (!f.type || t.type === f.type) && catOk(t) &&
    !hiddenTx(t) && (!f.acc || t.accountId === f.acc || t.toAccountId === f.acc) && t.amount >= min && (!q || norm(t.note || '').includes(q)));
  const key = { date:t => t.date + String(t.ts || 0).padStart(14, '0'), amount:t => t.amount, note:t => norm(t.note || ''), cat:t => { const c = cat(t.categoryId), pc = parentOf(c); return pc ? pc.name + (c.parentId ? c.name : '') : ''; }, acc:t => accShort(t.accountId) }[f.sort];
  list.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * f.dir; });
  return list;
}
function xTable(){
  const f = ui.xf, list = xFiltered();
  const g = list.filter(t => t.type === 'gasto').reduce((a, t) => a + t.amount, 0), i = list.filter(t => t.type === 'ingreso').reduce((a, t) => a + t.amount, 0);
  const th = (k, l, cls) => '<th class="' + (cls || '') + '"><button data-xsort="' + k + '">' + l + (f.sort === k ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (f.dir > 0 ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6') + '"/></svg>' : '') + '</button></th>';
  let h = '<div class="xsum"><span><b>' + nf.format(list.length) + '</b> movimientos</span><span>Gastos <b class="num gas">' + money(g) + '</b></span><span>Ingresos <b class="num pos">' + money(i) + '</b></span>' + (g && list.length ? '<span>Gasto promedio <b class="num">' + aprox(g / Math.max(1, list.filter(t => t.type === 'gasto').length)) + '</b></span>' : '') + '</div>';
  h += '<div class="xscroll xlistwrap"><table class="xt xmovs"><thead><tr>' + th('date', 'Fecha') + th('note', 'Descripción', 'xl') + th('cat', 'Categoría') + th('acc', 'Cuenta') + th('amount', 'Valor', 'num') + '</tr></thead><tbody>';
  for (const t of list.slice(0, f.limit)) {
    const c = cat(t.categoryId), pc = parentOf(c), d = parseISO(t.date);
    const catTxt = t.type === 'transferencia' ? 'Transferencia a ' + accShort(t.toAccountId) : pc ? pc.name : 'Sin categoría';
    h += '<tr class="xclick" data-tx="' + esc(t.id) + '"><td class="num">' + d.getDate() + ' ' + MES[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2) + '</td><td class="xl">' + esc(t.note || '') + '</td><td>' + esc(catTxt) + '</td><td>' + esc(accShort(t.accountId)) + '</td>' +
      '<td class="num ' + (t.type === 'ingreso' ? 'pos' : t.type === 'transferencia' ? 'mov' : 'gas') + '">' + (t.type === 'gasto' ? '−' : t.type === 'ingreso' ? '+' : '') + money(t.amount) + '</td></tr>';
  }
  h += '</tbody></table></div>';
  if (list.length > f.limit) h += '<button class="btn ghost block" data-xmore>Ver ' + Math.min(150, list.length - f.limit) + ' más (de ' + nf.format(list.length - f.limit) + ' restantes)</button>';
  if (!list.length) h += '<div class="empty">Ningún movimiento coincide con estos filtros.</div>';
  return h;
}
function xCsv(){
  const rows = [['Fecha','Tipo','Descripción','Categoría','Cuenta','Cuenta destino','Valor']];
  for (const t of xFiltered()) { const c = cat(t.categoryId), pc = parentOf(c);
    rows.push([t.date, t.type, t.note || '', pc ? pc.name : '', accShort(t.accountId), t.toAccountId ? accShort(t.toAccountId) : '', t.amount]); }
  const csv = '﻿' + rows.map(r => r.map(v => { const s = String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type:'text/csv;charset=utf-8' })); a.download = 'caudal-movimientos-' + iso(new Date()) + '.csv'; a.click();
  toast('Archivo descargado: ábrelo con Excel');
}

/* ----- 3. saldo de las cuentas, periodo a periodo ----- el mismo total de "En tus cuentas" (vCuentas): sin deudas y con lo que esté en negativo */
let SALDO = null;
function saldoSvg(W, H){
  const { ps, series, totales } = SALDO, N = ps.length, alto = ps.map((_, k) => series.reduce((s, x) => s + x.v[k], 0));
  const L = 48, R = 8, T = 22, B = 26, ph = H - T - B, mx = Math.max(1, ...alto) * 1.08, cw = (W - L - R) / N, bw = Math.min(72, cw * .56), Y = v => T + ph - v / mx * ph;
  let g = ''; const step = niceStep(mx / 4);
  for (let v = 0; v <= mx; v += step) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="' + PAL.velo(.07) + '"/><text x="' + (L - 10) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + (v ? short(v) : '0') + '</text>';
  ps.forEach((q, k) => { let y = Y(0); const cx = L + cw * (k + .5);
    series.forEach(s => { const v = s.v[k]; if (!v) return; const h = Y(0) - Y(v); y -= h;
      g += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, h - 2).toFixed(1) + '" rx="' + Math.min(5, h / 3).toFixed(1) + '" fill="' + s.col + '"><title>' + esc(s.name) + ': ' + money(v) + '</title></rect>'; });
    g += '<text x="' + cx.toFixed(1) + '" y="' + (Y(alto[k]) - 7).toFixed(1) + '" text-anchor="middle" style="font-weight:600;fill:var(--ink)">' + short(totales[k]) + '</text><text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + MES[q.end.getMonth()] + '</text>'; });
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Saldo de tus cuentas al cierre de cada periodo">' + g + '</svg>';
}
function xWorth(){
  const ps = xPeriodos(), N = ps.length, accs = cuentasOrden().filter(a => !a.hidden && !esDeuda(a)), today = iso(new Date());
  if (!N || !accs.length) return '';
  const bal = ps.map(q => q.e < today ? balances(q.e) : balances()), de = (k, id) => bal[k][id] || 0;
  const usadas = accs.filter(a => bal.some(b => b[a.id])); if (!usadas.length) return '';
  const totales = ps.map((_, k) => accs.reduce((s, a) => s + de(k, a.id), 0)), hoy = totales[N - 1];
  const orden = usadas.slice().sort((a, b) => de(N - 1, b.id) - de(N - 1, a.id)), top = orden.slice(0, 6), resto = orden.slice(6);
  const series = top.map((a, i) => ({ name:accShort(a.id), col:serieColor(i + 1), v:ps.map((_, k) => Math.max(0, de(k, a.id))) }));
  if (resto.length) series.push({ name:'Otras', col:PAL.gris, v:ps.map((_, k) => resto.reduce((s, a) => s + Math.max(0, de(k, a.id)), 0)) });
  SALDO = { ps, series, totales };
  const d = N > 1 ? hoy - totales[N - 2] : 0, off = Math.max(0, N - 4), cols = ps.slice(off), conCambio = cols.length > 1;
  const cambio = x => '<td class="num ' + (x > 0 ? 'pos' : x < 0 ? 'gas' : 'xcero') + '">' + (x ? money(x, true) : '·') + '</td>';
  const xs = i => cols.length > 3 && i < 2 ? ' xs' + (i + 1) : '';
  const fila = (n, f, cls) => '<tr class="' + cls + '"><td class="xl">' + n + '</td>' + cols.map((_, i) => { const x = f(off + i); return '<td class="num' + (x < 0 ? ' neg' : '') + xs(i) + '">' + signo(x) + '</td>'; }).join('') + (conCambio ? cambio(f(N - 1) - f(off)) : '') + '</tr>';
  return '<section class="card xwide"><div class="card-h"><h2>Saldo de tus cuentas</h2><b class="num xhoy">' + signo(hoy) + '</b></div>' +
    '<p class="insight">Al cierre de cada periodo.' + (d ? ' ' + (d > 0 ? 'Subió' : 'Bajó') + ' <b class="' + (d > 0 ? 'pos' : 'gas') + '">' + money(Math.abs(d)) + '</b> frente al anterior.' : '') + '</p>' +
    '<div class="tb-par"><div class="tb-col"><div class="legend">' + series.map(s => '<span><i class="box" style="background:' + s.col + '"></i>' + esc(s.name) + '</span>').join('') + '</div>' +
    '<div class="chart" data-gr="saldo">' + saldoSvg(GR.saldo.W, GR.saldo.H) + '</div></div>' +
    '<div class="xscroll"><table class="xt"><thead><tr><th class="xl">Cuenta</th>' + cols.map((q, i) => '<th class="num' + xs(i) + '">' + MES[q.end.getMonth()] + '</th>').join('') + (conCambio ? '<th class="num">Desde ' + MES[cols[0].end.getMonth()] + '</th>' : '') + '</tr></thead><tbody>' +
    orden.map(a => fila(esc(accShort(a.id)), k => de(k, a.id), 'xfila')).join('') + fila('Total', k => totales[k], 'xtot') + '</tbody></table></div></div></section>';
}

/* ----- eventos ----- */
document.addEventListener('click', e => {
  const tr = e.target.closest('tr[data-tx]'); if (tr) { const t = S.transactions.find(x => x.id === tr.dataset.tx); if (t) txForm(t); return; }
  const b = e.target.closest('[data-xmtype],[data-xcell],[data-xsort],[data-xmore],[data-xreset],[data-xcsv]'); if (!b) return;
  const d = b.dataset;
  if (d.xmtype) { ui.xmType = d.xmtype; return render(); }
  if (d.xcell) { const [k, i] = d.xcell.split('|'); return xCellSheet(k, i); }
  if (d.xsort) { if (ui.xf.sort === d.xsort) ui.xf.dir *= -1; else { ui.xf.sort = d.xsort; ui.xf.dir = d.xsort === 'note' || d.xsort === 'cat' || d.xsort === 'acc' ? 1 : -1; } return xRedraw(); }
  if (d.xmore !== undefined) { const y = ($('.xlistwrap') || {}).scrollTop; ui.xf.limit += 150; xRedraw(); if (y) $('.xlistwrap').scrollTop = y; return; }
  if (d.xreset !== undefined) { ui.xf = xDefaults(); return render(); }
  if (d.xcsv !== undefined) return xCsv();
});
function xRedraw(){ const el = $('#xtable'); if (el) el.innerHTML = xTable(); }
let xT = null;
const xUpd = el => { const k = el.dataset.xf; let v = el.value; if (k === 'min') { const n = leerPesos(v); v = n; if (el.value) el.value = n ? nf.format(n) : ''; } ui.xf[k] = v; ui.xf.limit = 150; };
document.addEventListener('input', e => { const el = e.target; if (!el.dataset || el.dataset.xf === undefined) return; xUpd(el); clearTimeout(xT); xT = setTimeout(xRedraw, 220); });
document.addEventListener('change', e => { const el = e.target; if (!el.dataset || el.dataset.xf === undefined) return; xUpd(el); xRedraw(); });
