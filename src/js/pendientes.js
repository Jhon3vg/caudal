/* Pendientes, en Inicio: todo lo que espera algo de la persona, cada cosa en su carpeta. Es la bandeja Por atender del Caudal original
   (pedido de Yeferson, 30 dic), puesta en su lugar de siempre en Inicio y con las carpetas de esta app.
   Reúne pagos e ingresos fijos, lo que llega del banco, traslados, valores por confirmar, la tarjeta, rubros del plan que se pasan y
   avisos. Deslizar a la izquierda quita (solo de la vista: no paga, registra ni borra nada, y vuelve si pasa algo nuevo); a la derecha, o
   tocarla, entra a donde se resuelve. Con el mouse funciona igual, y cada una tiene su ✕. La notificación de Pendientes sale de aquí (pendAviso, avisos.js). Un aviso nuevo se agrega con mete en
   pendDatos, nunca como tarjeta suelta en Inicio. Lo quitado se comparte con Para hoy y los demás equipos (IAN.hoyOff, asistente.js). */
const PEND_ICO = {
  aviso:SI('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/>'), inbox:SI('<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h4l1.5 3h5L16 13h4"/>'),
  plan:SI('<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>'), card:SI('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h2"/>'),
  moves:SI('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'), pend:SI('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>') };
/* k tipo, t nombre, sub una línea, val cifra, q llaves de lo que quita (cambian con lo que dice), ir a dónde lleva (el mismo atributo que
   usa ese botón en el resto de la app), verbo con qué palabra, alerta si urge. V: los que ya quitó y siguen vigentes */
function pendDatos(){
  const G = [], V = [], limpio = h => h.replace(/<[^>]*>/g, '').trim(), mete = o => { (o.q.every(x => (IAN.hoyOff || {})[x]) ? V : G).push(o); };
  try {
    for (const { b, c } of billList()) if (pagoAvisa(c)) mete({ k:'bill', ico:billEmoji(b), t:esc(b.name), sub:c.label, val:c.amount ? pagoValor(c) : '', alerta:c.state === 'vencida' || (!b.auto && c.dDue === 0), verbo:'Ver pago', ir:'data-bill="' + esc(b.id) + '"', q:['bill:' + b.id + ':' + c.key + (c.state === 'vencida' ? ':vencida' : '')] });
    for (const { g, c } of ingLista()) if (ingAvisa(g, c)) mete({ k:'ing', ico:ingIco(g), t:esc(g.name), sub:c.label, val:c.amount ? ingValor(c) : '', verbo:'Ver ingreso', ir:'data-ing="' + esc(g.id) + '"', q:['ing:' + g.id + ':' + c.key + (c.dFin < 0 ? ':tarde' : '')] });
    for (const { id, item:x } of S.inbox || []) mete({ k:'inbox', t:esc((x && x.note) || 'Movimiento'), sub:'Por revisar, llegó del banco', val:x && x.amount ? money(x.amount) : '', verbo:'Revisar', ir:'data-inbox', q:['in:' + id] });
    for (const t of S.transactions) if (t.pending && t.type !== 'transferencia') mete({ k:'pend', t:esc(t.note || (cat(t.categoryId) || {}).name || 'Movimiento'), sub:'Valor por confirmar', val:'≈\u00a0' + money(t.amount), verbo:'Confirmar', ir:'data-tx="' + esc(t.id) + '"', q:['pe:' + t.id] });
    for (const t of pendingMoves()) mete({ k:'moves', t:'De ' + esc(accShort(t.accountId)) + ' a ' + esc(accShort(t.toAccountId)), sub:'Por mover', val:money(t.amount), verbo:'Mover', ir:'data-pendver="' + esc(t.id) + '"', q:['mv:' + t.id] });
    for (const x of hoyPuntos()) if (x.sub) mete({ k:x.k.split(':')[0], t:esc(x.n), sub:x.sub, val:x.val, alerta:x.t === 'alerta', verbo:x.rub ? 'Ver gastos' : 'Pagar', ir:x.rub ? 'data-pbud="' + esc(x.rub) + '"' : 'data-cardpay="' + esc(x.card) + '"', q:[x.k] });
    for (const b of [iaBanner(), diaPagoBanner(), interesesBanner(), aiNudges()]) { if (!b) continue;
      const [, t, sub] = b.match(/<b>(.*?)<\/b>(.*?)<\/span>/) || [, 'Aviso', ''], ir = b.match(/data-(dpopen|dpsueldo|cierre|foto|go="[^"]*" data-sec="[^"]*")(?=>)/);
      /* los que ofrecen "Aún no" u "Hoy no" vuelven mañana; los demás, si cambia lo que dicen o en otro periodo */
      mete({ k:'aviso', t:t.replace(/[.:]$/, ''), sub:limpio(sub), verbo:'Abrir', ir:ir ? 'data-' + ir[1] : 'data-pendver="intereses"', q:['av:' + avHash(t.replace(/\d/g, '')) + ':' + (/luego|fotoskip/.test(b) ? iso(new Date()) : period(0).s)] }); }
    G.sort((a, b) => !!b.alerta - !!a.alerta); /* lo que urge, arriba */
  } catch (e) { console.warn('pendientes', e); } /* si algo falla aquí, Inicio abre igual con lo que alcanzó a reunir */
  return { G, V };
}
/* lo que va a estar pendiente un día (hoy o de los próximos), para la notificación: lo que espera hoy más los pagos e ingresos que tocan hasta
   ese día. Lo que se registra solo no cuenta, y lo que la persona ya quitó de la vista tampoco */
function pendAviso(dia){
  const off = k => (IAN.hoyOff || {})[k], l = pendDatos().G.filter(g => g.k !== 'aviso' && !(g.k === 'bill' && (pagoFijo(g.q[0].split(':')[1]) || {}).auto)).map(g => [g.q[0].split(':').slice(0, 3).join(':'), g.t]), ya = new Set(l.map(x => x[0]));
  for (const { b, c } of billList()) if (!b.auto && !c.cy.paid && iso(c.pay) <= dia && !ya.has('bill:' + b.id + ':' + c.key) && !(off('bill:' + b.id + ':' + c.key) && iso(c.due) >= dia)) l.push(['', esc(b.name)]);
  for (const { g, c } of ingLista()) if (!g.auto && !ingHecho(c) && iso(c.due) <= dia && !ya.has('ing:' + g.id + ':' + c.key) && !off('ing:' + g.id + ':' + c.key)) l.push(['', esc(g.name)]);
  const x = document.createElement('textarea'); return l.map(([, t]) => { x.innerHTML = t; return x.value; });
}
let PBAN = { G:[], V:[] }, PEND_MAS = false, PEND_TONO = new Map();
/* cada carpeta conserva su gris; al quitar una, solo cambia la que quedaría pegada a otra igual */
const pendTonos = l => l.forEach((g, i) => { const a = l[i - 1] && PEND_TONO.get(l[i - 1].q[0]), t = PEND_TONO.get(g.q[0]); if (t === undefined || t === a) PEND_TONO.set(g.q[0], a === 0 ? 1 : 0); });
/* lo vencido y lo de hoy, la carpeta entera en rojo; lo demás, oscura con el ícono en rojo (blanco si es plata que entra): que se vea que falta algo (pedido de Yeferson, 30 dic) */
const pendCarpeta = (g, visto) => '<div class="folder pfol ' + (g.alerta ? 'c-rojo front urge' : PEND_TONO.get(g.q[0]) ? 'c-gray2' : 'c-gray') + '" data-quita="' + esc(g.q[0]) + '"><button type="button" class="pfol-b" ' + (visto ? 'data-pendrec' : g.ir) + ' aria-keyshortcuts="Delete"><span class="fico' + (g.k === 'ing' ? ' entra' : '') + '" aria-hidden="true">' + (g.ico ? esc(g.ico) : PEND_ICO[g.k]) + '</span>' +
  '<span class="pfol-n"><b>' + g.t + '</b><small>' + g.sub + '</small></span>' + (g.val ? '<b class="num">' + g.val + '</b>' : '') + '</button>' + (visto ? '' : '<button type="button" class="pfol-x" data-pendx aria-label="' + quitarTxt(g.q[0]) + '">✕</button>') + '</div>';
function pendientesCard(){
  const { G, V } = PBAN = pendDatos(), l = PEND_MAS ? G : G.slice(0, 3), mas = G.length - 3, desk = isDesk(); pendTonos(l);
  const vistos = V.length ? '<button type="button" class="lnk2" data-pendvistos>' + plural(V.length, 'ya visto', 'ya vistos') + '</button>' : '', cab = '<div class="card-h"><h2>Pendientes' + (G.length ? '<i class="pcount">' + G.length + '</i>' : '') + '</h2>';
  if (!G.length) return '<section id="pend" class="card pend">' + cab + (desk ? vistos : '<span class="aside">Nada pendiente' + (vistos ? ' · ' + vistos : '') + '</span>') + '</div>' + (desk ? '<div class="empty">Nada pendiente</div>' : '') + '</section>';
  return '<section id="pend" class="pend' + (desk ? ' card' : ' suelta') + '">' + cab + vistos + '</div><div class="pfols">' + l.map(g => pendCarpeta(g)).join('') + '</div>' +
    (mas > 0 ? '<button type="button" class="pill" data-pendmas>' + (PEND_MAS ? 'Ver menos' : 'Ver ' + mas + ' más') + '</button>' : '') + '</section>';
}
/* cambia solo Pendientes: repintar todo Inicio frenaría el gesto */
function pendRepinta(){ const s = $('#pend'); if (!s) return ui.view === 'inicio' && render(); s.outerHTML = pendientesCard(); if (isDesk()) tbAjustar(); }
/* los que ya quitó, para recuperar el que quiera */
function pendVistosSheet(){
  const { V } = PBAN = pendDatos(); if (!V.length) return closeSheet(); pendTonos(V);
  const h = '<div class="sheet-h"><b id="sheet-title">Ya vistos</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form" id="pendvistos"><p class="note" style="padding:0">Toca uno o deslízalo a la derecha para recuperarlo. Aquí salen mientras sigan vigentes.</p><div class="pfols">' + V.map(g => pendCarpeta(g, true)).join('') + '</div></div>';
  if ($('#sheet').hidden) openSheet(h, 'avisos'); else hojaTono('avisos').innerHTML = '<div class="grab"></div>' + h;
}
/* lo que no tiene una ventana propia: un traslado por mover o los intereses del mes */
function pendVer(k){
  const t = S.transactions.find(x => x.id === k), cab = n => '<div class="sheet-h"><b id="sheet-title">' + n + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">';
  if (!t) return openSheet(cab('Intereses del mes') + interesesBanner() + '</div>', 'entra');
  openSheet(cab('Por mover') + '<section class="card glow" style="padding:16px"><span class="label">De ' + esc(accShort(t.accountId)) + ' a ' + esc(accShort(t.toAccountId)) + '</span><div class="tile-v num">' + money(t.amount) + '</div><span class="tile-s">' + esc((t.note || '').replace(/^Para la tarjeta: /, '')) + ' · ' + fmtShort(parseISO(t.date)) + '</span></section>' +
    '<button class="btn block" type="button" data-pendlisto data-movedone="' + esc(k) + '">Ya lo moví</button><button class="btn ghost block" type="button" data-tx="' + esc(k) + '">Editar</button></div>', 'movs');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pendmas],[data-pendvistos],[data-pendver],[data-pendx],[data-pendrec]'); if (!b) return; const d = b.dataset, f = b.closest('[data-quita]'); e.stopPropagation();
  if (d.pendmas !== undefined) { PEND_MAS = !PEND_MAS; return pendRepinta(); }
  if (d.pendvistos !== undefined) return pendVistosSheet();
  if (d.pendver) return pendVer(d.pendver);
  if (f) pendSaca(f, d.pendx !== undefined ? -1 : 1);
});
window.addEventListener('click', e => {
  if (e.target.closest('[data-pendlisto]')) setTimeout(() => { if (!$('#sheet').hidden) closeSheet(); });
  const f = e.target.closest('#pend .pfol-b') && e.target.closest('[data-quita]'); if (f && avisoInforma(f.dataset.quita)) setTimeout(() => quitarAvisos([f.dataset.quita], true)); /* entrar a uno que solo informa ya es haberlo visto */
}, true);

/* ----- deslizar, como en iOS: pasada parte del ancho, o con un gesto rápido, sale; si no, regresa a su sitio. Debajo se ve otra con la
   misma silueta (.hueco): roja al entrar y el puesto vacío al quitar; las de abajo suben y lo cierran. Solo responde a un gesto
   claramente de lado, para no estorbar al bajar por la pantalla ----- */
let pendSaca = () => {};
(() => {
  const trazo = d => '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  let el = null, x0 = 0, y0 = 0, dx = 0, on = false, pista = [], fondo = null, lado = 0, vuelta = null, calla = 0;
  const vistos = f => !!f.closest('#pendvistos'), dato = f => PBAN[vistos(f) ? 'V' : 'G'].find(g => g.q[0] === f.dataset.quita);
  const poner = s => { if (s === lado) return; lado = s; fondo.className = 'hueco folder pfol' + (el.classList.contains('urge') ? ' urge' : '') + (s > 0 ? ' entra' : '');
    fondo.innerHTML = '<b>' + (s > 0 ? esc(vistos(el) ? 'Recuperar' : (dato(el) || {}).verbo || 'Abrir') + trazo('M5 12h14M13 6l6 6-6 6') : trazo('M5 12.5l4.5 4.5L19 7.5') + quitarTxt(el.dataset.quita)) + '</b>'; };
  const quieto = () => { if (vuelta) { vuelta.onfinish = null; vuelta.cancel(); vuelta = null; } if (fondo) fondo.remove(); if (el) { el.classList.remove('mueve'); el.style.transform = el.style.marginTop = ''; } el = fondo = null; on = false; lado = 0; };
  const inicia = (f, x, y, ms) => { quieto(); el = f; x0 = x; y0 = y; dx = 0; pista = [[ms, x]]; };
  /* devuelve true cuando el gesto ya es de la carpeta */
  const sigue = (x, y, ms) => {
    if (!el) return false; dx = x - x0; const dy = y - y0;
    if (!on) {
      if (Math.abs(dy) > 6 && Math.abs(dy) * 1.3 >= Math.abs(dx)) { el = null; return false; }
      if (Math.abs(dx) < 10) return false; if (dx < 0 && vistos(el)) { el = null; return false; }
      const s = Math.sign(dx); on = true; x0 += s * 10; dx -= s * 10; el.style.marginTop = getComputedStyle(el).marginTop; el.classList.add('mueve');
      fondo = document.createElement('span'); fondo.setAttribute('aria-hidden', 'true'); poner(s); fondo.style.cssText = 'position:absolute;left:0;right:0;margin-top:0;top:' + el.offsetTop + 'px;height:' + el.offsetHeight + 'px'; el.before(fondo);
    }
    if (vistos(el)) dx = Math.max(0, dx); el.style.transform = 'translateX(' + dx + 'px)'; if (dx) poner(Math.sign(dx)); fondo.classList.toggle('ya', Math.abs(dx) > el.offsetWidth * .4);
    pista.push([ms, x]); if (pista.length > 5) pista.shift(); return true;
  };
  /* la carpeta sigue de largo con la velocidad del dedo (en una copia fija) mientras lo demás cierra su lugar */
  const quitar = (f, v, s) => {
    const caja = f.closest('.pfols'), hoja = vistos(f), g = dato(f), r = f.getBoundingClientRect(), de = new Map(), alto = n => n.getBoundingClientRect().top, sec = f.closest('#pend');
    const otros = () => sec || $('#pend') ? [...$('#main .view').querySelectorAll(':scope>*,.tb-mes>*')].filter(n => n.id !== 'pend' && !n.contains($('#pend'))) : [];
    const mide = m => { for (const n of (hoja ? $('#pendvistos') : $('#pend') || document.createElement('i')).querySelectorAll('[data-quita]')) if (n !== f) m.set(n.dataset.quita, alto(n)); if (!hoja) for (const n of otros()) m.set(n, alto(n)); return m; };
    const tono = new Map([...caja.querySelectorAll('[data-quita]')].map(n => [n.dataset.quita, n.className])); mide(de);
    const cop = f.cloneNode(true); cop.removeAttribute('data-quita'); cop.inert = true; cop.classList.add('mueve'); cop.classList.toggle('ult', f === caja.lastElementChild);
    cop.style.cssText = 'position:fixed;z-index:' + (hoja ? 22 : 4) + ';margin:0;left:' + (r.left - (on ? dx : 0)) + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;transform:none;pointer-events:none';
    const ini = on ? dx : 0; quieto(); const ks = g ? g.q : [f.dataset.quita]; if (s > 0) recuperarAvisos(ks); else quitarAvisos(ks);
    if (hoja) pendVistosSheet();
    if (!puedeMover(document.body)) return; document.body.append(cop); const a = resorte(cop, ini, s * (r.width + 60), s * Math.max(.6, Math.min(s * v, 3)), { eje:'X', queda:true }); if (a) a.onfinish = () => cop.remove(); else cop.remove();
    const n1 = hoja ? $('#pendvistos') : $('#pend'); if (!n1) return;
    for (const n of n1.querySelectorAll('[data-quita]')) { const t = de.get(n.dataset.quita), z = tono.get(n.dataset.quita); if (t === undefined) { n.animate([{ opacity:0 }, { opacity:1 }], { duration:260 }); continue; }
      if (Math.abs(t - alto(n)) > .5) resorte(n, t - alto(n), 0); if (z && z !== n.className) { const ya = n.className; n.className = z; void n.offsetWidth; n.className = ya + ' tono'; } }
    if (!hoja) for (const n of otros()) { const t = de.get(n); if (t !== undefined && Math.abs(t - alto(n)) > .5) resorte(n, t - alto(n), 0); }
  };
  const fin = (ms, vale) => {
    if (!on) { el = null; return; } const f = el, s = Math.sign(dx), v = velocidad(pista, ms), w = f.offsetWidth, d = Math.abs(dx), sale = vale && s && (d > w * .4 && s * v > -.25 || (d > 36 && s * v > .25));
    calla = Date.now(); if (!f.isConnected) { el = fondo = null; on = false; lado = 0; return; } /* se repintó a mitad del gesto */
    if (sale && (s < 0 || vistos(f))) return quitar(f, v, s);
    on = false; fondo.classList.toggle('ya', !!sale); f.style.transform = ''; vuelta = resorte(f, dx, sale ? w + 40 : 0, sale ? Math.max(.6, Math.min(v, 3)) : v, { eje:'X', queda:sale });
    if (sale) { const entra = () => { calla = 0; const b = f.querySelector('.pfol-b'); if (el === f) quieto(); if (f.isConnected) b.click(); }; return vuelta ? setTimeout(entra, 170) : entra(); }
    if (vuelta) vuelta.onfinish = quieto; else quieto();
  };
  pendSaca = (f, s) => { quieto(); quitar(f, 0, s); };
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
  document.addEventListener('keydown', e => { const f = (e.key === 'Delete' || e.key === 'Backspace') && e.target.closest && e.target.closest('#pend [data-quita]'); if (f) { e.preventDefault(); quitar(f, 0, -1); } });
})();
