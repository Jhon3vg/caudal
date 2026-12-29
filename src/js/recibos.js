/* Pagos fijos: todo lo que se paga cada cierto tiempo (servicios, arriendo, suscripciones, cuotas), en una sola lista (pedido de
   Yeferson, 29 dic; antes eran Recibos y Pagos programados).
   Viven en S.bills. auto = se registra solo en su fecha; sin auto, Caudal avisa y la persona confirma.
   every = cada cuántos meses (con anchor, un mes en que sí toca); day2 = segundo día, si se paga dos veces al mes;
   desde = primera fecha que cuenta. En la base, auto, day2 y desde van dentro de cycles._ (nube.js), sin columnas nuevas.
   cycles guarda cada pago por su mes ('AAAA-MM', y 'AAAA-MM-b' el segundo del mes); due mueve solo ese pago de fecha. */
let DL = null;
if (window.claude && claude.use) claude.use('downloads').then(d => { DL = d; }).catch(() => {});
const ymKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1);
const dueIn = (y, m, day) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()), 12);
/* los pagos que tocan en un mes (k = año * 12 + mes), ya con su fecha movida si se movió */
function billOk(b, k){ const e = +b.every || 1; if (e <= 1) return true; const h = new Date(), [y, m] = String(b.anchor || ymKey(h)).split('-').map(Number), a = y * 12 + m - 1; return ((k - a) % e + e) % e === 0; }
function pagosDelMes(b, k){
  if (!billOk(b, k)) return [];
  return [[b.dueDay, '']].concat(b.day2 ? [[b.day2, '-b']] : []).map(([d, s]) => { const base = dueIn(Math.floor(k / 12), k % 12, d), key = ymKey(base) + s, cy = (b.cycles || {})[key] || {};
    const due = cy.due ? parseISO(cy.due) : new Date(base); due.setHours(12, 0, 0, 0); return { k, key, base, due, cy }; })
    .filter(o => !b.desde || iso(o.base) >= b.desde).sort((x, y) => x.base - y.base);
}
/* ya no hay que hacer nada con ese pago; uno automático que se borró no se vuelve a registrar */
const pagoHecho = (b, o) => !!(o.cy.paid || (b.auto && o.cy.reg));
/* el pago que toca ahora */
function billCycle(b){
  const t = new Date(); t.setHours(12, 0, 0, 0);
  const e = +b.every || 1, k0 = t.getFullYear() * 12 + t.getMonth(), l = [];
  for (let k = k0 - e, tras = 0; k <= k0 + 600 && tras < 26; k++) { const os = pagosDelMes(b, k); l.push(...os); if (k >= k0) tras += os.length; }
  let i = Math.max(0, l.findIndex(o => o.k >= k0)); const pend = o => o && !pagoHecho(b, o), antes = l[i - 1];
  const sale = o => { const d = new Date(o.due); d.setDate(d.getDate() - (b.lead || 0)); return d; };
  if (pend(antes) && (antes.cy.amount || antes.cy.due || (b.desde && !b.auto && t - antes.due < 11 * 864e5))) i--; /* uno del mes pasado sigue pendiente si tiene su valor o su fecha puestos, o si venció hace poco */
  else { while (i < l.length - 1 && !pend(l[i])) i++;
    /* dos veces al mes: si el primero no se marcó y ya toca el segundo, se pasa al segundo */
    if (b.day2 && l[i + 1] && l[i + 1].k === l[i].k && l[i].k === k0 && pend(l[i]) && !l[i].cy.amount && !l[i].cy.due && pend(l[i + 1]) && sale(l[i + 1]) <= t) i++; }
  const { due, key, cy, base } = l[i], pay = sale(l[i]), dPay = Math.round((pay - t) / 864e5), dDue = Math.round((due - t) / 864e5), en = n => n <= 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días';
  let state = 'espera', label;
  if (b.auto) label = 'Se registra ' + en(dDue);
  else if (dDue < 0) { state = 'vencida'; label = 'Venció hace ' + (-dDue) + (dDue === -1 ? ' día' : ' días'); }
  else if (dPay <= 0) { state = 'hoy'; label = dPay === 0 && !b.lead ? 'Págalo hoy' : 'Vence ' + en(dDue); }
  else label = 'Vence ' + en(dDue);
  return { due, pay, key, cy, base, dPay, dDue, state, label, amount:cy.amount || b.estimate || 0, real:!!cy.amount || !!b.auto };
}
/* los pagos programados de gasto de antes (S.recurring) se ven y se manejan igual; al guardar uno queda en S.bills con su mismo id */
const deProgramado = r => ({ id:r.id, name:r.name, categoryId:r.categoryId, accountId:r.accountId, dueDay:r.day, lead:0, estimate:r.amount, cycles:{}, active:r.active !== false, every:1, anchor:null, auto:true, desde:r.next, _rec:true });
const pagosFijos = () => { const bs = S.bills || [], ids = new Set(bs.map(b => b.id)); return bs.concat((S.recurring || []).filter(r => r.type !== 'ingreso' && !ids.has(r.id)).map(deProgramado)); };
const pagoFijo = id => pagosFijos().find(b => b.id === id);
/* registra los automáticos que ya tocaron. El id sale del pago y su mes: si dos aparatos lo registran, es el mismo movimiento */
function runPagos(){
  const hoy = iso(new Date()), h = new Date(), k1 = h.getFullYear() * 12 + h.getMonth() + 1, ids = new Set(S.transactions.map(t => t.id)); let n = 0;
  for (const b of S.bills || []) { if (!b.auto || b.active === false || !b.desde) continue;
    const [y, m] = b.desde.split('-').map(Number);
    for (let k = Math.max(y * 12 + m - 1, k1 - 25); k <= k1; k++) for (const o of pagosDelMes(b, k)) {
      const f = iso(o.due), amount = o.cy.amount || b.estimate; if (f > hoy || pagoHecho(b, o) || !amount) continue;
      const id = 'pf-' + b.id + '-' + o.key;
      if (!ids.has(id)) { S.transactions.push({ id, type:'gasto', amount, date:f, ts:Date.now(), accountId:b.accountId, categoryId:b.categoryId, note:b.name, src:'programado', auto:b.id }); ids.add(id); n++; }
      b.cycles = b.cycles || {}; b.cycles[o.key] = { ...o.cy, amount, paid:true, paidOn:f, txId:id, reg:true }; } }
  return n;
}
const rate = () => +(S.settings.rate || 0);
function yieldOn(amount, days){ const r = rate() / 100; return r > 0 && days > 0 ? amount * (Math.pow(1 + r, days / 365) - 1) : 0; }
function billYield(b, c){
  const from = c.cy.arrived ? parseISO(c.cy.arrived) : new Date(c.due.getFullYear(), c.due.getMonth(), c.due.getDate() - 15);
  return yieldOn(c.amount, Math.round((c.pay - from) / 864e5));
}
function earnedThisYear(){
  const y = String(new Date().getFullYear()); let s = 0;
  for (const b of S.bills || []) for (const k in b.cycles || {}) { const c = b.cycles[k]; if (c.paid && c.paidOn && c.arrived && k.startsWith(y)) s += yieldOn(c.amount || 0, Math.round((parseISO(c.paidOn) - parseISO(c.arrived)) / 864e5)); }
  return s;
}

/* el último ciclo pagado del recibo, con su mes como key */
function billLastPaid(b){
  let r = null;
  for (const k in b.cycles || {}) { const c = b.cycles[k]; if (c.paid && c.paidOn && (!r || c.paidOn > r.paidOn)) r = { ...c, key:k }; }
  return r;
}
/* un recibo se muestra como pagado mientras el siguiente no entre en los 5 días de aviso:
   así el pago queda a la vista en vez de saltar de una vez al mes siguiente */
const billDone = (b, c) => { const u = !c.cy.paid && c.dPay > 5 && billLastPaid(b); return u && u.paidOn >= iso(new Date(Date.now() - 26 * 864e5)) ? u : null; };

/* una fila: qué es, cuándo toca, valor y una sola acción. Con enlace de pago, la acción es ir a pagar; si no, registrarlo cuando
   ya toca. Los automáticos no llevan botón: se registran solos */
function billRow(b, c){
  const p = billDone(b, c), ico = '<div class="ico">' + esc(billEmoji(b)) + '</div>';
  if (p) return '<div class="bill pagado"><button class="bill-main" data-bill="' + esc(b.id) + '">' + ico + '<div class="rmain"><b>' + esc(b.name) + '</b><span>' + money(p.amount || 0) + ' · el próximo, el ' + diaMes(c.due) + '</span></div></button><span class="pill sello">✓ Pagado</span></div>';
  const st = b.auto ? '' : b.url ? '<button class="pill solid" data-billgo="' + esc(b.id) + '">Pagar ↗</button>' : c.state !== 'espera' ? '<button class="pill solid" data-billpay="' + esc(b.id) + '">Pagar</button>' : '';
  return '<div class="bill ' + c.state + '"><button class="bill-main" data-bill="' + esc(b.id) + '">' + ico + '<div class="rmain"><b>' + esc(b.name) + '</b><span>' + pagoValor(c) + ' · ' + c.label.toLowerCase() + '</span></div></button>' + st + '</div>';
}
const pagoValor = c => !c.amount ? 'Sin valor' : c.real ? money(c.amount) : '≈\u00a0' + aprox(c.amount);
const billList = () => pagosFijos().filter(b => b.active !== false).map(b => ({ b, c:billCycle(b) })).sort((x, y) => x.c.due - y.c.due);
const ingresosFijos = () => (S.recurring || []).filter(r => r.type === 'ingreso' && r.active !== false);
/* aviso de Inicio: lo vencido y lo que toca en los próximos días; si no hay nada, una línea con el próximo.
   todos: la columna del computador, que muestra la lista completa */
function pagosAviso(todos){
  const all = billList(), cab = '<section data-tono="avisos" class="card"><div class="card-h"><h2>Pagos fijos</h2>';
  if (!all.length) return cab + '</div><p class="insight">Agrega lo que pagas cada cierto tiempo (arriendo, servicios, suscripciones) y aquí te aviso cuándo toca.</p><button type="button" class="btn sm ghost" data-newbill>Agregar pago fijo</button></section>';
  const list = all.filter(x => x.c.dPay <= 5 && x.c.dDue <= 7), venc = list.filter(x => x.c.state === 'vencida').length, hoy = list.filter(x => x.c.dDue === 0).length;
  const lim = iso(new Date(Date.now() + 5 * 864e5)), inc = ingresosFijos().filter(r => r.next <= lim);
  const partes = [venc && plural(venc, 'vencido', 'vencidos'), hoy && plural(hoy, 'para hoy', 'para hoy'), list.length - venc - hoy && plural(list.length - venc - hoy, 'en estos días', 'en estos días')].filter(Boolean);
  const total = list.reduce((a, x) => a + x.c.amount, 0), n = all[0];
  const frase = list.length ? '<b' + (venc ? ' class="neg"' : '') + '>' + partes.join(', ') + '</b>' + (total ? ': ' + (list.some(x => !x.c.real) ? '≈\u00a0' + aprox(total) : money(total)) : '') + '.' : 'Nada por pagar en estos días. El próximo es <b>' + esc(n.b.name) + '</b>, el ' + diaMes(n.c.due) + '.';
  const filas = todos ? all.filter(x => !billDone(x.b, x.c)).concat(all.filter(x => billDone(x.b, x.c))) : list;
  return cab + '<button type="button" class="pill" data-go="plan" data-sec="fijos">Ver en Plan</button></div><p class="insight">' + frase + '</p>' +
    (filas.length || inc.length ? '<div>' + filas.map(x => billRow(x.b, x.c)).join('') + inc.map(ingresoFila).join('') + '</div>' : '') + '</section>';
}
/* ir a pagar: abre el sitio, copia la cuenta y, al volver a la app, pregunta el valor para registrarlo */
let BGO = null;
function billGo(b){
  window.open(b.url, '_blank', 'noopener');
  if (b.ref) navigator.clipboard.writeText(b.ref).then(() => toast('Cuenta ' + b.ref + ' copiada: pégala en el sitio', 3500), () => {});
  BGO = { id:b.id, t:Date.now() };
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !BGO || Date.now() - BGO.t < 8000) return;
  const b = pagoFijo(BGO.id); BGO = null;
  if (!b || billCycle(b).cy.paid) return;
  billSheet(b); toast('¿Ya pagaste ' + b.name.toLowerCase() + '? Escribe el valor y regístralo', 3500);
});
const billUrl = v => { v = (v || '').trim(); return !v ? '' : /^https?:\/\//i.test(v) ? v : 'https://' + v; };

let BF = null;
/* tipos de recibo comunes: se eligen de una lista y se puede escribir uno nuevo */
const BILL_TYPES = [['Luz','💡','luz energia electricidad enel codensa'],['Agua','💧','agua acueducto'],['Gas','🔥','gas vanti gas natural'],['Internet','🌐','internet wifi fibra'],
  ['Celular','📱','celular telefono movil plan celular'],['Administración','🏢','administracion'],['Televisión','📺','television tv cable'],['Arriendo','🏠','arriendo alquiler']];
const PAGO_IDEAS = ['Arriendo', 'Luz', 'Agua', 'Gas', 'Internet', 'Celular', 'Administración'];
const billType = n => BILL_TYPES.find(x => norm(x[0]) === norm(n));
const billEmoji = b => { const c = cat(b.categoryId), t = billType(b.name); return (c && c.emoji) || (t && t[1]) || '🧾'; };
const servicios = () => S.categories.find(c => !c.parentId && c.type === 'gasto' && norm(c.name) === 'servicios');
/* lo que se puede adivinar de un recibo por su nombre y tu historial */
function billGuess(name){
  const t = billType(name), keys = new Set([norm(name), ...(t ? t[2].split(' ') : [])].filter(Boolean)), sv = servicios();
  const cs = S.categories.filter(c => c.type === 'gasto' && !c.hidden && keys.has(norm(c.name)));
  cs.sort((a, b) => ((b.parentId && sv && b.parentId === sv.id) ? 2 : b.parentId ? 1 : 0) - ((a.parentId && sv && a.parentId === sv.id) ? 2 : a.parentId ? 1 : 0));
  const c = cs[0] || null, g = { categoryId:c ? c.id : '', every:norm(name) === 'agua' ? 2 : 1 };
  if (!c) { /* sin una categoría que se llame igual: la del último gasto con ese nombre o, si es un servicio conocido, Servicios */
    const u = S.transactions.find(x => x.type === 'gasto' && x.categoryId && norm(x.note || '') === norm(name)), sv = t && norm(name) !== 'arriendo' && servicios();
    if (u) { g.categoryId = u.categoryId; g.accountId = u.accountId; g.estimate = u.amount; } else if (sv) g.categoryId = sv.id;
    return g; }
  const tx = S.transactions.filter(x => x.type === 'gasto' && x.categoryId === c.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  if (!tx.length) return g;
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  g.estimate = Math.round(med(tx.slice(0, 4).map(x => x.amount)) / 1000) * 1000; g.accountId = tx[0].accountId;
  g.dueDay = Math.min(28, med(tx.slice(0, 4).map(x => parseISO(x.date).getDate())) + 2);
  if (tx.length >= 2) { const gaps = tx.slice(0, -1).map((x, i) => (parseISO(x.date) - parseISO(tx[i + 1].date)) / 864e5); g.every = med(gaps) > 45 ? 2 : 1; }
  if (g.every > 1) g.anchor = ymKey(parseISO(tx[0].date));
  return g;
}
const leadTxt = d => d === 0 ? 'El mismo día' : d + (d === 1 ? ' día antes' : ' días antes');
/* 0.5 = dos veces al mes */
const PAGO_FREC = [[.5, 'Dos veces al mes'], [1, 'Cada mes'], [2, 'Cada 2 meses'], [3, 'Cada 3 meses'], [4, 'Cada 4 meses'], [6, 'Cada 6 meses'], [12, 'Cada año']];
const frecDe = b => b.day2 ? .5 : +b.every || 1;
const frecTxt = b => (PAGO_FREC.find(x => x[0] === frecDe(b)) || [0, 'Cada ' + b.every + ' meses'])[1];
const opciones = (l, v) => l.map(([k, t]) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + t + '</option>').join('');
const enCuotaB = () => String(BF._key || '').endsWith('-b');
function billFields(){
  const nuevo = !BF.id, f = frecDe(BF), frec = PAGO_FREC.some(x => x[0] === f) ? PAGO_FREC : PAGO_FREC.concat([[f, 'Cada ' + f + ' meses']]);
  const otro = enCuotaB() ? BF.dueDay : BF.day2 || (BF.dueDay > 15 ? BF.dueDay - 15 : BF.dueDay + 15), c = BF._key ? billCycle(BF) : null;
  BF._fecha = c ? iso(c.base) : BF._ini || '';
  return '<div class="field"><label class="label" for="b-name">Nombre</label><input class="inp" id="b-name" value="' + esc(BF.name) + '" placeholder="Ej. Arriendo, Netflix, Gimnasio" autocomplete="off" autocapitalize="sentences">' +
      (nuevo && !BF.name ? '<div class="pills" id="b-ideas">' + PAGO_IDEAS.filter(n => !pagosFijos().some(b => norm(b.name) === norm(n))).map(n => '<button type="button" class="pill" data-bidea="' + n + '">' + n + '</button>').join('') + '</div>' : '') + '</div>' +
    '<div class="field"><label class="label" for="b-est">Valor</label><input class="inp num" id="b-est" inputmode="numeric" value="' + (BF.estimate ? nf.format(BF.estimate) : '') + '" placeholder="Si cambia, lo que suele llegar"></div>' +
    '<div class="two"><div class="field"><label class="label" for="b-frec">Cada cuánto</label><select class="inp" id="b-frec">' + opciones(frec, f) + '</select></div>' +
    '<div class="field"><label class="label" for="b-fecha">Próximo pago</label><input class="inp" type="date" id="b-fecha" value="' + BF._fecha + '"></div></div>' +
    '<div class="field" id="b-day2f"' + (f === .5 ? '' : ' hidden') + '><label class="label" for="b-day2">El otro pago del mes, el día</label><select class="inp" id="b-day2">' + opciones(Array.from({ length:31 }, (_, i) => [i + 1, i + 1]), otro) + '</select></div>' +
    '<div class="field"><span class="label">Cuando llegue la fecha</span><div class="seg" role="group" aria-label="Cuando llegue la fecha"><button type="button" data-bauto="0" aria-pressed="' + !BF.auto + '">Solo avisarme</button><button type="button" data-bauto="1" aria-pressed="' + !!BF.auto + '">Registrarlo solo</button></div></div>' +
    '<div class="two"><div class="field"><label class="label" for="b-lead">Avisarme desde</label><select class="inp" id="b-lead">' + opciones([0, 1, 2, 3, 4, 5, 7].map(d => [d, leadTxt(d)]), BF.lead) + '</select></div>' +
    '<div class="field"><label class="label" for="b-acc">Se paga desde</label><select class="inp" id="b-acc">' + accOptions(BF.accountId) + '</select></div></div>' +
    '<div class="field"><label class="label" for="b-cat">Categoría</label><select class="inp" id="b-cat">' + catOptions('gasto', BF.categoryId) + '</select></div>' +
    '<p class="bsum" id="b-sum"></p>' +
    '<details class="fold" id="b-more"><summary>Pago en línea<span>' + (BF.url ? 'Con enlace' : 'Opcional') + '</span></summary><div class="fold-b">' +
    '<div class="field"><label class="label" for="b-url">Enlace de pago</label><input class="inp" id="b-url" type="url" inputmode="url" value="' + esc(BF.url || '') + '" placeholder="Sitio donde lo pagas" autocomplete="off"></div>' +
    '<div class="field"><label class="label" for="b-ref">Número de cuenta o contrato</label><input class="inp" id="b-ref" value="' + esc(BF.ref || '') + '" placeholder="Lo copio al ir a pagar" autocomplete="off"></div></div></details>';
}
function billSheet(b){
  BF = { id:null, name:'', categoryId:'', accountId:lastAccount(), dueDay:1, lead:0, estimate:0, cycles:{}, active:true, every:1, anchor:null, ...(b ? JSON.parse(JSON.stringify(b)) : {}) };
  const c = BF.id ? billCycle(BF) : null, y = c && !BF.auto ? billYield(BF, c) : 0, pausa = BF.active === false;
  BF._key = c ? c.key : null; BF._auto = !!BF.auto; /* el pago que muestra la ficha: es el que se paga o se mueve */
  let h = '<div class="sheet-h"><b id="sheet-title">' + (BF.id ? esc(billEmoji(BF) + ' ' + BF.name) : 'Nuevo pago fijo') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="billf" novalidate>';
  if (c) h += '<section class="card glow" style="padding:16px"><span class="label">' + (pausa ? 'En pausa' : 'El ' + c.due.getDate() + ' de ' + MESL[c.due.getMonth()]) + '</span><div class="tile-v">' + (pausa ? 'Sin avisos' : c.label) + '</div>' +
    (y >= 500 ? '<span class="tile-s">Tu dinero rinde ≈ ' + aprox(y) + ' mientras tanto</span>' : '') + '</section>' +
    (pausa ? '' : '<div class="two"><div class="field"><label class="label" for="b-amt">Valor de este pago</label><input class="inp num" id="b-amt" inputmode="numeric" value="' + (c.cy.amount ? nf.format(c.cy.amount) : '') + '" placeholder="' + (BF.estimate ? nf.format(BF.estimate) : '0') + '"></div>' +
      '<div class="field"><label class="label" for="b-mueve">Fecha de este pago</label><input class="inp" type="date" id="b-mueve" value="' + iso(c.due) + '"></div></div><p class="note" style="padding:0;margin-top:-6px">Cambian solo este pago. Los siguientes siguen igual.</p>' +
      (BF.auto ? '' : (BF.url ? '<button class="btn block" type="button" id="b-go">Ir a pagar ↗' + (BF.ref ? ' · copio la cuenta' : '') + '</button>' : '') +
        '<button class="btn ' + (BF.url ? 'ghost ' : '') + 'block" type="button" id="b-pay">Ya lo pagué</button>'));
  h += BF.id ? '<details class="fold"><summary>Cambiar todos los pagos<span>' + esc(frecTxt(BF)) + '</span></summary><div class="fold-b">' + billFields() + '</div></details>' : billFields();
  h += '<div class="err" id="b-err"></div><button class="btn ' + (BF.id ? 'ghost ' : '') + 'block" type="submit">' + (BF.id ? 'Guardar cambios' : 'Crear pago fijo') + '</button>';
  if (BF.id) h += '<button class="btn ghost block" type="button" id="b-pausa">' + (pausa ? 'Reanudar' : 'Poner en pausa') + '</button>' + (pausa ? '' : '<button class="btn ghost block" type="button" id="b-ics">Agregar al calendario del celular</button>') + '<button class="btn ghost block" type="button" id="b-del">Eliminar pago fijo</button>';
  openSheet(h + '</form>', 'avisos'); billLive();
}
/* frase de resumen y campos que dependen de lo elegido */
function billLive(){
  if (!BF || !$('#b-fecha')) return;
  const v = $('#b-fecha').value, f = +$('#b-frec').value, lead = +$('#b-lead').value, s = $('#b-sum'), dm = d => d.getDate() + ' de ' + MESL[d.getMonth()];
  $('#b-day2f').hidden = f !== .5; s.hidden = !v; if (!v) return;
  const d = parseISO(v), av = new Date(d); av.setDate(av.getDate() - lead);
  const cada = f === .5 ? 'los días ' + [d.getDate(), +$('#b-day2').value].sort((a, b) => a - b).join(' y ') + ' de cada mes' : f === 1 ? 'el día ' + d.getDate() + ' de cada mes' : f === 12 ? 'cada año, el ' + dm(d) : 'el día ' + d.getDate() + ', cada ' + f + ' meses';
  s.innerHTML = (BF.auto ? 'Se registra solo como gasto el <b>' + dm(d) + '</b>. ' : 'Te aviso el <b>' + dm(av) + '</b>' + (lead ? ' y vence el ' + dm(d) : '') + '. ') + 'Se repite ' + cada + '.' +
    (AV.on || S.demo ? '' : '<br><span class="muted">Para que el aviso llegue al celular, actívalos en Ajustes › Avisos.</span>');
}
/* al escribir el nombre de uno nuevo se llena lo que ya se sabe de él, sin pisar lo que la persona puso */
function billPick(){
  const name = $('#b-name').value.trim(); if (!name || BF.id) return;
  const g = billGuess(name), pon = (id, v) => { const e = $(id); if (v && !e.value) e.value = v; };
  pon('#b-cat', g.categoryId); pon('#b-est', g.estimate ? nf.format(g.estimate) : ''); pon('#b-fecha', g.dueDay ? nextOn(g.dueDay) : '');
  if (g.accountId) $('#b-acc').value = g.accountId; if (g.every > 1) $('#b-frec').value = g.every;
  const i = $('#b-ideas'); if (i) i.hidden = true;
  billLive();
}
function readBill(){
  const hoy = iso(new Date());
  if ($('#b-name')) { BF.name = $('#b-name').value.trim(); BF.lead = +$('#b-lead').value; BF.estimate = leerPesos($('#b-est').value); BF.categoryId = $('#b-cat').value; BF.accountId = $('#b-acc').value;
    BF.url = billUrl($('#b-url').value); BF.ref = $('#b-ref').value.trim(); }
  if (!BF.name) return 'Escribe el nombre del pago.';
  if (pagosFijos().some(b => b.id !== BF.id && norm(b.name) === norm(BF.name))) return 'Ya tienes un pago fijo que se llama ' + BF.name + '.';
  if (!BF.categoryId) return 'Elige una categoría.';
  if (BF.auto && !BF.estimate) return 'Para registrarlo solo, escribe el valor.';
  const v = $('#b-fecha').value, f = +$('#b-frec').value, every = f === .5 ? 1 : f, otro = f === .5 ? +$('#b-day2').value : null; if (!v) return 'Elige la fecha del próximo pago.';
  const esB = enCuotaB(), otro0 = BF.day2 ? (esB ? BF.dueDay : BF.day2) : null, cambia = !BF.id || v !== BF._fecha || every !== (+BF.every || 1) || otro !== otro0;
  const dia = +v.slice(8); if (otro === dia) return 'Los dos pagos del mes no pueden ser el mismo día.';
  if (BF.auto && (cambia || !BF._auto) && v < hoy) return 'Esa fecha ya pasó: elige de hoy en adelante o regístralo primero.';
  /* valor y fecha de este pago */
  const a = $('#b-amt'), mv = $('#b-mueve'), cs = BF.cycles = BF.cycles || {};
  if (a) { const cy = { ...cs[BF._key] }, x = leerPesos(a.value), base = BF._fecha;
    if (x && x !== cy.amount) { cy.amount = x; cy.arrived = cy.arrived || hoy; } else if (!x) delete cy.amount;
    if (mv.value && mv.value !== base) cy.due = mv.value; else delete cy.due;
    if (BF.auto && cy.due && cy.due < hoy) return 'La fecha de este pago ya pasó.';
    if (Object.keys(cy).length) cs[BF._key] = cy; else delete cs[BF._key]; }
  /* fecha o frecuencia nuevas: rigen desde el próximo pago; lo ya pagado no cambia */
  if (cambia) {
    const enB = f === .5 && esB, key = v.slice(0, 7) + (enB ? '-b' : ''), ya = cs[key];
    if (key !== BF._key && ya && (ya.paid || ya.reg)) return 'El pago de ' + MESL[+v.slice(5, 7) - 1] + ' ya está registrado: elige una fecha de otro mes.';
    const viejo = cs[BF._key]; if (viejo && !viejo.paid) { delete cs[BF._key]; const { due, ...r } = viejo; if (Object.keys(r).length) cs[key] = r; }
    const igual = v === BF._fecha && BF.id; /* el 31 se conserva aunque el mes tenga menos días */
    const d0 = igual ? (esB ? BF.day2 : BF.dueDay) : dia;
    if (enB) { BF.day2 = d0; BF.dueDay = otro; } else { BF.dueDay = d0; if (otro) BF.day2 = otro; else delete BF.day2; }
    BF.every = every; BF.anchor = every > 1 ? v.slice(0, 7) : null; BF.desde = v; BF._key = key;
  } else if (BF.auto && !BF._auto) BF.desde = v;
  return '';
}
function storeBill(){
  const rec = BF._rec, b = {}; for (const k of Object.keys(BF)) if (k[0] !== '_') b[k] = BF[k];
  if (!b.auto) delete b.auto;
  S.bills = S.bills || []; if (!b.id) b.id = BF.id = uid();
  const i = S.bills.findIndex(x => x.id === b.id); if (i < 0) S.bills.push(b); else S.bills[i] = b;
  if (rec) S.recurring = S.recurring.filter(r => r.id !== b.id);
  save(); return b;
}
/* uno que se confirma a mano queda pagado solo cuando aparece su gasto cerca de la fecha (por ejemplo, el que registra el atajo del
   banco). El gasto debe nombrarlo (Luz también por Enel o Codensa); si no lo nombra, solo cuenta cuando es el único pago fijo de
   esa categoría y el valor se parece */
const pagoPalabras = b => { const t = billType(b.name); return [norm(b.name)].concat(t ? t[2].split(' ') : []).filter(w => w.length > 2); };
function pagoCoincide(b, t, solo){
  const n = ' ' + norm(t.note || '') + ' '; if (pagoPalabras(b).some(w => n.includes(' ' + w + ' '))) return true;
  return solo && (!b.estimate || (t.amount >= b.estimate * .5 && t.amount <= b.estimate * 2));
}
function billsAutoMatch(){
  let n = 0; const used = new Set(), ids = new Set(S.transactions.map(t => t.id));
  /* si borraste el movimiento con que se pagó un recibo, el recibo vuelve a quedar pendiente */
  for (const b of S.bills || []) for (const k in b.cycles || {}) { const cy = b.cycles[k];
    if (cy.paid && cy.txId && !ids.has(cy.txId)) { delete cy.paid; delete cy.paidOn; delete cy.txId; delete cy.auto; n++; } }
  for (const b of S.bills || []) for (const k in b.cycles || {}) if (b.cycles[k].txId) used.add(b.cycles[k].txId);
  for (const b of S.bills || []) {
    if (b.active === false || b.auto || !b.categoryId) continue;
    const c = billCycle(b); if (c.cy.paid) continue;
    const from = iso(new Date(c.due.getTime() - (b.day2 ? 10 : 26) * 864e5)), to = iso(new Date()), solo = !pagosFijos().some(x => x.id !== b.id && x.active !== false && x.categoryId === b.categoryId);
    const t = S.transactions.find(x => x.type === 'gasto' && !x.pending && x.categoryId === b.categoryId && x.date >= from && x.date <= to && !used.has(x.id) && x.src !== 'programado' && pagoCoincide(b, x, solo));
    if (!t) continue;
    b.cycles = b.cycles || {}; const cy = b.cycles[c.key] = b.cycles[c.key] || {};
    Object.assign(cy, { amount:t.amount, paid:true, paidOn:t.date, txId:t.id, arrived:cy.arrived || null, auto:true }); used.add(t.id); n++;
  }
  return n;
}
/* key: el mes que se ve en pantalla. Si ese mes ya quedó pagado (por ejemplo, con el atajo del banco
   mientras la ficha estaba abierta), no se registra otro gasto ni se salta al mes siguiente. */
function payBill(b, key){
  billsAutoMatch();
  const c = billCycle(b), done = key && (b.cycles || {})[key];
  if (done && done.paid) { save(); closeSheet(); render(); return toast(b.name + ' ya estaba pagado' + (done.auto ? ': lo registró el banco' : '') + (done.paidOn ? ' el ' + fmtShort(parseISO(done.paidOn)) : ''), 3500); }
  if (key && c.key !== key) return toast('Este pago cambió, ábrelo de nuevo');
  const amount = c.amount;
  if (!amount) { billSheet(b); setTimeout(() => { const e = $('#b-err'); if (e) e.textContent = 'Escribe el valor para registrarlo.'; const i = $('#b-amt'); if (i) i.focus(); }, 300); return; }
  const t = { id:uid(), type:'gasto', amount, date:iso(new Date()), ts:Date.now(), accountId:b.accountId || lastAccount(), categoryId:b.categoryId, note:'Pago ' + b.name.toLowerCase(), src:'recibo' };
  moverPlata(() => { S.transactions.push({ ...t }); }, () => {
    sortTx(S);
    b.cycles = b.cycles || {}; const cy = b.cycles[c.key] = b.cycles[c.key] || {};
    Object.assign(cy, { amount, paid:true, paidOn:t.date, txId:t.id, arrived:cy.arrived || null });
    save(); closeSheet(); render();
    const y = cy.arrived ? yieldOn(amount, Math.round((parseISO(t.date) - parseISO(cy.arrived)) / 864e5)) : 0;
    toast(b.name + ' pagado' + (y >= 500 ? ' · rindió ≈ ' + aprox(y) : '') , 3000, 'sale');
  });
}
function icsFor(b){
  const c = billCycle(b), f = d => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  const dias = [b.dueDay].concat(b.day2 || []).map(d => d - (b.lead || 0));
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Caudal//ES','CALSCALE:GREGORIAN','BEGIN:VEVENT',
    'UID:' + b.id + '@caudal', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
    'DTSTART;VALUE=DATE:' + f(c.pay), 'DTEND;VALUE=DATE:' + f(new Date(c.pay.getTime() + 864e5)),
    (dias.every(d => d >= 1) && b.dueDay <= 28 && (b.day2 || 1) <= 28 ? 'RRULE:FREQ=MONTHLY;BYMONTHDAY=' + dias.join(',') : 'RRULE:FREQ=MONTHLY') + ((+b.every || 1) > 1 ? ';INTERVAL=' + b.every : ''),
    'SUMMARY:Pagar ' + b.name + '',
    'DESCRIPTION:Paga hoy ' + b.name + (b.estimate ? ' (≈ ' + money(b.estimate) + ')' : '') + '. Regístralo en Caudal.',
    'BEGIN:VALARM','TRIGGER:PT9H','ACTION:DISPLAY','DESCRIPTION:Pagar ' + b.name,'END:VALARM','END:VEVENT','END:VCALENDAR'];
  return lines.join('\r\n');
}
async function saveIcs(b){
  const data = icsFor(b), filename = 'Pagar ' + b.name + '.ics';
  if (DL) { try { await DL.save({ filename, data }); toast('Abre el archivo para agregarlo a tu calendario', 3200); } catch (e) { if (e && e.code !== 'cancelled') toast('No se pudo guardar el recordatorio'); } return; }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type:'text/calendar' })); a.download = filename; a.click(); toast('Recordatorio listo para tu calendario'); }
  catch (_) { toast('Este navegador no permite guardar el archivo'); }
}
let BSUG = [];
/* ----- Plan: lista completa de pagos fijos ----- */
/* cuánto suman al mes: lo de cada 2 o más meses, repartido */
const pagosMes = () => pagosFijos().filter(b => b.active !== false).reduce((a, b) => a + (b.estimate || billCycle(b).amount || 0) * (b.day2 ? 2 : 1) / (+b.every || 1), 0);
const ingresoFila = r => { const c = cat(r.categoryId); return '<button class="brow" data-rec="' + esc(r.id) + '"><span class="ico">' + esc((c && c.emoji) || '•') + '</span><span class="t"><b>' + esc(r.name) + '</b><span>Entra el ' + diaMes(parseISO(r.next)) + ' · se registra solo</span></span><span class="r"><span class="num pos">' + money(r.amount, true) + '</span></span></button>'; };
/* lo que falta pagar hasta una fecha, desde el pago que toca ahora */
function pagosHasta(b, c, lim){ let s = 0; for (let k = c.base.getFullYear() * 12 + c.base.getMonth(), z = lim.getFullYear() * 12 + lim.getMonth() + 1; k <= z; k++) for (const o of pagosDelMes(b, k)) if (o.base >= c.base && o.due <= lim && !pagoHecho(b, o)) s += o.cy.amount || b.estimate || 0; return s; }
function pagosCard(p){
  const l = billList(), off = pagosFijos().filter(b => b.active === false), inc = ingresosFijos(), pl = planFor(p), tot = pagosMes(), d = (n, v) => '<div><span>' + n + '</span><b class="num">' + v + '</b></div>'; BSUG = suggestRecurring();
  const lim = new Date(); lim.setDate(lim.getDate() + 30); const pend = l.reduce((a, x) => a + pagosHasta(x.b, x.c, lim), 0), gana = earnedThisYear();
  const fila = (b, c) => '<button class="brow" data-bill="' + esc(b.id) + '"><span class="ico">' + esc(billEmoji(b)) + '</span><span class="t"><b>' + esc(b.name) + '</b><span>' + (c ? frecTxt(b) + ' · ' + diaMes(c.due) : 'En pausa') + (c && b.auto ? ' · automático' : '') + '</span></span><span class="r"><span class="num">' + (c ? pagoValor(c) : b.estimate ? money(b.estimate) : '') + '</span>' +
    (!c ? '' : c.state !== 'espera' ? '<span class="bst due">' + c.label + '</span>' : '<span class="bst' + (billDone(b, c) ? ' ok">Pagado ✓' : '">' + (c.dDue <= 0 ? 'Hoy' : c.dDue === 1 ? 'Mañana' : 'En ' + c.dDue + ' días')) + '</span>') + '</span></button>';
  let h = '<section class="card" id="pfijos" data-tono="avisos"><div class="card-h"><h2>Pagos fijos</h2><button type="button" class="pill solid" data-newbill>+ Nuevo</button></div>';
  if (!l.length && !off.length) h += '<p class="insight">Arriendo, servicios, suscripciones o cuotas: lo que pagas cada cierto tiempo. Eliges la fecha y cada cuánto, y te aviso en Inicio o lo registro solo.</p>';
  else h += (l.length ? '<div class="stats3' + (pl && pl.income ? '' : ' two-col') + '">' + d('Al mes', '≈ ' + aprox(tot)) + d('Próximos 30 días', '≈ ' + aprox(pend)) + (pl && pl.income ? d('De tu ingreso', pctDe(tot, pl.income) + '%') : '') + '</div>' : '') + '<div>' + l.map(x => fila(x.b, x.c)).join('') + off.map(b => fila(b)).join('') + '</div>';
  if (inc.length) h += '<span class="label">Ingresos programados</span><div>' + inc.map(ingresoFila).join('') + '</div>';
  if (BSUG.length) h += '<div class="field"><span class="label">Parecen fijos en tu historial</span><div class="pills">' + BSUG.map((s, i) => '<button type="button" class="pill" data-bsug="' + i + '">+ ' + esc(s.name.length > 20 ? s.name.slice(0, 19) + '…' : s.name) + ' · ' + short(s.estimate) + '</button>').join('') + '</div></div>';
  return h + '<details class="fold"><summary>Más opciones</summary><div class="fold-b"><div class="set" style="border-top:0"><div class="t"><b>Programar un ingreso</b><span>Entra solo cada mes, como la nómina.</span></div><button type="button" class="btn sm ghost" data-newrec>Agregar</button></div>' +
    '<div class="set"><div class="t"><b>Rendimiento de tu cuenta</b><span>% efectivo anual, para calcular lo que ganas pagando el día justo.' + (gana >= 500 ? ' Este año, ≈ ' + aprox(gana) + '.' : '') + '</span></div><input inputmode="decimal" id="b-rate" value="' + (S.settings.rate || '') + '" placeholder="Ej. 9" aria-label="Rendimiento anual" style="width:90px"></div></div></details></section>';
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return;
  const d = el.dataset;
  if (d.bill) return billSheet(pagoFijo(d.bill));
  if (d.billpay) { const b = pagoFijo(d.billpay); if (b) payBill(b, billCycle(b).key); return; }
  if (d.newbill !== undefined) return billSheet(null);
  if (d.billgo) { const b = pagoFijo(d.billgo); if (b) billGo(b); return; }
  if (d.bsug) { const s = BSUG[+d.bsug]; if (s) billSheet({ ...s, _ini:nextOn(s.dueDay) }); return; }
  if (!BF || !el.closest('#billf')) return;
  if (d.bidea) { $('#b-name').value = d.bidea; return billPick(); }
  if (d.bauto) { BF.auto = d.bauto === '1'; document.querySelectorAll('[data-bauto]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.bauto === '1') === BF.auto))); return billLive(); }
  const mal = () => { const err = readBill(); if (err) $('#b-err').textContent = err; return err; };
  if (el.id === 'b-pay') { if (mal()) return; const b = storeBill(); return payBill(b, BF._key); }
  if (el.id === 'b-go') return billGo(BF);
  if (el.id === 'b-ics') { if (!mal()) saveIcs(storeBill()); return; }
  if (el.id === 'b-pausa') { const on = BF.active === false; if (on) { BF.active = true; const hoy = iso(new Date()); if (!BF.desde || BF.desde < hoy) BF.desde = hoy; } else BF.active = false; /* al reanudar no se registra lo de la pausa */
    storeBill(); closeSheet(); render(); return toast(on ? 'Pago fijo activo otra vez' : 'Pago fijo en pausa', 0, 'avisos'); }
  if (el.id === 'b-del') { if (!BF._arm) { BF._arm = true; el.textContent = 'Toca otra vez para eliminar'; el.className = 'btn danger block'; return; }
    S.bills = (S.bills || []).filter(b => b.id !== BF.id); S.recurring = (S.recurring || []).filter(r => r.id !== BF.id); save(); closeSheet(); render(); return toast('Pago fijo eliminado', 0, 'avisos'); }
});
document.addEventListener('change', e => { if (!BF) return; const id = e.target.id; if (id === 'b-name') billPick(); else if (id === 'b-frec' || id === 'b-fecha' || id === 'b-day2' || id === 'b-lead') billLive(); });
document.addEventListener('submit', e => {
  if (e.target.id !== 'billf') return; e.preventDefault();
  const err = readBill(); if (err) { $('#b-err').textContent = err; return; }
  const nuevo = !BF.id; storeBill(); closeSheet(); runRecurring(); render(); toast(nuevo ? 'Pago fijo creado' : 'Pago fijo guardado', 0, 'avisos');
}, true);
document.addEventListener('input', e => { const t = e.target; if (t.id === 'b-amt' || t.id === 'b-est') { pesosCampo(t); } });
document.addEventListener('change', e => { if (e.target.id === 'b-rate') { const v = parseFloat(String(e.target.value).replace(',', '.')); S.settings.rate = v > 0 && v < 100 ? v : 0; save(); toast('Rendimiento guardado'); } });
S.bills = S.bills || [];
