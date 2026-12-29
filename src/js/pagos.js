/* Frecuentes de un toque, ingresos programados y lo que se registra solo al abrir (los pagos fijos están en recibos.js). */
/* ----- frecuentes: un toque ----- */
/* movimientos que repites cada tanto, aunque no valgan lo mismo: misma nota y categoría (o mismas cuentas en una transferencia) en los últimos 6 meses.
   Al tocarlos se llena todo con lo de la última vez y el valor queda listo para cambiarlo. */
function frequent(type){
  const since = iso(new Date(Date.now() - 180 * 864e5)), g = {};
  for (const t of S.transactions) { if (t.type !== type || t.date < since || !t.note || t.grp || t.src === 'programado' || hiddenTx(t)) continue;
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
    while (r.next <= today && guard++ < 24) { S.transactions.push({ id:uid(), type:r.type || 'gasto', amount:r.amount, date:r.next, ts:Date.now(), accountId:r.accountId, categoryId:r.categoryId, note:r.name, src:'programado', auto:r.id }); r.next = addMonths(r.next, 1, r.day); n++; } }
  try { n += runPagos(); } catch (_) {} /* un error aquí nunca impide abrir la app */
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
let RF = null;
function recForm(r){
  RF = r ? { ...r } : { id:null, name:'', amount:0, type:'ingreso', categoryId:'', accountId:lastAccount(), day:new Date().getDate() > 28 ? 28 : new Date().getDate(), active:true };
  const days = Array.from({ length:28 }, (_, i) => '<option' + (i + 1 === RF.day ? ' selected' : '') + '>' + (i + 1) + '</option>').join('');
  openSheet('<div class="sheet-h"><b id="sheet-title">' + (RF.id ? 'Ingreso programado' : 'Nuevo ingreso programado') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="recf" novalidate>' +
    '<div class="field"><label class="label" for="r-name">Nombre</label><input class="inp" id="r-name" value="' + esc(RF.name) + '" placeholder="Ej. Nómina" autocomplete="off"></div>' +
    '<div class="two"><div class="field"><label class="label" for="r-amt">Valor</label><input class="inp num" id="r-amt" inputmode="numeric" value="' + (RF.amount ? nf.format(RF.amount) : '') + '" placeholder="0"></div><div class="field"><label class="label" for="r-day">Día del mes</label><select class="inp" id="r-day">' + days + '</select></div></div>' +
    '<div class="field"><label class="label" for="r-cat">Categoría</label><select class="inp" id="r-cat">' + catOptions(RF.type, RF.categoryId) + '</select></div>' +
    '<div class="field"><label class="label" for="r-acc">Cuenta</label><select class="inp" id="r-acc">' + accOptions(RF.accountId) + '</select></div><div class="err" id="r-err"></div>' +
    '<button class="btn block" type="submit">' + (RF.id ? 'Guardar' : 'Programar') + '</button>' + (RF.id ? '<button class="btn ghost block" type="button" id="r-del">Eliminar ingreso programado</button>' : '') +
    '<p class="note" style="padding:0">Se registra solo cada mes en ese día, la próxima vez que abras la app.</p></form>', 'avisos');
}
function recSave(){
  const name = $('#r-name').value.trim(), amount = leerPesos($('#r-amt').value), day = +$('#r-day').value, categoryId = $('#r-cat').value, accountId = $('#r-acc').value;
  const err = !name ? 'Escribe un nombre.' : !amount ? 'Escribe el valor.' : !categoryId ? 'Elige una categoría.' : '';
  if (err) { $('#r-err').textContent = err; return; }
  S.recurring = S.recurring || [];
  if (RF.id) { const r = S.recurring.find(x => x.id === RF.id); Object.assign(r, { name, amount, day, categoryId, accountId, type:RF.type }); if (r.day !== RF.day) r.next = nextOn(day); }
  else S.recurring.push({ id:uid(), name, amount, day, categoryId, accountId, type:RF.type, active:true, next:nextOn(day) });
  save(); closeSheet(); runRecurring(); render(); toast(RF.id ? 'Ingreso actualizado' : 'Ingreso programado');
}
