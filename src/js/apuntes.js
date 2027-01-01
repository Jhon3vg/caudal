/* Movimientos temporales en Pendientes (pedido de Yeferson, 1 ene): algo momentáneo que toca definir después ("pagué con Nequi, me deben
   una parte"). Puede ser gasto, ingreso, algo entre cuentas o con una persona. Lleva comentario, valor y lo suyo de cada tipo, y se guarda de una de dos formas:
   - Solo anotado: no toca saldos, gastos ni deudas. Viaja en la bandeja (S.inbox, src.kind 'nota'), que se sube fila por fila: dos equipos
     pueden anotar a la vez y la base no cambia. Lo del banco se lee siempre con delBanco(), que las deja por fuera.
   - Ya contado (solo gasto e ingreso): es un movimiento de verdad con pending (Valor por confirmar, el de siempre), que sigue en Pendientes hasta revisarlo.
   Al revisarlo (temporalSheet) se queda en el registro, se corrige o se descarta. Lo anotado solo sale de Pendientes cuando el movimiento queda guardado. */
const esApunte = x => !!(x && x.src && x.src.kind === 'nota');
const delBanco = () => (S.inbox || []).filter(x => !esApunte(x)), apuntes = () => (S.inbox || []).filter(esApunte);
const apunteFila = (id, src) => ({ id:id + '#0', rowId:id, raw:src.t.slice(0, 160), src, at:src.ts, item:{ type:src.tipo === 'ingreso' ? 'ingreso' : 'gasto', amount:src.monto || 0, date:src.date, note:src.t.slice(0, 60), categoryId:src.cat || null, accountId:src.cuenta || lastAccount(), src:'nota' } });
const apunteQuita = id => { if (id) S.inbox = (S.inbox || []).filter(x => x.rowId !== id); };
let AP = null;
const AP_TIPOS = [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['transferencia', 'Transferencia'], ['persona', 'Persona']];
const AP_EJ = { gasto:'Ej.: Almuerzo, me deben una parte', ingreso:'Ej.: Me consignaron y no sé de qué', transferencia:'Ej.: Pasé plata para el arriendo', persona:'Ej.: Falta cuadrar lo del paseo' };
const AP_QUE = [['preste', 'Me debe o le presté'], ['debo', 'Le debo'], ['guardo', 'Me dejó plata']];
/* entre cuentas y con una persona solo se anotan: no cambian nada hasta aprobarlos (pedido del 1 ene) */
const apunteSuelto = tipo => tipo === 'transferencia' || tipo === 'persona';
const apunteOp = (attr, k, t, q, on) => '<button type="button" class="apop" data-' + attr + '="' + k + '" aria-pressed="' + on + '"><b>' + t + '</b>' + (q ? '<span>' + q + '</span>' : '') + '</button>';
/* crear, o corregir uno que solo está anotado. El ya contado se corrige en su propio formulario */
function apunteSheet(id){
  const x = id && apuntes().find(a => a.rowId === id); if (id && !x) return;
  const s = x ? x.src : {}; AP = { id:x ? id : null, src:s, v:{ ...s }, tipo:s.tipo || 'gasto', ya:false };
  openSheet('<div class="sheet-h"><b id="sheet-title">' + (x ? 'Editar temporal' : 'Movimiento temporal') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<div class="apops">' + AP_TIPOS.map(([k, n]) => apunteOp('aptipo', k, n, '', AP.tipo === k)).join('') + '</div>' +
    '<div class="field"><label class="label" for="ap-t">Comentario</label><textarea class="inp fnote" id="ap-t" rows="1" maxlength="300" autocomplete="off" autocapitalize="sentences" placeholder="' + AP_EJ[AP.tipo] + '">' + esc(s.t || '') + '</textarea></div>' +
    '<div class="form" id="ap-campos" style="padding:0">' + apunteCampos() + '</div>' +
    '<div class="err" id="ap-err"></div><button class="btn accent block" type="button" data-apguarda>Guardar</button></div>', 'entra');
  notaAlto($('#ap-t')); if (!x) setTimeout(() => { const i = $('#ap-t'); if (i) i.focus(); }, 280);
}
/* los campos de cada tipo; lo ya escrito se conserva al cambiar de uno a otro */
function apunteCampos(){
  const v = AP.v, tipo = AP.tipo, campo = (id, n, h) => '<div class="field"><label class="label" for="' + id + '">' + n + '</label>' + h + '</div>', cta = (id, n, c) => campo(id, n, '<select class="inp" id="' + id + '">' + accOptions(accById(c) ? c : '', 'Sin definir') + '</select>');
  const valor = campo('ap-v', 'Valor', '<input class="inp num" id="ap-v" inputmode="numeric" autocomplete="off" placeholder="$ 0" ' + pesosVal(v.monto) + '>'), par = (a, b) => '<div class="two">' + a + b + '</div>', solo = '<p class="note" style="padding:0">Queda en Pendientes y no cambia nada hasta que lo apruebes.</p>';
  if (tipo === 'transferencia') return valor + par(cta('ap-c', 'Desde', v.cuenta), cta('ap-a', 'Hacia', v.a)) + solo;
  if (tipo === 'persona') return campo('ap-q', '¿Qué pasó?', '<select class="inp" id="ap-q">' + opciones(AP_QUE, v.que || 'preste') + '</select>') +
    campo('ap-p', '¿Con quién?', '<input class="inp" id="ap-p" list="ap-gente" value="' + esc(v.quien || '') + '" placeholder="Nombre" maxlength="60" autocomplete="off" autocapitalize="words"><datalist id="ap-gente">' + personasUsadas().map(p => '<option value="' + esc(p) + '">').join('') + '</datalist>') + par(valor, cta('ap-c', 'Cuenta', v.cuenta)) + solo;
  return par(valor, cta('ap-c', 'Cuenta', v.cuenta)) + campo('ap-k', 'Categoría', '<select class="inp" id="ap-k">' + apunteCats(tipo, v.cat) + '</select>') +
    '<div class="field"><span class="label">Mientras lo defines</span><div class="apops">' + apunteOp('apya', '', 'Solo anotarlo', 'No cambia tus saldos', !AP.ya) + apunteOp('apya', '1', 'Contarlo ya', 'Cambia tus saldos', AP.ya) + '</div></div>';
}
function apunteLee(){ const v = AP.v, pon = (id, k, f) => { const e = $('#ap-' + id); if (e) v[k] = f ? f(e) : e.value || null; }; pon('v', 'monto', leerPesos); pon('c', 'cuenta'); pon('a', 'a'); pon('k', 'cat'); pon('q', 'que'); pon('p', 'quien', e => notaCanon(e.value) || null); return v; }
const apunteCats = (tipo, sel) => catOptions(tipo, sel).replace('Elige categoría', 'Sin definir');
function apunteGuarda(){
  const err = (m, f) => { $('#ap-err').textContent = m; if (f) $(f).focus(); }, t = $('#ap-t').value.replace(/\s+/g, ' ').trim(), v = AP.src, nuevo = !AP.id, n = apunteLee(), tipo = AP.tipo;
  if (!t) return err('Escribe el comentario.', '#ap-t');
  if (tipo === 'transferencia' && n.cuenta && n.cuenta === n.a) return err('Elige dos cuentas distintas.', '#ap-a');
  const src = { kind:'nota', t, tipo, monto:n.monto || 0, cuenta:n.cuenta || null, cat:apunteSuelto(tipo) ? null : n.cat || null, ...(tipo === 'transferencia' ? { a:n.a || null } : tipo === 'persona' ? { que:n.que || 'preste', quien:n.quien || null } : {}), date:v.date || iso(new Date()), ts:v.ts || Date.now() }, id = AP.id || uid();
  const fin = m => { AP = null; if (nuevo) PEND_MAS = true; /* que se vea recién guardado, aunque haya pagos por delante */ closeSheet(); render(); toast(m, 2600); };
  if (AP.ya) {
    if (!src.monto) return err('Para contarlo ya, escribe el valor.', '#ap-v'); if (!src.cuenta) return err('Para contarlo ya, elige la cuenta.', '#ap-c'); if (!src.cat) return err('Para contarlo ya, elige la categoría.', '#ap-k');
    const e = apunteRegistra(id, src, true, () => fin('Ya cuenta en tus saldos y queda por definir')); if (e) err(e); return;
  }
  const l = S.inbox || [], f = apunteFila(id, src); S.inbox = nuevo ? l.concat(f) : l.map(x => x.rowId === id ? f : x); save(); fin(nuevo ? 'Anotado en Pendientes, sin cambiar tus saldos' : 'Cambios guardados');
}
/* lo anotado pasa a ser un movimiento. El id sale de la nota: si dos equipos lo registran, es el mismo movimiento */
function apunteRegistra(id, s, pending, listo){
  const t = { id:'nt-' + id, type:s.tipo || 'gasto', amount:s.monto, date:s.date, ts:Date.now(), accountId:s.cuenta, ...(s.tipo === 'transferencia' ? { toAccountId:s.a } : { categoryId:s.cat }), note:s.t, ...(pending ? { pending:true } : {}) };
  return conReglas(() => { const x = { ...t }; S.transactions.push(x); syncFund(x); }, () => { apunteQuita(id); S.lastAccount = s.cuenta; sortTx(S); save(); listo(); });
}
const apunteListo = s => s.tipo === 'persona' ? false : s.tipo === 'transferencia' ? !!(s.monto && accById(s.cuenta) && accById(s.a) && s.a !== s.cuenta) : !!(s.monto && accById(s.cuenta) && cat(s.cat) && cat(s.cat).type === (s.tipo || 'gasto'));
/* abre el registro con lo anotado: la nota se quita al guardar ese movimiento (submitForm y Plata con otra persona); si se cancela, sigue ahí */
function apunteFormulario(id, s, persona){
  const acc = accById(s.cuenta) ? s.cuenta : null;
  if (persona) {
    deudaNuevaSheet(/\b(le|les) (debo|quede debiendo|quedo debiendo)\b/.test(norm(s.t)) ? 'pausa' : 'cobrar'); if (s.que) DN.tipo = s.que;
    const n = ' ' + norm(s.t) + ' ', p = personasUsadas().find(x => n.includes(' ' + norm(x) + ' '));
    Object.assign(DN, { apunte:id, note:s.t, amt:s.monto, fecha:s.date, persona:s.quien || p || '' }, acc && !isCard(accById(acc)) ? { acc } : {}); return deudaNuevaDraw();
  }
  const c = cat(s.cat); txForm(null, s.tipo); Object.assign(F, { apunte:id, note:s.t, amount:s.monto, date:s.date }, acc ? { accountId:acc } : {}, accById(s.a) ? { toAccountId:s.a } : {}, c ? { parent:c.id, catOpen:false } : {}); drawForm();
}

/* ----- revisarlo: qué es y en qué quedó. Sirve para lo anotado y para todo movimiento por confirmar ----- */
const AP_ICO = { queda:SI('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), cuenta:SI('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'), persona:SI('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.6-4 3.4-6 7-6s6.4 2 7 6"/>'), cambia:SI('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'), quita:SI('<path d="M7 7l10 10M17 7L7 17"/>') };
let TP = null;
function temporalSheet(k){
  const tx = k.startsWith('tx:') ? S.transactions.find(t => t.id === k.slice(3) && t.pending) : null, n = tx ? null : apuntes().find(a => a.rowId === k); if (!tx && !n) return;
  const s = tx ? { t:tx.note || (cat(tx.categoryId) || {}).name || 'Movimiento', tipo:tx.type, monto:tx.amount, cuenta:tx.accountId, cat:tx.categoryId, date:tx.date } : n.src, gasto = s.tipo !== 'ingreso', tr = s.tipo === 'transferencia', pe = s.tipo === 'persona', de = id => accById(id) ? accShort(id) : 'Sin definir', c = cat(s.cat); TP = { k, tx:tx && tx.id, s };
  const fila = (a, t, q) => '<button type="button" class="apfila" data-apva="' + a + '"><span class="fico" aria-hidden="true">' + AP_ICO[a] + '</span><span class="t"><b>' + t + '</b><span>' + q + '</span></span>' + CHEV + '</button>', d = (x, v) => '<div class="dato"><span>' + x + '</span><b>' + esc(v) + '</b></div>';
  openSheet('<div class="sheet-h"><b id="sheet-title">Por definir</b><span style="display:flex;gap:8px;align-items:center"><button type="button" class="pill" data-apva="edita">Editar</button><button class="x" data-close aria-label="Cerrar">✕</button></span></div><div class="form">' +
    '<section class="apres"><span class="label">' + (tr ? 'Transferencia' : pe ? 'Con una persona,' : gasto ? 'Gasto' : 'Ingreso') + ' temporal</span><b class="apres-t">' + esc(s.t) + '</b><div class="tile-v num">' + (s.monto ? money(s.monto) : 'Sin valor') + '</div>' +
      (tr ? d('Desde', de(s.cuenta)) + d('Hacia', de(s.a)) : pe ? d('Persona', s.quien || 'Sin definir') + d('Qué pasó', AP_QUE.find(x => x[0] === s.que)[1]) + d('Cuenta', de(s.cuenta)) : d('Cuenta', de(s.cuenta)) + d('Categoría', c ? c.name : 'Sin definir')) + d('Fecha', fmtShort(parseISO(s.date))) + d('Tus saldos', tx ? 'Ya lo cuentan' : 'Aún no lo cuentan') + '</section>' +
    '<div class="field"><span class="label">¿En qué quedó?</span><div class="apfilas">' +
      (tx ? fila('queda', 'Se queda', 'Está bien así, deja de estar pendiente') + fila('cambia', 'Cambió algo', gasto ? 'El valor, o una parte es de otra persona' : 'El valor, la cuenta o la categoría') + fila('quita', 'Se descarta', 'Se borra y tus saldos vuelven a como estaban')
        : tr || pe ? fila('queda', 'Aprobarlo', tr ? 'La plata pasa de una cuenta a la otra' : 'Abre el registro con todo puesto, para guardarlo') + fila('quita', 'Se descarta', 'Se borra, tus saldos no cambian')
        : fila('queda', 'Se queda', 'Entra a tu registro como ' + (gasto ? 'gasto' : 'ingreso')) + fila('cuenta', 'Contarlo y seguir pendiente', 'Cambia tus saldos y lo defines después') + fila('persona', 'Es con otra persona', 'Me debe, le debo o me dejó plata') + fila('quita', 'Se descarta', 'Se borra, tus saldos no cambian')) +
    '</div></div><div class="err" id="ap-err"></div></div>', 'entra');
}
function temporalVa(a, el){
  const { k, tx, s } = TP, t = tx && S.transactions.find(x => x.id === tx), fin = m => { TP = null; closeSheet(); render(); toast(m, 2600); }, err = m => { $('#ap-err').textContent = m; };
  if (tx && !t) return fin('Ese movimiento ya no está');
  if (a === 'quita') {
    if (!TP.arm) { TP.arm = true; el.classList.add('arma'); el.querySelector('.t b').textContent = 'Toca otra vez para descartar'; return; }
    if (!t) { apunteQuita(k); save(); return fin('Descartado. Tus saldos no cambiaron'); }
    const it = deudaItem(t.id); if (it && it.abonos.length) return err('Esta deuda tiene abonos por ' + money(it.pagado) + '. Elimínalos primero, en Personas.');
    if (S.transactions.some(x => x.lig === t.id && gastadaPaga(x))) return err(GASTADA_PAGA);
    txBorrar([t.id]); save(); return fin('Descartado. Tus saldos volvieron a como estaban');
  }
  if (t) {
    if (a === 'queda') { for (const x of S.transactions) if (x === t || (t.grp && x.grp === t.grp && x.type !== 'transferencia')) delete x.pending; save(); return fin('Quedó en tu registro'); }
    TP = null; txForm(t); if (a === 'cambia') { F.pending = false; drawForm(); } return;
  }
  if (a === 'edita') { TP = null; return apunteSheet(k); }
  if (a === 'persona' || !apunteListo(s)) { TP = null; return a === 'cuenta' ? (apunteSheet(k), apunteYa('1'), apunteGuarda()) : apunteFormulario(k, s, a === 'persona' || s.tipo === 'persona'); } /* le falta algo: se completa primero */
  const e = apunteRegistra(k, s, a === 'cuenta', () => fin(a === 'cuenta' ? 'Ya cuenta en tus saldos y queda por definir' : 'Quedó en tu registro')); if (e) err(e);
}
const apunteMarca = (attr, v) => document.querySelectorAll('#sheet [data-' + attr + ']').forEach(b => b.setAttribute('aria-pressed', b.getAttribute('data-' + attr) === v));
function apunteYa(v){ AP.ya = !!v; apunteMarca('apya', v); $('#ap-err').textContent = ''; }
document.addEventListener('click', e => {
  const el = e.target.closest('[data-apunte],[data-apver],[data-apva],[data-aptipo],[data-apya],[data-apguarda]'); if (!el) return; const d = el.dataset;
  if (d.apunte !== undefined) return apunteSheet(d.apunte);
  if (d.apver) return temporalSheet(d.apver);
  if (d.apva) return TP && temporalVa(d.apva, el);
  if (!AP) return;
  if (d.aptipo) { apunteLee(); if (d.aptipo !== AP.tipo) AP.v.cat = null; AP.tipo = d.aptipo; if (apunteSuelto(AP.tipo)) AP.ya = false; apunteMarca('aptipo', d.aptipo); $('#ap-t').placeholder = AP_EJ[AP.tipo]; $('#ap-err').textContent = ''; $('#ap-campos').innerHTML = apunteCampos(); return; }
  if (d.apya !== undefined) return apunteYa(d.apya);
  apunteGuarda();
});
document.addEventListener('input', e => { if (e.target.id === 'ap-v') pesosCampo(e.target); if (e.target.id === 'ap-t') notaAlto(e.target); });
document.addEventListener('keydown', e => { if (e.target.id === 'ap-t' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.target.blur(); } });
