/* Frecuentes de un toque y lo que se registra solo al abrir (los pagos fijos están en recibos.js y los ingresos fijos en ingresos.js). */
/* ----- frecuentes: un toque ----- */
/* movimientos que repites cada tanto, aunque no valgan lo mismo: misma nota y categoría (o mismas cuentas en una transferencia) en los últimos 6 meses.
   Al tocarlos se llena todo con lo de la última vez y el valor queda listo para cambiarlo. */
function frequent(type){
  const since = iso(new Date(Date.now() - 180 * 864e5)), g = {};
  for (const t of S.transactions) { if (t.type !== type || t.date < since || !t.note || t.grp || t.src === 'programado' || hiddenTx(t) || !cuentaViva(t.accountId) || (t.toAccountId && !cuentaViva(t.toAccountId))) continue;
    if (type === 'transferencia') { if (esDeuda(accById(t.accountId)) || esDeuda(accById(t.toAccountId)) || t.lig) continue; } else if (!t.categoryId) continue;
    const k = norm(t.note) + '|' + (type === 'transferencia' ? t.accountId + '|' + t.toAccountId : t.categoryId);
    const e = g[k] = g[k] || { n:0, last:t }; e.n++; if (t.date > e.last.date || (t.date === e.last.date && (t.ts || 0) > (e.last.ts || 0))) e.last = t; }
  const reciente = d => d >= iso(new Date(Date.now() - 45 * 864e5)) ? 2 : 1;
  return Object.values(g).filter(e => e.n >= 2).sort((a, b) => b.n * reciente(b.last.date) - a.n * reciente(a.last.date) || b.last.date.localeCompare(a.last.date)).slice(0, 8)
    .map(e => ({ note:e.last.note, categoryId:e.last.categoryId, accountId:e.last.accountId, toAccountId:e.last.toAccountId || null, amount:e.last.amount }));
}
let FQ = [];
function freqChips(){
  if (!F || F.id || (F.type !== 'gasto' && F.type !== 'ingreso' && F.type !== 'transferencia')) return '';
  const vistos = new Set();
  FQ = frequent(F.type).filter(q => !NOTAS_APP.has(notaClave(q.note)) && !vistos.has(notaClave(q.note)) && vistos.add(notaClave(q.note))).slice(0, 3); if (!FQ.length) return '';
  return '<div class="field"><span class="label">Rápidos</span><div class="pills">' + FQ.map((q, i) => '<button type="button" class="pill" data-fq="' + i + '">' + esc(q.note) + '</button>').join('') + '</div></div>';
}

/* ----- pagos programados ----- */
function addMonths(ds, n, day){ const d = parseISO(ds), x = new Date(d.getFullYear(), d.getMonth() + n, 1); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return iso(x); }
function nextOn(day){ const t = new Date(); const x = new Date(t.getFullYear(), t.getMonth(), Math.min(day, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate())); return iso(x) < iso(t) ? addMonths(iso(x), 1, day) : iso(x); }
function runRecurring(){
  const today = iso(new Date()); let n = 0;
  const ya = new Set((S.bills || []).map(b => b.id)); /* los que ya pasaron a pagos fijos no se registran dos veces */
  for (const r of (S.recurring || [])) { if (!r.active || ya.has(r.id)) continue; let guard = 0;
    while (r.next <= today && guard++ < 24) { S.transactions.push({ id:uid(), type:r.type || 'gasto', amount:redondo(r.amount), date:r.next, ts:Date.now(), accountId:r.accountId, categoryId:r.categoryId, note:r.name, src:'programado', auto:r.id }); r.next = addMonths(r.next, 1, r.day); n++; } }
  try { n += runPagos(); } catch (_) {} /* un error aquí nunca impide abrir la app */
  try { n += runIngresos(); } catch (e) { console.warn('ingresos fijos', e); }
  if (n) { sortTx(S); save(); setTimeout(() => toast(n + (n === 1 ? ' movimiento fijo registrado' : ' movimientos fijos registrados'), 3000), 700); }
}
/* "Pago luz" se propone como Luz */
const sinPago = n => { const x = n.replace(/^pago\s+(de\s+|del\s+)?/i, '').trim() || n; return x[0].toUpperCase() + x.slice(1); };
function suggestRecurring(){
  const per = [0, -1, -2].map(o => period(o)), g = {};
  for (const t of S.transactions) { if (t.type !== 'gasto' || !t.note || t.auto || t.src === 'recibo') continue; const pi = per.findIndex(p => inP(t, p)); if (pi < 0) continue;
    const k = norm(t.note) + '|' + t.categoryId; const e = g[k] = g[k] || { t, ps:new Set(), amts:[], days:[] }; e.ps.add(pi); e.amts.push(t.amount); e.days.push(parseISO(t.date).getDate()); }
  const have = new Set(pagosFijos().map(b => norm(b.name)));
  return Object.values(g).filter(e => e.ps.size >= 2 && e.amts.length <= e.ps.size + 1 && !have.has(norm(sinPago(e.t.note)))).map(e => {
    const a = e.amts.slice().sort((x, y) => x - y), med = a[Math.floor(a.length / 2)];
    return a.every(v => Math.abs(v - med) <= med * .15) ? { name:sinPago(e.t.note), estimate:med, categoryId:e.t.categoryId, accountId:e.t.accountId, dueDay:Math.min(28, e.days.sort((x, y) => x - y)[Math.floor(e.days.length / 2)]) } : null;
  }).filter(Boolean).slice(0, 3);
}
