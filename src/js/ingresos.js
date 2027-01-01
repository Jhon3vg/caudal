/* Ingresos fijos: lo que entra cada cierto tiempo, en su propia tarjeta de Plan (pedido de Yeferson, 30 dic; antes iba dentro de Pagos fijos).
   Dos clases: 'fijo' (la nómina, un arriendo que te pagan), en un día o entre dos fechas (hasta), y 'rend', el rendimiento de una cuenta:
   con su tasa anual o mensual, Caudal calcula cuánto rindió según el saldo que tuvo cada día.
   Viven en S.bills con tipo 'ingreso' y siempre active:false: una versión anterior de la app los ve como un pago fijo en pausa y nunca los
   registra como gasto. Lo que manda es on. En la base, lo suyo va dentro de cycles._ (nube.js), sin columnas nuevas.
   Los ingresos programados de antes (S.recurring) se ven y se manejan igual; al guardar uno pasa a S.bills con su mismo id. */
const ingDe = r => ({ id:r.id, tipo:'ingreso', active:false, on:r.active !== false, clase:'fijo', name:r.name, categoryId:r.categoryId, accountId:r.accountId, dueDay:r.day, lead:0, estimate:r.amount, cycles:{}, every:1, anchor:null, auto:true, desde:r.next, _rec:true });
const ingresosTodos = () => { const bs = (S.bills || []).filter(esIngFijo), ids = new Set((S.bills || []).map(b => b.id)); return bs.concat((S.recurring || []).filter(r => r.type === 'ingreso' && !ids.has(r.id)).map(ingDe)); };
const ingreso = id => ingresosTodos().find(g => g.id === id);
/* el comentario con que queda cada ingreso lo decide la persona (pedido del 1 ene); uno creado antes de eso sigue con su nombre hasta que lo cambie */
const ingNota = g => g.nota || g.name;
const rendimientos = () => (S.bills || []).filter(g => esIngFijo(g) && g.clase === 'rend' && g.on !== false);
/* la tasa siempre se compara en efectivo anual */
const tasaEA = g => g.per === 'mes' ? (Math.pow(1 + g.tasa / 100, 12) - 1) * 100 : +g.tasa || 0;
/* lo que rinde una cuenta: su propio rendimiento; sin ninguno creado, la tasa general de antes */
function rate(acc){ const l = rendimientos(); if (!l.length) return +(S.settings.rate || 0); const a = accById(acc), g = l.find(x => x.accountId === acc || (a && a.parentAcc === x.accountId)); return g ? tasaEA(g) : 0; }
/* interés de un periodo de pago: el saldo al cierre de cada día (con sus bolsillos) por la tasa. Los días que faltan usan el saldo de hoy */
function rendCalc(g, o){
  if (!(g.tasa > 0)) return 0;
  const k = o.k - (+g.every || 1), ini = dueIn(Math.floor(k / 12), k % 12, g.dueDay), ids = new Set([g.accountId, ...S.accounts.filter(a => a.parentAcc === g.accountId).map(a => a.id)]), hoy = iso(new Date()), s0 = iso(ini), dia = {}; let bal = 0, suma = 0, n = 0;
  const pon = (id, v, f) => { if (!ids.has(id)) return; if (f <= s0) bal += v; else dia[f] = (dia[f] || 0) + v; };
  for (const t of S.transactions) { if (t.date > hoy) continue;
    if (t.type === 'gasto') pon(t.accountId, -t.amount, t.date); else if (t.type !== 'transferencia') pon(t.accountId, t.amount, t.date); else if (!t.pending) { pon(t.accountId, -t.amount, t.date); pon(t.toAccountId, t.amount, t.date); } }
  for (const x = new Date(ini); iso(x) < iso(o.base); x.setDate(x.getDate() + 1)) { const f = iso(x); if (f > s0) bal += dia[f] || 0; suma += Math.max(0, bal); n++; }
  /* mensual: la tasa completa por cada mes sobre el saldo promedio; anual: la parte de un día por cada día */
  return redondo(g.per === 'mes' ? (n ? suma / n : 0) * g.tasa / 100 * (+g.every || 1) : suma * (Math.pow(1 + g.tasa / 100, 1 / 365) - 1));
}
const ingHecho = o => !!(o.cy.got || o.cy.reg || o.cy.omit);
/* el último día en que puede llegar, si es entre dos fechas; el rango puede pasar al mes siguiente (del 28 al 3) */
const ingFin = (g, o) => !g.hasta || o.cy.due ? o.due : dueIn(o.base.getFullYear(), o.base.getMonth() + (g.hasta < g.dueDay ? 1 : 0), g.hasta);
/* el ingreso que toca ahora: uno sin confirmar se queda hasta 20 días después de su fecha */
function ingCiclo(g){
  const t = new Date(); t.setHours(12, 0, 0, 0); const k0 = t.getFullYear() * 12 + t.getMonth(), l = [], dias = d => Math.round((d - t) / 864e5);
  for (let k = k0 - 2, tras = 0; k <= k0 + 60 && tras < 4; k++) { const os = pagosDelMes(g, k); l.push(...os); if (k > k0) tras += os.length; }
  const o = l.find(x => !ingHecho(x) && dias(ingFin(g, x)) >= -20) || l[l.length - 1]; if (!o) return null;
  const fin = ingFin(g, o), dIni = dias(o.due), dFin = dias(fin), en = n => n <= 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días', rango = 'entre el ' + (o.due.getMonth() === fin.getMonth() ? o.due.getDate() : diaMes(o.due)) + ' y el ' + diaMes(fin);
  const label = g.auto ? 'Se registra ' + en(dIni) : dFin < 0 ? 'Debía llegar el ' + diaMes(fin) : dIni > 0 ? 'Llega ' + en(dIni) : dFin > 0 ? 'Llega ' + rango : 'Llega hoy';
  return { ...o, fin, dIni, dFin, label, rango, amount:o.cy.amount || (g.clase === 'rend' ? rendCalc(g, o) : g.estimate || 0), real:!!o.cy.amount || (!!g.auto && g.clase !== 'rend') };
}
/* sale en Pendientes desde el día en que puede llegar; los que se registran solos no piden nada */
const ingAvisa = (g, c) => !g.auto && !ingHecho(c) && c.dIni <= 0;
const ingLista = () => ingresosTodos().filter(g => g.on !== false).map(g => ({ g, c:ingCiclo(g) })).filter(x => x.c).sort((x, y) => x.c.due - y.c.due);
const ingValor = c => !c.amount ? 'Sin valor' : c.real ? money(c.amount) : '≈\u00a0' + aprox(c.amount);
const ingIco = g => { const c = cat(g.categoryId); return (c && c.emoji) || (g.clase === 'rend' ? '📈' : '💰'); };
const ingFrec = g => g.clase === 'rend' ? String(g.tasa).replace('.', ',') + '% ' + (g.per === 'mes' ? 'mensual' : 'anual') + ' en ' + accShort(g.accountId) : frecTxt(g);

/* ----- uno queda como recibido solo cuando aparece su ingreso (a mano, por voz o el que llega del banco): debe nombrarlo o, si es el único
   de su categoría y cuenta, parecerse en el valor. Así uno automático tampoco se duplica ----- */
function ingAutoMatch(){
  const l = (S.bills || []).filter(esIngFijo); if (!l.length) return 0;
  let n = 0; const ids = new Set(S.transactions.map(t => t.id)), usados = new Set();
  for (const g of l) for (const k in g.cycles || {}) { const cy = g.cycles[k]; if (cy.got && cy.txId && !ids.has(cy.txId)) { delete cy.got; delete cy.gotOn; delete cy.txId; n++; } else if (cy.txId) usados.add(cy.txId); }
  const hoy = iso(new Date());
  for (const g of l) { if (g.on === false) continue; const c = ingCiclo(g); if (!c || ingHecho(c)) continue;
    const de = new Date(c.due), a = new Date(c.fin); de.setDate(de.getDate() - (g.day2 ? 4 : 7)); a.setDate(a.getDate() + (g.day2 ? 7 : 20)); const s = iso(de), e = iso(a) < hoy ? iso(a) : hoy; if (s > hoy) continue;
    const noms = [g.name, ingNota(g)].map(x => ' ' + norm(x) + ' '), solo = !l.some(x => x.id !== g.id && x.on !== false && x.categoryId === g.categoryId && x.accountId === g.accountId);
    const t = S.transactions.find(t => t.type === 'ingreso' && !t.pending && t.date >= s && t.date <= e && !usados.has(t.id) && !esDeOtros(t) && t.categoryId === g.categoryId && (t.src !== 'programado' || t.auto === g.id) && (!g.creado || t.date > g.creado || iso(c.due) <= g.creado) && /* lo que entró antes de crearlo no cuenta como el próximo */
      (noms.some(x => (' ' + norm(t.note || '') + ' ').includes(x)) || (solo && t.accountId === g.accountId && (g.clase === 'rend' || !c.amount || (t.amount >= c.amount * .5 && t.amount <= c.amount * 2)))));
    if (!t) continue; g.cycles = g.cycles || {}; g.cycles[c.key] = { ...c.cy, amount:t.amount, got:true, gotOn:t.date, txId:t.id }; usados.add(t.id); n++; }
  return n;
}
/* el id sale del ingreso y su mes: si dos aparatos lo registran, es el mismo movimiento */
const ingTx = (g, key, amount, date) => ({ id:'if-' + g.id + '-' + key, type:'ingreso', amount, date, ts:Date.now(), accountId:g.accountId, categoryId:g.categoryId, note:ingNota(g), src:'programado', auto:g.id });
function runIngresos(){
  const hoy = iso(new Date()), h = new Date(), k1 = h.getFullYear() * 12 + h.getMonth(); let n = 0; ingAutoMatch();
  const ids = new Set(S.transactions.map(t => t.id));
  for (const g of S.bills || []) { if (!esIngFijo(g) || !g.auto || g.on === false || !g.desde) continue; const [y, m] = g.desde.split('-').map(Number);
    for (let k = Math.max(y * 12 + m - 1, k1 - 24); k <= k1; k++) for (const o of pagosDelMes(g, k)) { const f = iso(o.due); if (f > hoy || ingHecho(o)) continue;
      const amount = redondo(o.cy.amount || (g.clase === 'rend' ? rendCalc(g, o) : g.estimate)), t = ingTx(g, o.key, amount, f); g.cycles = g.cycles || {};
      if (!amount) { g.cycles[o.key] = { ...o.cy, reg:true }; continue; } /* la cuenta estuvo vacía: no hay nada que registrar */
      if (!ids.has(t.id)) { S.transactions.push(t); ids.add(t.id); n++; }
      g.cycles[o.key] = { ...o.cy, amount, got:true, gotOn:f, txId:t.id, reg:true }; } }
  return n;
}

/* ----- la tarjeta en Plan ----- */
/* ingresos que se repiten en el historial y aún no están; el rango sale de los días en que han llegado */
function ingSugiere(){
  const per = [0, -1, -2].map(o => period(o)), m = {}, ya = new Set(ingresosTodos().map(g => norm(g.name))), out = [];
  for (const t of S.transactions) { if (t.type !== 'ingreso' || !t.note || !t.categoryId || t.auto || t.pending || t.src === 'intereses' || esDeOtros(t)) continue; const i = per.findIndex(p => inP(t, p)); if (i < 0) continue;
    const k = norm(t.note) + '|' + t.categoryId, e = m[k] = m[k] || { t, ps:new Set(), v:[], d:[] }; e.ps.add(i); e.v.push(t.amount); e.d.push(+t.date.slice(8)); }
  for (const e of Object.values(m)) { if (e.ps.size < 2 || e.v.length > e.ps.size + 1 || ya.has(norm(e.t.note))) continue; const d = e.d.sort((a, b) => a - b), a = d[0], z = d[d.length - 1];
    out.push({ name:e.t.note, clase:'fijo', estimate:e.v.sort((x, y) => x - y)[Math.floor(e.v.length / 2)], categoryId:e.t.categoryId, accountId:e.t.accountId, dueDay:z - a <= 10 ? a : d[Math.floor(d.length / 2)], ...(z > a && z - a <= 10 ? { hasta:z } : {}) }); }
  if (+S.settings.rate && !rendimientos().length) out.unshift({ clase:'rend', tasa:+S.settings.rate, per:'anual', dueDay:INT_DIA, txt:'Rendimiento · ' + String(S.settings.rate).replace('.', ',') + '%' });
  return out.slice(0, 3);
}
let ISUG = [];
function ingresosCard(){
  const l = ingLista(), off = ingresosTodos().filter(g => g.on === false), d = (n, v) => '<div><span>' + n + '</span><b class="num">' + v + '</b></div>'; ISUG = ingSugiere();
  const mes = l.reduce((s, { g, c }) => s + (g.clase === 'rend' ? c.amount : g.estimate || c.amount || 0) * (g.day2 ? 2 : 1) / (+g.every || 1), 0), prox = l.reduce((s, { g, c }) => s + (c.dIni <= 30 && !ingHecho(c) ? c.amount : 0), 0);
  const fila = (g, c) => '<button type="button" class="brow" data-ing="' + esc(g.id) + '"><span class="ico">' + esc(ingIco(g)) + '</span><span class="t"><b>' + esc(g.name) + '</b><span>' + (c ? esc(ingFrec(g)) + ' · ' + (c.fin > c.due ? diaMes(c.due) + ' al ' + diaMes(c.fin) : diaMes(c.due)) : 'En pausa') + '</span></span><span class="r"><span class="num">' + (c ? ingValor(c) : g.estimate ? money(g.estimate) : '') + '</span>' +
    (c ? '<span class="bst">' + (g.auto ? 'Automático' : c.dIni <= 0 ? 'Por llegar' : c.dIni === 1 ? 'Mañana' : 'En ' + c.dIni + ' días') + '</span>' : '') + '</span></button>';
  return '<section class="card" id="pingresos" data-tono="entra"><div class="card-h"><h2>Ingresos fijos</h2><button type="button" class="pill solid" data-ingnuevo>+ Nuevo</button></div>' +
    (l.length || off.length ? (l.length ? '<div class="stats3 two-col">' + d('Al mes', '≈ ' + aprox(mes)) + d('Próximos 30 días', '≈ ' + aprox(prox)) + '</div>' : '') + '<div>' + l.map(x => fila(x.g, x.c)).join('') + off.map(g => fila(g)).join('') + '</div>'
      : '<p class="insight">Tu nómina, un arriendo que te pagan o lo que rinde una cuenta. Eliges la fecha, o entre qué días suele llegar.</p>') +
    (ISUG.length ? '<div class="field"><span class="label">Parecen fijos en tu historial</span><div class="pills">' + ISUG.map((s, i) => '<button type="button" class="pill" data-ingsug="' + i + '">+ ' + esc(s.txt || s.name.slice(0, 20) + ' · ' + short(s.estimate)) + '</button>').join('') + '</div></div>' : '') + '</section>';
}

/* ----- la ficha ----- */
let IG = null;
const ING_IDEAS = ['Nómina', 'Arriendo', 'Pensión', 'Honorarios'];
const ingSeg = (attr, ops, v) => '<div class="seg" role="group">' + ops.map(([k, t]) => '<button type="button" data-' + attr + '="' + k + '" aria-pressed="' + (String(v) === String(k)) + '">' + t + '</button>').join('') + '</div>';
const ingEnB = () => String(IG._key || '').endsWith('-b');
/* cómo queda en el historial: comentario y categoría. Con n = '1' son los de uno solo, al registrarlo */
const ingQueda = (n, nota, cid, ph) => '<div class="field"><label class="label" for="ing-nota' + n + '">Comentario</label><input class="inp" id="ing-nota' + n + '" value="' + esc(nota) + '" placeholder="' + ph + '" maxlength="160" autocomplete="off" autocapitalize="sentences"></div>' +
  '<div class="field"><label class="label" for="ing-cat' + n + '">Categoría</label><select class="inp" id="ing-cat' + n + '">' + catOptions('ingreso', cid) + '</select></div>';
function ingCampos(){
  const rend = IG.clase === 'rend', f = frecDe(IG), otro = ingEnB() ? IG.dueDay : IG.day2 || (IG.dueDay > 15 ? IG.dueDay - 15 : IG.dueDay + 15);
  const cuentas = '<div class="field"><label class="label" for="ing-acc">' + (rend ? 'Cuenta que rinde' : 'Llega a') + '</label><select class="inp" id="ing-acc">' + accOptions(IG.accountId) + '</select></div>';
  return (IG.id ? '' : '<div class="field"><span class="label">Qué es</span>' + ingSeg('ingclase', [['fijo', 'Un ingreso'], ['rend', 'Rendimiento de una cuenta']], IG.clase) + '</div>') +
    (rend ? cuentas + '<div class="two"><div class="field"><label class="label" for="ing-tasa">Tasa (%)</label><input class="inp num" id="ing-tasa" inputmode="decimal" value="' + (IG.tasa ? String(IG.tasa).replace('.', ',') : '') + '" placeholder="Ej. 9"></div><div class="field"><span class="label">Es</span>' + ingSeg('ingper', [['anual', 'Anual'], ['mes', 'Mensual']], IG.per) + '</div></div>'
      : '<div class="field"><label class="label" for="ing-name">Nombre</label><input class="inp" id="ing-name" value="' + esc(IG.name) + '" placeholder="Ej. Nómina" autocomplete="off" autocapitalize="sentences">' + (!IG.id && !IG.name ? '<div class="pills" id="ing-ideas">' + ING_IDEAS.map(n => '<button type="button" class="pill" data-ingidea="' + n + '">' + n + '</button>').join('') + '</div>' : '') + '</div>' +
        '<div class="field"><label class="label" for="ing-est">Valor</label><input class="inp num" id="ing-est" inputmode="numeric" ' + pesosVal(IG.estimate) + ' placeholder="Si cambia, lo que suele llegar"></div>' +
        '<div class="field"><span class="label">Cuándo llega</span>' + ingSeg('ingrango', [['', 'Un día'], ['1', 'Entre dos fechas']], IG._rango ? '1' : '') + '</div>') +
    '<div class="two"><div class="field"><label class="label" for="ing-fecha">' + (rend ? 'Próximo pago' : IG._rango ? 'Desde' : 'Próxima fecha') + '</label><input class="inp" type="date" id="ing-fecha" value="' + IG._fecha + '"></div>' +
    (IG._rango ? '<div class="field"><label class="label" for="ing-hasta">Hasta</label><input class="inp" type="date" id="ing-hasta" value="' + IG._hasta + '"></div></div><div>' : '') +
    '<div class="field"><label class="label" for="ing-frec">Cada cuánto</label><select class="inp" id="ing-frec">' + opciones(PAGO_FREC.filter(x => x[0] >= 1 || (!rend && !IG._rango)), f) + '</select></div></div>' +
    '<div class="field" id="ing-day2f"' + (f === .5 ? '' : ' hidden') + '><label class="label" for="ing-day2">El otro día del mes</label><select class="inp" id="ing-day2">' + opciones(Array.from({ length:31 }, (_, i) => [i + 1, i + 1]), otro) + '</select></div>' +
    (rend ? '' : cuentas) + ingQueda('', rend ? IG.nota || IG.name : IG.nota || '', IG.categoryId, rend ? 'Escribe tu comentario' : 'Si lo dejas vacío, el nombre') +
    (IG._rango ? '' : '<div class="field"><span class="label">Cuando llegue la fecha</span>' + ingSeg('ingauto', [['', 'Solo avisarme'], ['1', 'Registrarlo solo']], IG.auto ? '1' : '') + '</div>') +
    '<p class="bsum" id="ing-sum"></p>';
}
function ingSheet(g){
  const c = g && g.id ? ingCiclo(g) : null;
  IG = { id:null, tipo:'ingreso', active:false, on:true, clase:'fijo', name:'', categoryId:'', accountId:lastAccount(), dueDay:1, lead:0, estimate:0, cycles:{}, every:1, anchor:null, per:'anual', ...(g ? JSON.parse(JSON.stringify(g)) : {}) };
  IG._key = c ? c.key : null; IG._rango = !!IG.hasta; IG._fecha = c ? iso(c.base) : g ? nextOn(IG.dueDay) : ''; IG._ini = IG._fecha; IG._eraAuto = !!IG.auto;
  if (IG.hasta && IG._fecha) { const b = parseISO(IG._fecha); IG._hasta = iso(dueIn(b.getFullYear(), b.getMonth() + (IG.hasta < IG.dueDay ? 1 : 0), IG.hasta)); } else IG._hasta = ''; IG._hini = IG._hasta;
  IG._c = c && { due:iso(c.due), label:c.label, amount:c.amount, cy:c.cy, dIni:c.dIni }; ingDraw(true);
}
function ingDraw(nueva){
  const c = IG._c, pausa = IG.on === false, hoy = iso(new Date()), abierto = !nueva && $('#sheet details.fold') && $('#sheet details.fold').open;
  let h = '<div class="sheet-h"><b id="sheet-title">' + (IG.id ? esc(ingIco(IG) + ' ' + IG.name) : 'Nuevo ingreso fijo') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="ingf" novalidate>';
  if (c) h += '<section class="card glow" style="padding:16px"><span class="label">' + (pausa ? 'En pausa' : c.label) + '</span><div class="tile-v num">' + (c.amount ? (c.cy.amount || (IG.auto && IG.clase !== 'rend') ? money(c.amount) : '≈\u00a0' + aprox(c.amount)) : 'Sin valor') + '</div>' + (IG.clase === 'rend' ? '<span class="tile-s">Con el saldo de cada día y tu tasa del ' + esc(ingFrec(IG)) + '</span>' : '') + (IG.auto ? '<span class="tile-s">Queda como ' + esc(ingNota(IG)) + ', en ' + esc((cat(IG.categoryId) || { name:'sin categoría' }).name) + '</span>' : '') + '</section>' +
    (pausa ? '' : '<div class="two"><div class="field"><label class="label" for="ing-amt">' + (IG.auto ? 'Valor de este' : 'Valor que llegó') + '</label><input class="inp num" id="ing-amt" inputmode="numeric" ' + pesosVal(c.cy.amount) + ' placeholder="' + (c.amount ? cifra(c.amount) : '0') + '"></div>' +
      '<div class="field"><label class="label" for="ing-cuando">' + (IG.auto ? 'Fecha de este' : 'Cuándo llegó') + '</label><input class="inp" type="date" id="ing-cuando" value="' + (IG.auto ? c.due : c.due < hoy ? c.due : hoy) + '"></div></div>' +
      (IG.auto ? '' : ingQueda('1', IG._n1 !== undefined ? IG._n1 : ingNota(IG), IG._c1 || IG.categoryId, 'Escribe tu comentario') + '<button class="btn block" type="button" data-ingllego>Ya llegó, registrarlo</button>') + (c.dIni <= 0 || IG.auto ? '<button class="btn ghost block" type="button" data-ingomite>Esta vez no llega</button>' : ''));
  h += IG.id ? '<details class="fold"' + (abierto ? ' open' : '') + '><summary>Cambiar todos<span>' + esc(ingFrec(IG)) + '</span></summary><div class="fold-b">' + ingCampos() + '</div></details>' : ingCampos();
  h += '<div class="err" id="ing-err"></div><button class="btn ' + (IG.id ? 'ghost ' : '') + 'block" type="submit">' + (IG.id ? 'Guardar cambios' : 'Crear ingreso fijo') + '</button>' +
    (IG.id ? '<div class="par"><button class="btn ghost block" type="button" data-ingpausa>' + (pausa ? 'Reanudar' : 'Poner en pausa') + '</button><button class="btn ghost block" type="button" data-ingborra>Eliminar ingreso fijo</button></div>' : '') + '</form>';
  if (nueva || $('#sheet').hidden) openSheet(h, 'entra'); else { const y = $('#sheet').scrollTop; hojaTono('entra').innerHTML = '<div class="grab"></div>' + h; $('#sheet').scrollTop = y; }
  ingResumen();
}
/* lo escrito pasa a IG sin validar, para poder redibujar la ficha */
function ingLee(){
  const v = k => { const e = $('#ing-' + k); return e ? e.value : null; }, pon = (k, f) => { const x = v(k); if (x !== null) f(x); };
  pon('name', x => IG.name = x.trim()); pon('est', x => IG.estimate = leerPesos(x)); pon('acc', x => IG.accountId = x); pon('cat', x => IG.categoryId = x); pon('nota', x => { x = notaCanon(x); if (x) IG.nota = x; else delete IG.nota; }); pon('nota1', x => IG._n1 = x); pon('cat1', x => IG._c1 = x); pon('tasa', x => IG.tasa = parseFloat(x.replace(',', '.')) || 0);
  pon('fecha', x => IG._fecha = x); pon('hasta', x => IG._hasta = x); pon('frec', x => { IG._f = +x; }); pon('day2', x => { IG._otro = +x; });
}
function ingResumen(){
  const s = $('#ing-sum'); if (!s) return; ingLee(); const f = IG._f; $('#ing-day2f').hidden = f !== .5; s.hidden = !IG._fecha; if (!IG._fecha) return;
  const d = parseISO(IG._fecha), z = IG._rango && IG._hasta ? parseISO(IG._hasta) : null, dm = x => x.getDate() + ' de ' + MESL[x.getMonth()], cada = f === .5 ? 'los días ' + [d.getDate(), IG._otro].sort((a, b) => a - b).join(' y ') + ' de cada mes' : f === 1 ? 'cada mes' : f === 12 ? 'cada año' : 'cada ' + f + ' meses';
  let x = z ? 'Te aviso desde el <b>' + dm(d) + '</b> y espero hasta el ' + dm(z) + '. ' : (IG.auto ? 'Se registra solo el <b>' : 'Te aviso el <b>') + dm(d) + '</b>. ';
  if (IG.clase === 'rend' && IG.tasa > 0) { const v = rendCalc({ ...IG, dueDay:d.getDate(), every:f }, { k:d.getFullYear() * 12 + d.getMonth(), base:d }); x += v ? 'Con tus saldos serían ≈ <b>' + aprox(v) + '</b>. ' : ''; }
  s.innerHTML = x + 'Se repite ' + cada + '.';
}
/* valida y deja IG listo para guardar; devuelve el error o '' */
function ingValida(){
  ingLee(); const rend = IG.clase === 'rend', hoy = iso(new Date()), cs = IG.cycles = IG.cycles || {};
  if (rend) { if (!(IG.tasa > 0 && IG.tasa < 100)) return 'Escribe la tasa que paga la cuenta, por ejemplo 9.'; const a = accById(IG.accountId); if (!a || isCard(a) || esDeuda(a)) return 'Elige una cuenta tuya que no sea tarjeta.';
    if (ingresosTodos().some(g => g.id !== IG.id && g.clase === 'rend' && g.accountId === IG.accountId)) return 'Esa cuenta ya tiene su rendimiento.'; if (!IG.nota) return 'Escribe el comentario con que va a quedar.'; IG.name = 'Rendimiento ' + accShort(IG.accountId); }
  if (!IG.name) return 'Escribe el nombre del ingreso.';
  if (!rend && ingresosTodos().some(g => g.id !== IG.id && norm(g.name) === norm(IG.name))) return 'Ya tienes un ingreso fijo que se llama ' + IG.name + '.';
  if (!IG.categoryId || !cat(IG.categoryId)) return 'Elige una categoría.';
  if (IG._rango) IG.auto = false; if (IG.auto && !rend && !IG.estimate) return 'Para registrarlo solo, escribe el valor.';
  const v = IG._fecha, f = IG._f, every = f === .5 ? 1 : f, otro = f === .5 ? IG._otro : null, dia = +v.slice(8); if (!v) return 'Elige la fecha.'; if (otro === dia) return 'Los dos días del mes no pueden ser el mismo.';
  if (IG._rango) { if (!IG._hasta) return 'Elige hasta qué fecha puede llegar.'; const n = Math.round((parseISO(IG._hasta) - parseISO(v)) / 864e5); if (n < 1 || n > 20) return 'Entre las dos fechas debe haber de 1 a 20 días.'; }
  const esB = ingEnB(), otro0 = IG.day2 ? (esB ? IG.dueDay : IG.day2) : null, cambia = !IG.id || v !== IG._ini || every !== (+IG.every || 1) || otro !== otro0;
  if (IG.auto && (cambia || !IG._eraAuto) && v < hoy) return 'Esa fecha ya pasó: elige de hoy en adelante o regístralo primero.';
  if (cambia) { const enB = f === .5 && esB, key = v.slice(0, 7) + (enB ? '-b' : ''), ya = cs[key]; if (IG._key !== key && ya && (ya.got || ya.reg)) return 'El ingreso de ' + MESL[+v.slice(5, 7) - 1] + ' ya está registrado: elige una fecha de otro mes.';
    const viejo = cs[IG._key]; if (viejo && !viejo.got && !viejo.reg) delete cs[IG._key];
    const d0 = v === IG._ini && IG.id ? (esB ? IG.day2 : IG.dueDay) : dia; if (enB) { IG.day2 = d0; IG.dueDay = otro; } else { IG.dueDay = d0; if (otro) IG.day2 = otro; else delete IG.day2; }
    IG.every = every; IG.anchor = every > 1 ? v.slice(0, 7) : null; IG.desde = v; IG._key = key; IG._movio = true; IG.creado = hoy;
  } else if (IG.auto && !IG._eraAuto) IG.desde = v;
  if (IG._rango) IG.hasta = +IG._hasta.slice(8); else delete IG.hasta;
  /* valor y fecha solo de este */
  if (IG.auto && !IG._movio && $('#ing-amt')) { const cy = { ...cs[IG._key] }, a = leerPesos($('#ing-amt')), q = $('#ing-cuando').value; if (a) cy.amount = a; else delete cy.amount;
    if (q && q !== IG._ini) { if (q < hoy) return 'La fecha de este ingreso ya pasó.'; cy.due = q; } else delete cy.due; if (Object.keys(cy).length) cs[IG._key] = cy; else delete cs[IG._key]; }
  return '';
}
function ingGuarda(){
  if (IG.clase !== 'rend') { delete IG.tasa; delete IG.per; }
  const g = {}; for (const k of Object.keys(IG)) if (k[0] !== '_') g[k] = IG[k]; g.active = false; if (!g.auto) delete g.auto; if (!g.id) g.id = IG.id = uid();
  S.bills = S.bills || []; const i = S.bills.findIndex(b => b.id === g.id); if (i < 0) S.bills.push(g); else S.bills[i] = g;
  S.recurring = (S.recurring || []).filter(r => r.id !== g.id); save(); return g;
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.ing) { const g = ingreso(d.ing); return g && ingSheet(g); }
  if (d.ingnuevo !== undefined) return ingSheet(null);
  if (d.ingsug) { const s = ISUG[+d.ingsug]; if (s) { const { txt, ...g } = s; ingSheet(g); } return; }
  if (!IG || !el.closest('#ingf')) return;
  const err = m => { $('#ing-err').textContent = m; return true; }, fin = (m, ms) => { closeSheet(); render(); toast(m, ms || 0, 'entra'); };
  if (d.ingclase || d.ingper || d.ingrango !== undefined || d.ingauto !== undefined) { ingLee(); if (IG._f) { IG.every = IG._f === .5 ? 1 : IG._f; if (!IG.id) { if (IG._f === .5) IG.day2 = IG._otro; else delete IG.day2; } }
    if (d.ingclase) { IG.clase = d.ingclase; if (d.ingclase === 'rend') { IG._rango = false; delete IG.day2; } } if (d.ingper) IG.per = d.ingper; if (d.ingauto !== undefined) IG.auto = !!d.ingauto;
    if (d.ingrango !== undefined) { IG._rango = !!d.ingrango; if (IG._rango) { if (!IG.id) delete IG.day2; if (!IG._hasta && IG._fecha) { const x = parseISO(IG._fecha); x.setDate(x.getDate() + 3); IG._hasta = iso(x); } } }
    return ingDraw(); }
  if (d.ingidea) { $('#ing-name').value = d.ingidea; $('#ing-ideas').hidden = true; const s = $('#ing-cat'), c = d.ingidea === 'Nómina' ? salaryCat() : S.categories.find(c => c.type === 'ingreso' && !c.hidden && norm(c.name) === norm(d.ingidea)); if (c && !s.value) s.value = c.id; return; }
  if (d.ingllego !== undefined) { const a = redondo(leerPesos($('#ing-amt')) || IG._c.amount), q = $('#ing-cuando').value; if (!a) return err('Escribe el valor que llegó.'); if (!q || q > iso(new Date())) return err('Elige la fecha en que llegó.');
    const nota = notaCanon($('#ing-nota1').value), cid = $('#ing-cat1').value; if (!nota) return err('Escribe el comentario.'); if (!cid) return err('Elige una categoría.');
    const key = IG._key, t = { ...ingTx(IG, key, a, q), note:nota, categoryId:cid }; if (S.transactions.some(x => x.id === t.id)) return err('Ya está registrado.'); const g = S.bills.find(b => b.id === IG.id); if (!g) return;
    S.transactions.push(t); g.cycles = { ...g.cycles, [key]:{ ...(g.cycles || {})[key], amount:a, got:true, gotOn:q, txId:t.id } }; sortTx(S); save(); return fin(g.name + ' registrado', 2600); }
  if (d.ingomite !== undefined) { const key = IG._key, g0 = S.bills.find(b => b.id === IG.id); if (!g0) { const m = ingValida(); if (m) return err(m); } const g = g0 || ingGuarda(); g.cycles = { ...g.cycles, [key]:{ ...(g.cycles || {})[key], omit:true } }; save(); return fin('Listo, espero el siguiente', 2600); }
  if (d.ingpausa !== undefined) { const on = IG.on === false; IG._f = frecDe(IG); IG.on = on; if (on) { const hoy = iso(new Date()); if (!IG.desde || IG.desde < hoy) IG.desde = hoy; } ingGuarda(); return fin(on ? 'Ingreso fijo activo otra vez' : 'Ingreso fijo en pausa'); }
  if (d.ingborra !== undefined) { if (!IG._arm) { IG._arm = true; el.textContent = 'Toca otra vez para eliminar'; el.className = 'btn danger block'; return; }
    S.bills = (S.bills || []).filter(b => b.id !== IG.id); S.recurring = (S.recurring || []).filter(r => r.id !== IG.id); save(); return fin('Ingreso fijo eliminado'); }
});
document.addEventListener('submit', e => { if (e.target.id !== 'ingf') return; e.preventDefault(); const m = ingValida(); if (m) { $('#ing-err').textContent = m; return; }
  const nuevo = !IG.id; ingGuarda(); closeSheet(); runRecurring(); render(); toast(nuevo ? 'Ingreso fijo creado' : 'Ingreso fijo guardado', 0, 'entra'); }, true);
document.addEventListener('input', e => { if (e.target.id === 'ing-est' || e.target.id === 'ing-amt') pesosCampo(e.target); else if (e.target.id === 'ing-tasa') ingResumen(); });
document.addEventListener('change', e => { if (IG && /^ing-(fecha|hasta|frec|day2|acc)$/.test(e.target.id)) ingResumen(); });
