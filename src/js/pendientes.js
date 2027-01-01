/* Pendientes, en Inicio: todo lo que espera algo de la persona, cada cosa en su carpeta y todas dentro de una sola tarjeta con su título.
   Reúne pagos e ingresos fijos, movimientos temporales (apuntes.js), lo que llega del banco, traslados, valores por confirmar, la tarjeta, presupuestos que se pasan y avisos.
   Nada se quita de aquí hasta que se resuelve (pedido de Yeferson, 30 dic): deslizar a la izquierda, o la flecha en el computador, lo manda al
   final de la fila por hoy; a la derecha, o tocarlo, entra a donde se resuelve o se pospone. La notificación Pagos pendientes sale de aquí
   (pendAviso, avisos.js). Un aviso nuevo se agrega con mete en pendDatos, nunca como tarjeta suelta en Inicio. */
const PEND_ICO = {
  aviso:SI('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/>'), inbox:SI('<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h4l1.5 3h5L16 13h4"/>'),
  plan:SI('<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>'), card:SI('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h2"/>'),
  moves:SI('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'), nota:SI('<path d="M5 4h14v10l-6 6H5z"/><path d="M19 14h-6v6M9 9h6"/>'), pend:SI('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>') };
/* k tipo, t nombre, sub una línea, val cifra, q su llave (cambia con lo que dice), ir a dónde lleva (el mismo atributo que
   usa ese botón en el resto de la app), verbo con qué palabra, alerta si urge. listo: solo informa (el cierre del periodo), así que en vez de ir
   al final se termina y sale de aquí. */
function pendDatos(){
  const G = [], limpio = h => h.replace(/<[^>]*>/g, '').trim(), mete = o => G.push(o);
  try {
    for (const { b, c } of billList()) if (pagoAvisa(c)) mete({ k:'bill', ico:billEmoji(b), t:esc(b.name), sub:c.label, val:c.amount ? pagoValor(c) : '', alerta:c.state === 'vencida' || (!b.auto && c.dDue === 0), verbo:'Ver pago', ir:'data-bill="' + esc(b.id) + '"', q:['bill:' + b.id + ':' + c.key + (c.state === 'vencida' ? ':vencida' : '')] });
    for (const { g, c } of ingLista()) if (ingAvisa(g, c)) mete({ k:'ing', ico:ingIco(g), t:esc(g.name), sub:c.label, val:c.amount ? ingValor(c) : '', verbo:'Ver ingreso', ir:'data-ing="' + esc(g.id) + '"', q:['ing:' + g.id + ':' + c.key + (c.dFin < 0 ? ':tarde' : '')] });
    for (const { rowId, src } of apuntes()) mete({ k:'nota', t:esc(src.t), sub:'Temporal' + (src.tipo === 'persona' && src.quien ? ' · ' + esc(src.quien) : src.tipo === 'transferencia' && accById(src.cuenta) && accById(src.a) ? ' · ' + esc(accShort(src.cuenta) + ' a ' + accShort(src.a)) : accById(src.cuenta) ? ' · ' + esc(accShort(src.cuenta)) : ''), val:src.monto ? money(src.monto) : '', verbo:'Definir', ir:'data-apver="' + esc(rowId) + '"', q:['nt:' + rowId] });
    for (const { id, item:x } of delBanco()) mete({ k:'inbox', t:esc((x && x.note) || 'Movimiento'), sub:'Por revisar, llegó del banco', val:x && x.amount ? money(x.amount) : '', verbo:'Revisar', ir:'data-inbox', q:['in:' + id] });
    for (const t of S.transactions) if (t.pending && t.type !== 'transferencia') mete({ k:'pend', t:esc(t.note || (cat(t.categoryId) || {}).name || 'Movimiento'), sub:'Por confirmar, ya cuenta' + (accById(t.accountId) ? ' · ' + esc(accShort(t.accountId)) : ''), val:money(t.amount), verbo:'Definir', ir:'data-apver="tx:' + esc(t.id) + '"', q:['pe:' + t.id] });
    for (const t of pendingMoves()) mete({ k:'moves', t:'De ' + esc(accShort(t.accountId)) + ' a ' + esc(accShort(t.toAccountId)), sub:'Por mover', val:money(t.amount), verbo:'Mover', ir:'data-pendver="' + esc(t.id) + '"', q:['mv:' + t.id] });
    for (const x of hoyPuntos()) if (x.sub) mete({ k:x.k.split(':')[0], t:esc(x.n), sub:x.sub, val:x.val, alerta:x.t === 'alerta', verbo:x.rub ? 'Ver gastos' : 'Pagar', ir:x.rub ? 'data-pbud="' + esc(x.rub) + '"' : 'data-cardpay="' + esc(x.card) + '"', q:[x.k] });
    for (const b of [iaBanner(), interesesBanner(), aiNudges()]) { if (!b) continue;
      const [, t, sub] = b.match(/<b>(.*?)<\/b>(.*?)<\/span>/) || [, 'Aviso', ''], ir = b.match(/data-(cierre|foto|go="[^"]*" data-sec="[^"]*")(?=>)/);
      /* los que ofrecen "Aún no" u "Hoy no" vuelven mañana; los demás, si cambia lo que dicen o en otro periodo */
      mete({ k:'aviso', t:t.replace(/[.:]$/, ''), sub:limpio(sub), verbo:ir && ir[1] === 'cierre' ? 'Ver cierre' : 'Abrir', listo:ir && ir[1] === 'cierre' ? period(-1).s : '', ir:ir ? 'data-' + ir[1] : 'data-pendver="intereses"', q:['av:' + avHash(t.replace(/\d/g, '')) + ':' + (/luego|fotoskip/.test(b) ? iso(new Date()) : period(0).s)] }); }
    const turno = g => (g.k === 'bill' || g.k === 'card' ? 0 : g.k === 'ing' ? 2 : g.k === 'nota' || g.k === 'pend' ? 4 : 6) + (g.alerta ? 0 : 1);
    G.sort((a, b) => alFinal(a.q[0]).localeCompare(alFinal(b.q[0])) || turno(a) - turno(b)); /* primero los pagos, luego los ingresos fijos y después lo demás; en cada grupo, lo que urge arriba. Lo que mandó al final, de último */
  } catch (e) { console.warn('pendientes', e); } /* si algo falla aquí, Inicio abre igual con lo que alcanzó a reunir */
  return G;
}
/* los pagos que van a estar pendientes un día (hoy o de los próximos), para la notificación: desde el día de "Avisarme" hasta que se paguen.
   Lo que se registra solo no cuenta */
const pendAviso = dia => billList().filter(({ b, c }) => !b.auto && !c.cy.paid && iso(c.pay) <= dia)
  .map(({ b, c }) => ({ n:b.name, v:c.amount ? (c.real ? money(c.amount) : '≈ ' + aprox(c.amount)) : '', d:Math.round((parseISO(iso(c.due)) - parseISO(dia)) / 864e5) }));
let PBAN = [], PEND_MAS = false, PEND_TONO = new Map();
/* cada carpeta conserva su gris; al mover una, solo cambia la que quedaría pegada a otra igual */
const pendTonos = l => l.forEach((g, i) => { const a = l[i - 1] && PEND_TONO.get(l[i - 1].q[0]), t = PEND_TONO.get(g.q[0]); if (t === undefined || t === a) PEND_TONO.set(g.q[0], a === 0 ? 1 : 0); });
/* lo vencido y lo de hoy, la carpeta entera en rojo; lo demás, oscura. El círculo del ícono siempre en negro, como en las demás carpetas (pedido de Yeferson, 30 dic) */
const PEND_LISTO = SI('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), PEND_FIN = SI('<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>');
const pendCarpeta = (g, sola) => '<div class="folder pfol ' + (g.alerta ? 'c-rojo front urge' : PEND_TONO.get(g.q[0]) ? 'c-gray2' : 'c-gray') + '" data-quita="' + esc(g.q[0]) + '"><button type="button" class="pfol-b" ' + g.ir + '><span class="fico" aria-hidden="true">' + (g.ico ? esc(g.ico) : PEND_ICO[g.k]) + '</span>' +
  '<span class="pfol-n"><b>' + g.t + '</b><small>' + g.sub + '</small></span>' + (g.val ? '<b class="num">' + g.val + '</b>' : '') + '</button>' + (g.listo ? '<button type="button" class="pfol-x listo" data-pendx aria-label="Listo, quitar de Pendientes" title="Listo, quitar de Pendientes">' + PEND_LISTO + '</button>' : sola ? '' : '<button type="button" class="pfol-x" data-pendx aria-label="Mandar al final" title="Mandar al final">' + PEND_FIN + '</button>') + '</div>';
function pendientesCard(){
  const G = PBAN = pendDatos(), l = PEND_MAS || isDesk() ? G : G.slice(0, 3), mas = isDesk() ? 0 : G.length - 3; /* en computador la tarjeta mide siempre lo mismo y lo demás se baja por dentro */ pendTonos(l);
  const cab = '<div class="card-h"><h2>' + (G.length || isDesk() ? 'Pendientes' : 'Nada pendiente') + (G.length ? '<i class="pcount">' + G.length + '</i>' : '') + '</h2><button type="button" class="pill" data-apunte="" aria-label="Agregar un movimiento temporal">+ Temporal</button></div>';
  if (!G.length) return '<section id="pend" class="card pend">' + cab + (isDesk() ? '<div class="empty">Nada pendiente</div>' : '') + '</section>';
  return '<section id="pend" class="card pend">' + cab + '<div class="pfols">' + l.map(g => pendCarpeta(g, G.length < 2)).join('') + '</div>' +
    (mas > 0 ? '<button type="button" class="pill" data-pendmas>' + (PEND_MAS ? 'Ver menos' : 'Ver ' + mas + ' más') + '</button>' : '') + '</section>';
}
/* cambia solo Pendientes: repintar todo Inicio frenaría el gesto */
function pendRepinta(){ const s = $('#pend'); if (!s) return ui.view === 'inicio' && render(); const y = ($('#pend .pfols') || {}).scrollTop || 0; s.outerHTML = pendientesCard(); if (y && $('#pend .pfols')) $('#pend .pfols').scrollTop = y; if (isDesk()) tbAjustar(); }
/* lo que no tiene una ventana propia: un traslado por mover o los intereses del mes */
function pendVer(k){
  const t = S.transactions.find(x => x.id === k), cab = n => '<div class="sheet-h"><b id="sheet-title">' + n + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">';
  if (!t) return openSheet(cab('Intereses del mes') + interesesBanner() + '</div>', 'entra');
  openSheet(cab('Por mover') + '<section class="card glow" style="padding:16px"><span class="label">De ' + esc(accShort(t.accountId)) + ' a ' + esc(accShort(t.toAccountId)) + '</span><div class="tile-v num">' + money(t.amount) + '</div><span class="tile-s">' + esc((t.note || '').replace(/^Para la tarjeta: /, '')) + ' · ' + fmtShort(parseISO(t.date)) + '</span></section>' +
    '<button class="btn block" type="button" data-pendlisto data-movedone="' + esc(k) + '">Ya lo moví</button><button class="btn ghost block" type="button" data-tx="' + esc(k) + '">Editar</button></div>', 'movs');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pendmas],[data-pendver],[data-pendx]'); if (!b) return; const d = b.dataset, f = b.closest('[data-quita]'); e.stopPropagation();
  if (d.pendmas !== undefined) { PEND_MAS = !PEND_MAS; return pendRepinta(); }
  if (d.pendver) return pendVer(d.pendver);
  if (f) pendSaca(f);
});
window.addEventListener('click', e => {
  if (e.target.closest('[data-pendlisto]')) setTimeout(() => { if (!$('#sheet').hidden) closeSheet(); });
}, true);

/* ----- deslizar, como en iOS: pasada parte del ancho, o con un gesto rápido, sale; si no, regresa a su sitio. Debajo se ve otra con la
   misma silueta (.hueco): roja al entrar y el puesto vacío al mandarla al final; las de abajo suben y ella aparece de última. Solo responde a
   un gesto claramente de lado, para no estorbar al bajar por la pantalla ----- */
let pendSaca = () => {};
(() => {
  const trazo = d => '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  let el = null, x0 = 0, y0 = 0, dx = 0, on = false, pista = [], fondo = null, lado = 0, vuelta = null, calla = 0;
  const dato = f => PBAN.find(g => g.q[0] === f.dataset.quita);
  const queda = () => PBAN.length < 2 && !(dato(el) || {}).listo;
  const poner = s => { if (s === lado) return; lado = s; fondo.className = 'hueco folder pfol' + (el.classList.contains('urge') ? ' urge' : '') + (s > 0 ? ' entra' : '');
    fondo.innerHTML = '<b>' + (s > 0 ? esc((dato(el) || {}).verbo || 'Abrir') + trazo('M5 12h14M13 6l6 6-6 6') : (dato(el) || {}).listo ? trazo('M5 12.5l4.5 4.5L19 7.5') + 'Listo' : trazo('M12 4v11M7 10.5l5 5 5-5M5 20h14') + 'Al final') + '</b>'; };
  const quieto = () => { if (vuelta) { vuelta.onfinish = null; vuelta.cancel(); vuelta = null; } if (fondo) fondo.remove(); if (el) { el.classList.remove('mueve'); el.style.transform = el.style.marginTop = ''; } el = fondo = null; on = false; lado = 0; };
  const inicia = (f, x, y, ms) => { quieto(); el = f; x0 = x; y0 = y; dx = 0; pista = [[ms, x]]; };
  /* devuelve true cuando el gesto ya es de la carpeta */
  const sigue = (x, y, ms) => {
    if (!el) return false; dx = x - x0; const dy = y - y0;
    if (!on) {
      if (Math.abs(dy) > 6 && Math.abs(dy) * 1.3 >= Math.abs(dx)) { el = null; return false; }
      if (Math.abs(dx) < 10) return false; if (dx < 0 && queda()) { el = null; return false; } /* sola, no hay a dónde mandarla */
      const s = Math.sign(dx); on = true; x0 += s * 10; dx -= s * 10; el.style.marginTop = getComputedStyle(el).marginTop; el.classList.add('mueve');
      fondo = document.createElement('span'); fondo.setAttribute('aria-hidden', 'true'); poner(s); fondo.style.cssText = 'position:absolute;left:0;right:0;margin-top:0;top:' + el.offsetTop + 'px;height:' + el.offsetHeight + 'px'; el.before(fondo);
    }
    if (queda()) dx = Math.max(0, dx); el.style.transform = 'translateX(' + dx + 'px)'; if (dx) poner(Math.sign(dx)); fondo.classList.toggle('ya', Math.abs(dx) > el.offsetWidth * .4);
    pista.push([ms, x]); if (pista.length > 5) pista.shift(); return true;
  };
  /* la carpeta sigue de largo con la velocidad del dedo (en una copia fija) mientras lo demás cierra su lugar */
  const alFondo = (f, v) => {
    const caja = f.closest('.pfols'), r = f.getBoundingClientRect(), de = new Map(), alto = n => n.getBoundingClientRect().top, sec = f.closest('#pend');
    const otros = () => $('#pend') ? [...$('#main .view').querySelectorAll(':scope>*,.tb-mes>*')].filter(n => n.id !== 'pend' && !n.contains($('#pend'))) : [];
    const mide = m => { for (const n of ($('#pend') || document.createElement('i')).querySelectorAll('[data-quita]')) if (n !== f) m.set(n.dataset.quita, alto(n)); for (const n of otros()) m.set(n, alto(n)); return m; };
    const tono = new Map([...caja.querySelectorAll('[data-quita]')].map(n => [n.dataset.quita, n.className])); mide(de);
    const cop = f.cloneNode(true); cop.removeAttribute('data-quita'); cop.inert = true; cop.classList.add('mueve'); cop.classList.toggle('ult', f === caja.lastElementChild);
    cop.style.cssText = 'position:absolute;margin:0;left:' + (r.left - (on ? dx : 0) - sec.getBoundingClientRect().left) + 'px;top:' + (r.top - sec.getBoundingClientRect().top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;transform:none;pointer-events:none';
    const cr = sec.getBoundingClientRect(), marco = document.createElement('div'); marco.setAttribute('aria-hidden', 'true'); /* no se sale de la tarjeta, igual que al arrastrarla */
    marco.style.cssText = 'position:fixed;z-index:4;overflow:hidden;pointer-events:none;border-radius:26px;left:' + cr.left + 'px;top:' + cr.top + 'px;width:' + cr.width + 'px;height:' + cr.height + 'px';
    const ini = on ? dx : 0, g = dato(f) || {}; quieto(); if (g.listo) cierreTermina(g.listo); else mandarAlFinal(f.dataset.quita); pendRepinta(); toast(g.listo ? 'Listo. Ya no está en Pendientes' : 'Al final por hoy. Sigue pendiente', 2200);
    if (!puedeMover(document.body)) return; marco.append(cop); document.body.append(marco); const a = resorte(cop, ini, -(r.width + 60), -Math.max(.6, Math.min(-v, 3)), { eje:'X', queda:true }); if (a) a.onfinish = () => marco.remove(); else marco.remove();
    const n1 = $('#pend'); if (!n1) return;
    for (const n of n1.querySelectorAll('[data-quita]')) { const t = de.get(n.dataset.quita), z = tono.get(n.dataset.quita); if (t === undefined) { n.animate([{ opacity:0 }, { opacity:1 }], { duration:260 }); continue; }
      if (Math.abs(t - alto(n)) > .5) resorte(n, t - alto(n), 0); if (z && z !== n.className) { const ya = n.className; n.className = z; void n.offsetWidth; n.className = ya + ' tono'; } }
    for (const n of otros()) { const t = de.get(n); if (t !== undefined && Math.abs(t - alto(n)) > .5) resorte(n, t - alto(n), 0); }
  };
  const fin = (ms, vale) => {
    if (!on) { el = null; return; } const f = el, s = Math.sign(dx), v = velocidad(pista, ms), w = f.offsetWidth, d = Math.abs(dx), sale = vale && s && (d > w * .4 && s * v > -.25 || (d > 36 && s * v > .25));
    calla = Date.now(); if (!f.isConnected) { el = fondo = null; on = false; lado = 0; return; } /* se repintó a mitad del gesto */
    if (sale && s < 0) return alFondo(f, v);
    on = false; fondo.classList.toggle('ya', !!sale); f.style.transform = ''; vuelta = resorte(f, dx, sale ? w + 40 : 0, sale ? Math.max(.6, Math.min(v, 3)) : v, { eje:'X', queda:sale });
    if (sale) { const entra = () => { calla = 0; const b = f.querySelector('.pfol-b'); if (el === f) quieto(); if (f.isConnected) b.click(); }; return vuelta ? setTimeout(entra, 170) : entra(); }
    if (vuelta) vuelta.onfinish = quieto; else quieto();
  };
  pendSaca = f => { quieto(); alFondo(f, 0); };
  document.addEventListener('touchstart', e => { const f = e.touches.length === 1 && e.target.closest && e.target.closest('[data-quita]'); if (!f) { if (el) quieto(); return; }
    inicia(f, e.touches[0].clientX, e.touches[0].clientY, e.timeStamp);
    const mv = m => { if (m.touches.length === 1 && el === f && sigue(m.touches[0].clientX, m.touches[0].clientY, m.timeStamp) && m.cancelable) m.preventDefault(); }, ya = m => { f.removeEventListener('touchmove', mv); f.removeEventListener('touchend', ya); f.removeEventListener('touchcancel', ya); if (el === f) fin(m.timeStamp, m.type === 'touchend'); };
    f.addEventListener('touchmove', mv, { passive:false }); f.addEventListener('touchend', ya); f.addEventListener('touchcancel', ya); }, { passive:true });
  document.addEventListener('pointerdown', e => { const f = e.pointerType === 'mouse' && !e.button && !e.target.closest('.pfol-x') && e.target.closest('[data-quita]'); if (!f) return; inicia(f, e.clientX, e.clientY, e.timeStamp);
    const mv = m => { if (el === f) sigue(m.clientX, m.clientY, m.timeStamp); }, ya = m => { removeEventListener('pointermove', mv); removeEventListener('pointerup', ya); removeEventListener('pointercancel', ya); if (el === f) fin(m.timeStamp, m.type === 'pointerup'); };
    addEventListener('pointermove', mv); addEventListener('pointerup', ya); addEventListener('pointercancel', ya); });
  document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('[data-quita]')) e.preventDefault(); });
  /* el clic que llega justo después de deslizar no abre nada */
  window.addEventListener('click', e => { if (Date.now() - calla < 120 && e.target.closest('[data-quita]')) { e.stopPropagation(); e.preventDefault(); } }, true);
})();
