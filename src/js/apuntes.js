/* Notas rápidas en Pendientes (pedido de Yeferson, 1 ene): un recordatorio momentáneo de algo que toca revisar ("pagué con Nequi, Laura
   me debe una parte"). Mientras es nota no toca saldos, gastos ni deudas. Al revisarla se registra como gasto, ingreso, transferencia
   o algo con una persona, con lo anotado ya puesto, o se descarta. Solo sale de Pendientes cuando el movimiento queda guardado.
   Viaja en la bandeja (S.inbox, src.kind 'nota'), que se sube fila por fila: dos equipos pueden anotar a la vez y la base no cambia.
   Lo del banco se lee siempre con delBanco(), que las deja por fuera. */
const esApunte = x => !!(x && x.src && x.src.kind === 'nota');
const delBanco = () => (S.inbox || []).filter(x => !esApunte(x)), apuntes = () => (S.inbox || []).filter(esApunte);
const apunteFila = (id, src) => ({ id:id + '#0', rowId:id, raw:src.t.slice(0, 160), src, at:src.ts, item:{ type:'gasto', amount:src.monto || 0, date:src.date, note:src.t.slice(0, 60), categoryId:null, accountId:src.cuenta || lastAccount(), src:'nota' } });
const apunteQuita = id => { if (id) S.inbox = (S.inbox || []).filter(x => x.rowId !== id); };
let AP = null;
function apunteSheet(id){
  const x = id && apuntes().find(a => a.rowId === id); if (id && !x) return;
  AP = { id:x ? id : null, src:x ? x.src : null }; const s = AP.src || {};
  openSheet('<div class="sheet-h"><b id="sheet-title">' + (x ? 'Nota por revisar' : 'Nueva nota') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<div class="field"><label class="label" for="ap-t">¿Qué hay que revisar?</label><textarea class="inp fnote" id="ap-t" rows="1" maxlength="300" autocomplete="off" autocapitalize="sentences" placeholder="Ej.: Pagué el almuerzo, falta que me den su parte">' + esc(s.t || '') + '</textarea></div>' +
    '<div class="two"><div class="field"><label class="label" for="ap-v">Valor (opcional)</label><input class="inp num" id="ap-v" inputmode="numeric" autocomplete="off" placeholder="$ 0" value="' + (s.monto ? nf.format(s.monto) : '') + '"></div>' +
    '<div class="field"><label class="label" for="ap-c">Cuenta (opcional)</label><select class="inp" id="ap-c">' + accOptions(accById(s.cuenta) ? s.cuenta : '', 'Ninguna') + '</select></div></div>' +
    (x ? '<div class="field"><span class="label">¿En qué quedó? Regístralo como</span><div class="chips">' + [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['transferencia', 'Transferencia'], ['persona', 'Con una persona']].map(([k, t]) => '<button type="button" class="chip" data-apcomo="' + k + '">' + t + '</button>').join('') + '</div></div>'
      : '<p class="note" style="padding:0">Queda en Pendientes y no cambia tus cuentas hasta que la revises.</p>') +
    '<div class="err" id="ap-err"></div><button class="btn accent block" type="button" data-apguarda>' + (x ? 'Guardar cambios' : 'Guardar nota') + '</button>' +
    (x ? '<button class="btn ghost block" type="button" data-apdescarta>Descartar</button>' : '') + '</div>', 'entra');
  notaAlto($('#ap-t')); if (!x) setTimeout(() => { const i = $('#ap-t'); if (i) i.focus(); }, 280);
}
/* guarda lo escrito y devuelve la nota, o null si está vacía */
function apunteGuarda(){
  const t = $('#ap-t').value.replace(/\s+/g, ' ').trim(); if (!t) { $('#ap-err').textContent = 'Escribe qué hay que revisar.'; $('#ap-t').focus(); return null; }
  const v = AP.src || {}, src = { kind:'nota', t, monto:leerPesos($('#ap-v').value), cuenta:$('#ap-c').value || null, date:v.date || iso(new Date()), ts:v.ts || Date.now() }, id = AP.id || uid(), l = S.inbox || [], i = l.findIndex(x => x.rowId === id);
  if (i >= 0 && src.t === v.t && src.monto === v.monto && src.cuenta === (v.cuenta || null)) return { id, src };
  S.inbox = i >= 0 ? l.map(x => x.rowId === id ? apunteFila(id, src) : x) : l.concat(apunteFila(id, src)); save(); return { id, src };
}
/* abre el registro con lo anotado. La nota se quita al guardar ese movimiento (submitForm y Plata con otra persona); si se cancela, sigue ahí */
function apunteComo(tipo){
  const a = apunteGuarda(); if (!a) return; const { t, monto, cuenta, date } = a.src, acc = accById(cuenta) ? cuenta : null; AP = null; render();
  if (tipo === 'persona') {
    deudaNuevaSheet(/\b(le|les) (debo|quede debiendo|quedo debiendo)\b/.test(norm(t)) ? 'pausa' : 'cobrar');
    const n = ' ' + norm(t) + ' ', p = personasUsadas().find(x => n.includes(' ' + norm(x) + ' '));
    Object.assign(DN, { apunte:a.id, note:t, amt:monto, fecha:date, persona:p || '' }, acc && !isCard(accById(acc)) ? { acc } : {}); return deudaNuevaDraw();
  }
  txForm(null, tipo); Object.assign(F, { apunte:a.id, note:t, amount:monto, date }, acc ? { accountId:acc } : {}); drawForm();
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-apunte],[data-apcomo],[data-apguarda],[data-apdescarta]'); if (!el) return; const d = el.dataset;
  if (d.apunte !== undefined) return apunteSheet(d.apunte);
  if (!AP) return;
  if (d.apcomo) return apunteComo(d.apcomo);
  if (d.apdescarta !== undefined) {
    if (!AP.arm) { AP.arm = true; el.textContent = 'Toca otra vez para descartar'; el.className = 'btn danger block'; return; }
    apunteQuita(AP.id); AP = null; save(); closeSheet(); render(); return toast('Nota descartada. Tus cuentas no cambiaron', 2200);
  }
  const nueva = !AP.id; if (!apunteGuarda()) return;
  AP = null; if (nueva) PEND_MAS = true; /* que se vea recién guardada, aunque haya pagos por delante */
  closeSheet(); render(); toast(nueva ? 'Nota en Pendientes' : 'Cambios guardados');
});
document.addEventListener('input', e => { if (e.target.id === 'ap-v') pesosCampo(e.target); if (e.target.id === 'ap-t') notaAlto(e.target); });
document.addEventListener('keydown', e => { if (e.target.id === 'ap-t' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('[data-apguarda]').click(); } });
