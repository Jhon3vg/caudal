/* Eventos generales, navegación, privacidad y arranque de la app. */
let toastT;
/* el aviso lleva el color de lo que pasó, con el mismo código de toda la app: sale (rojo) gastos y lo que quedas debiendo,
   entra (verde) solo lo que entra, movs (azul) plata que cambia de cuenta, personas (rosado) plata de otros, y el de cada sección.
   Sin tono es general (blanco); lo que no se pudo o falta va en naranja */
const TOAST_ALERTA = /^(No |Elige|Escribe|Arma |Cuadra el|Hay cambios|Esa deuda|Esta deuda|Este (navegador|celular|recibo)|Ya (tienes|repartiste))/;
function toast(m, ms, tono){ const t = $('#toast'); t.dataset.tono = TOAST_ALERTA.test(m) ? 'avisos' : tono || 'general'; t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms || 2000); }
function scrollMovs(){ requestAnimationFrame(() => { const m = document.getElementById('movs'); if (m) window.scrollTo({ top:m.getBoundingClientRect().top + window.scrollY - 70, behavior:'smooth' }); }); }
const EYE_ON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 13.5C4.6 9.6 8 7.5 12 7.5s7.4 2.1 9.5 6"/><circle cx="12" cy="14" r="2.6"/></svg>';
const EYE_OFF = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 10.5c2.1 3.4 5.5 5.3 9.5 5.3s7.4-1.9 9.5-5.3"/><path d="M5.6 14l-1.5 2M12 15.9v2.4M18.4 14l1.5 2M8.6 15.4l-.8 2.3M15.4 15.4l.8 2.3"/></svg>';
/* privacidad al estilo Nu: el ojo arriba oculta todos los montos con •••• */
const privOn = () => document.body.classList.contains('priv');
const MASK_RX = [/(−|-)?\$\s?\d[\d.]*(,\d+)?/g, /\b\d{1,3}(\.\d{3})+(,\d+)?\b/g];
function maskNode(root){
  if (!privOn() || !root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode:n => n.parentElement && n.parentElement.closest('#plabel,script,style,textarea') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const list = []; while (w.nextNode()) list.push(w.currentNode);
  for (const n of list) { let v = n.nodeValue, o = v; v = v.replace(MASK_RX[0], '$ ••••').replace(MASK_RX[1], '••••'); if (v !== o) n.nodeValue = v; }
}
function eyeSync(){ const b = document.getElementById('eyebtn'); if (b) { b.innerHTML = privOn() ? EYE_OFF : EYE_ON; b.setAttribute('aria-label', privOn() ? 'Mostrar valores' : 'Ocultar valores'); } }
try { if (localStorage.getItem('caudal.priv') === '1') document.body.classList.add('priv'); } catch (_) {}
new MutationObserver(ms => { if (!privOn()) return; for (const m of ms) { if (m.type === 'characterData') maskNode(m.target.parentNode); else m.addedNodes.forEach(n => maskNode(n.nodeType === 3 ? n.parentNode : n)); } })
  .observe(document.body, { childList:true, subtree:true, characterData:true });
document.addEventListener('click', e => { const b = e.target.closest('#eyebtn'); if (!b) return; e.stopPropagation(); const on = !privOn(); document.body.classList.toggle('priv', on); try { localStorage.setItem('caudal.priv', on ? '1' : '0'); } catch (_) {} eyeSync(); render(); if (on) maskNode(document.body); const sh = document.getElementById('sheet'); if (!on && sh && !sh.hidden) closeSheet(); }, true);
function go(v, sec){
  const from = ui.view; pilaFuera();
  if (v === 'ajustes') { ui.setSec = sec || null; ui.setQ = '';
    if (from !== 'ajustes') { ui.ajFrom = from; navPush('aj'); if (sec) navPush('sec'); } else navTo(Math.min(NAVH.depth, sec ? 2 : 1)); }
  else if (from === 'ajustes') navTo(0);
  if (v === 'cuentas') ui.cta = '';
  ui.view = v; ui.resetArm = false; render(); window.scrollTo({ top:0 });
}
/* ---------- volver con el gesto del celular ----------
   Ajustes y sus secciones se apilan en el historial del navegador: el gesto de volver (o el botón atrás
   de Android) regresa de la sección a la lista y de la lista a la pantalla donde estabas.
   El deslizamiento a mano desde el borde izquierdo es solo para iPhone: Android ya trae su gesto de atrás. */
const NAVH = { depth:0, skip:0, popAt:0, base:false, sheet:false };
function navPush(s){ if (isDesk()) return; try { history.pushState({ cau:s }, ''); NAVH.depth++; } catch (_) {} }
function navTo(n){ if (NAVH.depth > n) { const k = NAVH.depth - n; NAVH.depth = n; NAVH.skip++; try { history.go(-k); } catch (_) { NAVH.skip--; } } }
function navAnim(cls){ const v = document.querySelector('#main .view'); if (v) { v.classList.remove('navfwd', 'navback'); void v.offsetWidth; v.classList.add(cls); } }
window.addEventListener('popstate', () => {
  if (NAVH.skip) { NAVH.skip--; return; }
  NAVH.popAt = Date.now();
  if (NAVH.depth > 0) { NAVH.depth--; if (atrasVentana()) return; } else if (atrasRaiz()) return; /* Android (android.js) */
  const sh = $('#sheet'); if (sh && !sh.hidden) { closeSheet(); navPush('sheet'); return; } /* con una ventana abierta, el gesto solo la cierra */
  if (ui.view !== 'ajustes') return;
  if (ui.setSec && !isDesk()) { ui.setSec = null; ui.setQ = ''; }
  else { ui.view = ui.ajFrom && ui.ajFrom !== 'ajustes' ? ui.ajFrom : 'inicio'; ui.resetArm = false; }
  render(); window.scrollTo({ top:0 }); navAnim('navback');
});
(() => {
  const standalone = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  if (!standalone || ANDROID) return;
  let x0 = null, y0 = 0, dx = 0, on = false, t0 = 0;
  const main = () => $('#main');
  document.addEventListener('touchstart', e => {
    x0 = null; if (isDesk() || NAVH.depth < 1 || ui.view !== 'ajustes' || !$('#sheet').hidden || e.touches.length > 1) return;
    const t = e.touches[0]; if (t.clientX > 30) return;
    x0 = t.clientX; y0 = t.clientY; dx = 0; on = false; t0 = Date.now();
  }, { passive:true });
  document.addEventListener('touchmove', e => {
    if (x0 === null) return; const t = e.touches[0]; dx = t.clientX - x0; const dy = t.clientY - y0;
    if (!on) { if (Math.abs(dy) > 12 && Math.abs(dy) > dx) { x0 = null; return; } if (dx > 10) { on = true; main().style.transition = 'none'; } else return; }
    e.preventDefault(); main().style.transform = 'translateX(' + Math.max(0, dx) + 'px)';
  }, { passive:false });
  const end = () => {
    if (x0 === null) return; x0 = null; if (!on) return; on = false;
    const m = main(), v = dx / Math.max(1, Date.now() - t0);
    if (dx > window.innerWidth * 0.3 || (v > 0.45 && dx > 40)) {
      m.style.transition = 'transform .18s ease-out'; m.style.transform = 'translateX(100%)';
      setTimeout(() => { m.style.transition = 'none'; m.style.transform = ''; if (NAVH.popAt < t0) history.back(); requestAnimationFrame(() => { m.style.transition = ''; }); }, 180);
    } else { m.style.transition = 'transform .2s ease-out'; m.style.transform = ''; setTimeout(() => { m.style.transition = ''; }, 220); }
  };
  document.addEventListener('touchend', end, { passive:true });
  document.addEventListener('touchcancel', end, { passive:true });
})();


document.addEventListener('click', e => {
  const el = e.target.closest('button,[data-close]'); if (!el) return;
  const d = el.dataset;
  if (el.closest('.nav-in') && d.v) return go(d.v);
  if (el.id === 'fab' || d.add !== undefined) return txForm(null, d.add);
  if (el.id === 'prev') { ui.offset--; return render(); }
  if (el.id === 'next') { ui.offset++; return render(); }
  if (d.go) return go(d.go, d.sec);
  if (d.tx) { const t = S.transactions.find(x => x.id === d.tx); if (t) txForm(t); return; }
  if (d.clearf !== undefined) { ui.accFilter = null; return render(); }
  if (d.st) { ui.statsType = d.st; ui.open.clear(); return render(); }
  if (d.open) { ui.open.has(d.open) ? ui.open.delete(d.open) : ui.open.add(d.open); return render(); }
  if (d.acc) { ui.accFilter = d.acc; ui.view = 'inicio'; render(); return scrollMovs(); }
  if (d.newacc !== undefined) return accForm();
  if (d.newcat !== undefined) return catForm(null);
  if (d.close !== undefined) return closeSheet();
  if (el.id === 'copyjson') { const txt = JSON.stringify(S);
    navigator.clipboard.writeText(txt).then(() => toast('Respaldo copiado'), () => { $('#impmsg').textContent = 'Tu navegador no dejó copiar. Intenta de nuevo desde Chrome.'; }); return; }
  if (el.id === 'reset') { if (!ui.resetArm) { ui.resetArm = true; return render(); }
    try { localStorage.removeItem(KEY); } catch(_){} S = makeDemo(); ui = { ...ui, resetArm:false, offset:0, accFilter:null }; go('inicio'); return toast('Datos borrados'); }
  if (d.k && d.k.startsWith('rv') && (d.gp || d.gsel || d.gs || d.gopen) && SM && SM.items) { const it = SM.items[+d.k.slice(2)]; if (!it) return;
    const c = cat(it.categoryId), st = { parent:c ? (c.parentId || c.id) : null, sub:c && c.parentId ? c.id : null, open:!!it._open || !it.categoryId, expand:it._expand };
    gridTap(st, d); it.categoryId = st.sub || st.parent || it.categoryId; it._open = st.open; it._expand = st.expand; if (it.err === 'Elige una categoría.' && it.categoryId) it.err = ''; return drawReview(); }
  if (!F) return;
  if (el.id === 'f-pend') { syncForm(); F.pending = !F.pending; return drawForm(); }
  if (d.ft) return cambiarTipo(d.ft);
  if (d.k === 'f' && (d.gp || d.gsel || d.gs || d.gopen)) { syncForm(); const st = { parent:F.parent, sub:F.sub, open:F.catOpen || !F.parent, expand:F.expand }; gridTap(st, d);
    F.parent = st.parent; F.sub = st.sub; F.catOpen = st.open; F.expand = st.expand; return drawForm(); }

  if (d.fa) { syncForm(); F[d.fa] = d.id; return drawForm(); }
  if (d.xmode !== undefined) { syncForm(); /* dividir: empieza con una segunda parte en partes iguales */
    if (F.splitMode) { F.splitMode = null; F.parts = []; } else { F.splitMode = 'multi'; F.igual = true; F.parts = [{ cat:'', acc:F.accountId, amount:0, _open:true }]; }
    $('#f-err') && ($('#f-err').textContent = ''); return drawForm(); }
  if (d.xadd !== undefined) { syncForm(); F.parts.forEach(p => { p._open = false; p._expand = null; }); F.parts.push({ cat:'', acc:F.accountId, amount:0, _open:true }); return drawForm(); }
  if (d.xpick !== undefined) { syncForm(); const i = +d.xpick, ab = F.parts[i]._open; F.parts.forEach(p => { p._open = false; p._expand = null; }); F.parts[i]._open = !ab; return drawForm(); }
  if (d.xigual) { syncForm(); F.igual = d.xigual === '1'; return drawForm(); }
  if (d.k && d.k[0] === 'x' && (d.gp || d.gsel || d.gs || d.gopen)) { const p = (F.parts || [])[+d.k.slice(1)]; if (!p) return; syncForm();
    const c = cat(p.cat), st = { parent:c ? (c.parentId || c.id) : null, sub:c && c.parentId ? c.id : null, open:!!p._open || !p.cat, expand:p._expand || null };
    gridTap(st, d); p.cat = st.sub || st.parent || ''; p._open = st.open; p._expand = st.expand; $('#f-err').textContent = ''; drawForm();
    if (!st.open) { const i = document.querySelector('[data-xamt="' + d.k.slice(1) + '"]'); if (i && !p.amount) i.focus(); } return; }
  if (d.xdel !== undefined) { syncForm(); F.parts.splice(+d.xdel, 1); if (!F.parts.length) F.splitMode = null; return drawForm(); }
  if (d.sign) { syncForm(); F.amount = Math.abs(F.amount) * Number(d.sign); return drawForm(); }
  if (el.id === 'f-del') { if (!ui.delArm) { ui.delArm = true; el.className = 'btn block danger'; el.textContent = 'Toca otra vez para eliminar'; return; }
    /* una deuda con abonos no se borra sola: los abonos quedarían sin deuda y Personas dejaría de cuadrar */
    { const id = F.id, it = id && deudaItem(id); if (it && it.abonos.length) { ui.delArm = false; closeSheet(); render(); setTimeout(() => deudaVerSheet(id), 300);
      return toast('Esta deuda tiene abonos por ' + money(it.pagado) + '. Elimínalos primero, desde aquí.', 4500); } }
    if (S.transactions.some(t => t.lig === F.id && gastadaPaga(t))) { ui.delArm = false; return toast(GASTADA_PAGA, 5000, 'avisos'); }
    txBorrar([F.id]); save(); const ret = CQ_RET; closeSheet(); render(); if (ret) setTimeout(ret, 300); return toast('Movimiento eliminado'); }
});
$('#scrim').addEventListener('click', closeSheet);
/* el botón de registrar va primero en la barra lateral (computador) y en el centro de la barra de abajo (celular) */
(() => {
  const place = () => { const f = $('#fab'), n = $('.nav-in'); if (!f || !n) return;
    n.insertBefore(f, isDesk() ? n.firstElementChild : n.querySelector('button[data-v="analisis"]')); };
  place(); DESK_MQ.addEventListener ? DESK_MQ.addEventListener('change', place) : DESK_MQ.addListener(place);
})();
/* "Más": lo que no se usa a diario y por eso no está en la barra de abajo. Franjas con forma de carpeta, una por sección */
function menuSheet(){
  const ir = (v, color, icono, nombre, que) => '<button type="button" class="folder franja c-' + color + '" data-menugo="' + v + '"><span class="fico">' + icono + '</span><span class="t"><b>' + nombre + '</b><span>' + que + '</span></span>' + CHEV + '</button>';
  openSheet('<div class="sheet-h"><b id="sheet-title">Más secciones</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="franjas">' +
    ir('plan', 'amarillo', ICO('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>'), 'Plan', 'Ponle límite a tus gastos y mira cuánto te queda') +
    ir('asistente', 'fucsia', ICO('<path d="M5 18.5V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H8.5z"/>'), 'Asistente', 'Pregúntale por tu plata y te responde') +
    ir('ajustes', 'plata', ICO('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'), 'Ajustes', 'Cuentas, categorías, avisos, clave y copias') + '</div>');
}
document.addEventListener('click', e => {
  if (e.target.closest('#menubtn')) return menuSheet();
  const b = e.target.closest('[data-menugo]'); if (b) { closeSheet(); go(b.dataset.menugo); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'f-amt' || t.dataset.bud !== undefined || t.id === 'a-bal') {
    pesosCampo(t);
    if (t.id === 'f-amt') $('#f-err').textContent = '';
  }
  if (F && (t.id === 'f-amt' || t.dataset.xamt !== undefined)) {
    /* escribir el valor de una parte pasa a valores exactos; cambiar el total reparte de nuevo si van iguales */
    if (t.dataset.xamt !== undefined) { F.parts[+t.dataset.xamt].amount = pesosCampo(t); F.igual = false; document.querySelectorAll('[data-xigual]').forEach(b => b.setAttribute('aria-pressed', b.dataset.xigual === '0')); $('#f-err').textContent = ''; }
    if (t.id === 'f-amt') { F.amount = readAmt(); splitIgual(); (F.parts || []).forEach((p, i) => { const el = document.querySelector('[data-xamt="' + i + '"]'); if (el && F.igual) el.value = p.amount ? nf.format(p.amount) : ''; }); }
    const r = $('#f-rest'); if (r) r.innerHTML = splitMainTxt();
    const xr = $('#f-xres'); if (xr) xr.innerHTML = splitCuentas();
    fbudRefrescar();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'mmfile' && t.files[0]) importMM(t.files[0]);
  if (t.id === 'jsonfile' && t.files[0]) importJSON(t.files[0]);
  if (F && t.dataset.xacc === 'main') { syncForm(); F.accountId = t.value; F.fund = null; drawForm(); } /* la cuenta de la parte 1 es la del gasto */
  else if (F && t.dataset.xacc !== undefined) { F.parts[+t.dataset.xacc].acc = t.value; const xr = $('#f-xres'); if (xr) xr.innerHTML = splitCuentas(); }
  if (t.id === 'paylast') { S.settings.payLast = Number(t.value); save(); render(); toast('Periodo actualizado'); }
  if (t.id === 'sday') { S.settings.startDay = Number(t.value); save(); ui.offset = 0; render(); toast('Periodo actualizado'); }
  if (t.dataset.bud !== undefined) { const v = leerPesos(t.value); if (v) S.budgets[t.dataset.bud] = v; else delete S.budgets[t.dataset.bud]; save(); toast('Presupuesto guardado', 0, 'plan'); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'txf') return submitForm();
});

render();
