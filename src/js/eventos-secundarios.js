/* Eventos del registro con IA, ingresos programados, bandeja y chat; arranque de pagos y bandeja. */
document.addEventListener('click', e => {
  const el = e.target.closest('button,[data-smart]'); if (!el) return;
  const d = el.dataset;
  if (d.smart) { if (d.smart === 'banco') { SM = { text:EJEMPLO_BANCO, files:[], items:null, origin:'smart' }; closeSheetNow(); drawSmart(); return; } closeSheetNow(); return smartOpen(d.smart); }
  if (d.inbox !== undefined) return openInbox();
  if (d.newrec !== undefined) return recForm(null);
  if (d.rec) return recForm((S.recurring || []).find(r => r.id === d.rec));
  if (el.id === 'r-del' && RF) { S.recurring = (S.recurring || []).filter(r => r.id !== RF.id); save(); closeSheet(); render(); return toast('Ingreso programado eliminado'); }
  if (d.fq && F) { const q = FQ[+d.fq]; if (!q) return; syncForm(); const c = cat(q.categoryId); F.note = q.note; F.accountId = q.accountId; F.parent = c ? (c.parentId || c.id) : null; F.sub = c && c.parentId ? c.id : null; if (F.type === 'transferencia') F.toAccountId = q.toAccountId; drawForm(); setTimeout(() => { const i = $('#f-amt'); if (i) { i.focus(); try { i.select(); } catch (_) {} } }, 60); return; }
  if (el.id === 'go-smart') { closeSheetNow(); return smartOpen('texto'); }
  if (!SM) return;
  if (el.id === 'sm-go') return smartGo();
  if (el.id === 'sm-mic') { const t = $('#sm-text'); if (t) SM.text = t.value; return startVoice(); }
  if (el.id === 'sm-clear') { SM.text = ''; SM.files = []; return drawSmart(); }
  if (d.rmph) { SM.files.splice(+d.rmph, 1); const t = $('#sm-text'); if (t) SM.text = t.value; return drawSmart(); }
  if (d.rvpend) { const it = SM.items[+d.rvpend]; if (it) it.pending = !it.pending; return drawReview(); }
  if (d.rvdel) { const it = SM.items.splice(+d.rvdel, 1)[0]; if (it && it.inboxId) { S.inbox = (S.inbox || []).filter(x => x.id !== it.inboxId); save(); } if (!SM.items.length) { const o = SM.origin; SM = null; closeSheet(); render(); return toast(o === 'inbox' ? 'Bandeja vacía' : 'Descartado'); } return drawReview(); }
  if (el.id === 'rv-save') return reviewSave();
  if (el.id === 'rv-back') { SM.items = null; return drawSmart(); }
  if (el.id === 'rv-ai') return smartGo(true);
});
function closeSheetNow(){ F = null; }
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'sm-photo' && t.files && t.files.length && SM) { const ta = $('#sm-text'); if (ta) SM.text = ta.value; SM.files = SM.files.concat(Array.from(t.files)).slice(0, 4); drawSmart(aiOn() ? '' : 'Leer fotos necesita la IA, que no está disponible en esta vista.'); return; }
  if (t.dataset && t.dataset.rv !== undefined && SM && SM.items) {
    const it = SM.items[+t.dataset.rv], f = t.dataset.f; if (!it) return;
    if (f === 'amount') it.amount = leerPesos(t.value);
    else if (f === 'persona') it.persona = t.value.trim();
    else if (f === 'type') { rvCambiar(it, t.value); drawReview(); }
    else it[f] = t.value || null;
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.rv !== undefined && t.dataset.f === 'amount') { const v = pesosCampo(t); if (SM && SM.items[+t.dataset.rv]) SM.items[+t.dataset.rv].amount = v || 0; }
  if (t.dataset && t.dataset.rv !== undefined && t.dataset.f === 'note' && SM && SM.items[+t.dataset.rv]) SM.items[+t.dataset.rv].note = t.value;
  if (t.id === 'r-amt') { pesosCampo(t); }
  if (t.id === 'sm-text' && SM) SM.text = t.value;
});
document.addEventListener('keydown', e => { if (e.target.id === 'sm-text' && e.key === 'Enter' && !e.shiftKey && (e.metaKey || e.ctrlKey)) { e.preventDefault(); smartGo(); } });
document.addEventListener('submit', e => {
  if (e.target.id === 'recf') { e.preventDefault(); recSave(); }
  if (e.target.id === 'askf') { e.preventDefault(); ask($('#ask-q').value); }
}, true);

completarEstado(S);
/* después de cargar todos los módulos (deudas.js va más abajo); un error aquí nunca debe impedir que abra la app */
setTimeout(() => { try { if (deudaNotasViejas()) { save(); render(); } } catch (_) {} }, 0);
/* lo que se registra solo: también después de cargar todo. Antes corría aquí de una vez y, el día en que un pago programado vencía,
   guardar fallaba y la app no abría (hallado el 29 dic) */
setTimeout(() => { try { runRecurring(); render(); } catch (_) {} }, 0);
setTimeout(intake, 0); /* después de cargar todos los módulos: guardar usa funciones de recibos.js */
