/* Vistas: render general, filas de movimientos e Inicio (celular y tablero de computador). */
function render(){
  if (billsAutoMatch()) setTimeout(save, 0);
  eyeSync();
  const p = period(ui.offset);
  $('#plabel').textContent = pLabel(p);
  { const mb = document.getElementById('menubtn'); if (mb) mb.toggleAttribute('data-on', ['plan', 'asistente', 'ajustes'].includes(ui.view)); }
  document.querySelectorAll('button[data-v]').forEach(b => b.dataset.v === ui.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#pnav').style.visibility = (ui.view === 'cuentas' || ui.view === 'personas' || ui.view === 'ajustes' || ui.view === 'asistente' || (isDesk() && ui.view === 'analisis' && tbVista() === 'movs')) ? 'hidden' : 'visible';
  if (ui.view === 'explorar') ui.view = 'analisis'; /* se unió a Análisis (28 dic) */
  const desk = isDesk() && TABLERO[ui.view], v = desk || { inicio:vInicio, analisis:vAnalisis, plan:vPlan, asistente:vAsistente, cuentas:vCuentas, personas:vPersonas, ajustes:vAjustes }[ui.view];
  tipHide();
  document.body.dataset.tono = TONO_VISTA[ui.view] || ui.view;
  $('#main').innerHTML = '<div class="view v-' + ui.view + (desk ? ' tb' : '') + ((ui.view === 'inicio' || ui.view === 'plan') && isDesk() ? ' dashv' : '') + '"' + (ui.view === 'ajustes' && ui.setSec && !isDesk() ? ' data-tono="' + setTono(ui.setSec) + '"' : '') + '>' + v(p) + '</div>';
  cloudIcon();
  { const ss = document.getElementById('sidesync'); if (ss) { ss.textContent = ss.title = syncText(); ss.dataset.st = syncState; } }
  if (ui.view === 'ajustes' && ui.setFocus) { const i = document.getElementById('setq'); if (i) { i.focus(); const n = i.value.length; try { i.setSelectionRange(n, n); } catch (_) {} } }
  const pt = document.getElementById('ptitle'); if (pt) pt.textContent = { inicio:'Inicio', analisis:'Análisis', plan:'Plan', personas:'Personas', asistente:'Asistente', cuentas:'Cuentas', ajustes:'Ajustes' }[ui.view] || '';
  if (desk) grAjustar();
}

function txRow(t){
  let icon, title, sub, amt, cls = '';
  const a = accById(t.accountId);
  if (t.type === 'transferencia') {
    const b = accById(t.toAccountId);
    icon = '<div class="ico mov"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h12l-3-3M17 17H5l3 3"/></svg></div>';
    const pr = a && a.debt === 'pausa' && t.src !== 'deuda'; /* te prestaron: entró a tu cuenta y la debes */
    title = t.lig ? 'Plata apartada' : pr ? 'Te prestaron' : 'Transferencia'; sub = t.lig ? 'Se queda en ' + (b ? accShort(b.id) : '?') + ' · ya es suya' : pr ? (t.persona ? t.persona + ' → ' : 'Entró a ') + (b ? accShort(b.id) : '?') : (a ? a.name : '?') + ' → ' + (b ? b.name : '?'); amt = money(t.amount); cls = 'mov';
  } else if (t.type === 'ajuste') {
    icon = '<div class="ico">±</div>'; title = t.src === 'cuadre' ? 'Cuadre de cuenta' : 'Ajuste de saldo'; sub = a ? a.name : ''; amt = money(t.amount, true); cls = 'muted';
  } else {
    const c = cat(t.categoryId), pc = parentOf(c);
    icon = '<div class="ico">' + esc((c && c.emoji) || (pc && pc.emoji) || '•') + '</div>';
    title = c ? (c.parentId && pc ? pc.name + ' · ' + c.name : c.name) : 'Sin categoría';
    sub = (a ? a.name : '') + (t.fund ? ' · se paga con ' + accShort(t.fund) : '');
    amt = t.type === 'ingreso' ? money(t.amount, true) : money(-t.amount); cls = t.type === 'ingreso' ? 'pos' : 'gas';
  }
  const note = t.note || '';
  return '<button class="row" data-tx="' + esc(t.id) + '">' + icon + '<div class="rmain"><b>' + esc(note || title) + (t.pending ? '<em class="tagp">' + (t.type === 'transferencia' ? 'por mover' : 'por confirmar') + '</em>' : '') + (t.grp ? '<em class="tagd">÷ dividido</em>' : '') + '</b><span>' + esc(note ? title : sub) + '</span></div><div class="ramt num"><span class="' + cls + '">' + amt + '</span>' + (note && sub ? '<small>' + esc(sub) + '</small>' : '') + '</div></button>';
}

/* Inicio: registrar, el mes en tres carpetas, los avisos, los pagos que vienen y los movimientos. */
function vInicio(p){
  const today = iso(new Date());
  const head = '<div class="hello"><h1>Hola' + (userName() ? ', ' + esc(userName()) : '') + '</h1><p>Del ' + fmtShort(p.start) + ' al ' + fmtShort(p.end) + ' · <span style="white-space:nowrap">solo tu plata</span></p></div>';
  const pasos = pasosCard();
  const demo = offlineBanner() + installBanner() + (!S.demo ? '' : '<div class="banner"><span><b>Estos son datos de ejemplo</b> para que veas cómo funciona. Cuando quieras, arma tu Caudal con tus cuentas reales.</span><span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" id="bienvenida">Configurar mi Caudal</button><button class="btn sm ghost" data-go="ajustes" data-sec="datos">Importar respaldo</button></span></div>');
  const notices = semanalCard() + inboxCard() + pendingCard() + movesCard() + (iaBanner() || diaPagoBanner() || interesesBanner() || cuadreReminder() || aiNudges());
  const bills = billsCard() + upcomingCard();
  let txs = S.transactions.filter(t => inP(t, p) && !hiddenTx(t));
  if (isDesk()) return vInicioDesk(p, { head, demo:pasos + demo, notices, bills, txs });
  const f = ui.txf || 'todos';
  let out = '<section data-tono="movs" class="card" id="movs"><div class="card-h"><h2>Movimientos</h2><span class="aside">' + txs.length + ' en el periodo</span></div>' +
    buscarBarra() + '<div class="pills tipos">' + [['todos','Todos'],['ingreso','Ingresos'],['gasto','Gastos'],['transferencia','Transferencias']].map(([k, l]) => '<button class="pill" data-txf="' + k + '" aria-pressed="' + (f === k) + '">' + l + '</button>').join('') + '</div>';
  if (f !== 'todos') txs = txs.filter(t => t.type === f);
  if (ui.accFilter) { const a = accById(ui.accFilter); txs = txs.filter(t => t.accountId === ui.accFilter || t.toAccountId === ui.accFilter);
    out += '<div class="filter">Solo ' + esc(a ? a.name : 'cuenta') + '<button data-clearf aria-label="Quitar filtro">✕</button></div>'; }
  const totalTx = txs.length, cut = !ui.allTx && totalTx > 10;
  if (cut) txs = txs.slice(0, 10);
  if (!txs.length) out += '<div class="empty"><span>No hay movimientos aquí.</span><button class="btn sm ghost" data-add>Registrar uno</button></div>';
  const days = {};
  for (const t of txs) (days[t.date] = days[t.date] || []).push(t);
  out += '<div>';
  for (const d of Object.keys(days).sort().reverse()) {
    const list = days[d]; const dt = parseISO(d);
    const net = list.reduce((a, t) => a + (t.type === 'gasto' ? -t.amount : t.type === 'ingreso' ? t.amount : 0), 0);
    const lbl = (d === today ? 'Hoy, ' : DIAL[dt.getDay()] + ' ') + dt.getDate() + ' de ' + MESL[dt.getMonth()];
    out += '<section class="day"><div class="dayh"><span class="d">' + lbl + '</span><span class="n num">' + (net ? money(net, true) : '') + '</span></div>' + list.map(txRow).join('') + '</section>';
  }
  out += '</div>';
  if (cut) out += '<button class="btn ghost block" data-alltx>Ver los ' + totalTx + ' movimientos</button>';
  else if (ui.allTx && totalTx > 10) out += '<button class="btn ghost block" data-alltx>Mostrar menos</button>';
  return head.replace('<div class="hello">', '<div class="hello con"><div>').replace(/<\/div>$/, '</div><button type="button" class="btn sm" data-tono="asistente" data-smart="voz" aria-label="Registrar por voz">' + MIC + 'Por voz</button></div>') + demo + mesTiles(p) + pasos + notices + bills + out + '</section>';
}

/* ---------- computador: Inicio como tablero ----------
   Mismas piezas que el celular, organizadas para pantalla ancha: indicadores arriba,
   movimientos en tabla a la izquierda y el resumen del mes a la derecha. */
function vInicioDesk(p, x){
  return '<div class="dash">' +
    '<div class="dhead">' + x.head + '</div>' +
    '<div class="kpis">' + mesTiles(p) + '</div>' +
    (x.demo || x.notices ? '<div class="dnotes">' + x.demo + x.notices + '</div>' : '') +
    (x.bills ? '<div class="dside">' + x.bills + '</div>' : '') +
    '<div class="dmain">' + movsDesk(p, x.txs) + '</div></div>';
}
function txCells(t){
  const a = accById(t.accountId), nm = id => { const z = accById(id); return z ? accShort(z.id) : '?'; };
  if (t.type === 'transferencia') return { ico:'⇄', desc:t.note || 'Transferencia', cat:t.lig ? 'Plata apartada' : 'Transferencia', acc:t.lig ? 'Se queda en ' + nm(t.toAccountId) : nm(t.accountId) + ' → ' + nm(t.toAccountId), amt:money(t.amount), cls:'mov' };
  if (t.type === 'ajuste') return { ico:'±', desc:t.note || 'Ajuste de saldo', cat:'Ajuste', acc:a ? accShort(a.id) : '', amt:money(t.amount, true), cls:'muted' };
  const c = cat(t.categoryId), pc = parentOf(c);
  return { ico:(c && c.emoji) || (pc && pc.emoji) || '•', desc:t.note || (c ? c.name : 'Sin categoría'), cat:c ? (c.parentId && pc ? pc.name + ' › ' + c.name : c.name) : 'Sin categoría',
    acc:(a ? accShort(a.id) : '') + (t.fund ? ' · con ' + accShort(t.fund) : ''), amt:t.type === 'ingreso' ? money(t.amount, true) : money(-t.amount), cls:t.type === 'ingreso' ? 'pos' : 'gas' };
}
function txTRow(t, day){
  const x = txCells(t);
  return '<button class="trow' + (day ? ' newday' : '') + '" data-tx="' + esc(t.id) + '"><span class="tday">' + esc(day || '') + '</span><span class="td1"><span class="ico sm">' + esc(x.ico) + '</span><span class="tdesc">' + esc(x.desc) +
    (t.pending ? '<em class="tagp">' + (t.type === 'transferencia' ? 'por mover' : 'por confirmar') + '</em>' : '') + (t.grp ? '<em class="tagd">÷ dividido</em>' : '') + '</span></span>' +
    '<span class="tc">' + esc(x.cat) + '</span><span class="tc">' + esc(x.acc) + '</span><span class="tv num ' + x.cls + '">' + x.amt + '</span></button>';
}
function txMatch(t, q){
  if (!q) return true; const x = txCells(t), d = q.replace(/[.$\s]/g, '');
  return (x.desc + ' ' + x.cat + ' ' + x.acc).toLowerCase().includes(q) || (/^\d+$/.test(d) && String(t.amount).includes(d));
}
function movsBody(p, txs){
  const q = (ui.txq || '').trim().toLowerCase(), today = iso(new Date());
  let list = txs.filter(t => txMatch(t, q));
  const total = list.length, lim = ui.allTx ? 1e9 : 25; list = list.slice(0, lim);
  if (!list.length) return '<div class="empty"><span>' + (q ? 'Nada coincide con "' + esc(q) + '".' : 'No hay movimientos aquí.') + '</span>' + (q ? '' : '<button class="btn sm ghost" data-add>Registrar uno</button>') + '</div>';
  let h = '', last = '';
  for (const t of list) { const dt = parseISO(t.date), lbl = t.date === today ? 'Hoy' : DIAL[dt.getDay()].slice(0, 3) + ' ' + dt.getDate() + ' ' + MES[dt.getMonth()];
    h += txTRow(t, t.date === last ? '' : lbl); last = t.date; }
  if (total > lim) h += '<button class="btn ghost block" data-alltx style="margin-top:12px">Ver los ' + total + ' movimientos</button>';
  return h;
}
function movsDesk(p, txs){
  const f = ui.txf || 'todos';
  if (f !== 'todos') txs = txs.filter(t => t.type === f);
  let filt = '';
  if (ui.accFilter) { const a = accById(ui.accFilter); txs = txs.filter(t => t.accountId === ui.accFilter || t.toAccountId === ui.accFilter);
    filt = '<div class="filter">Solo ' + esc(a ? a.name : 'cuenta') + '<button data-clearf aria-label="Quitar filtro">✕</button></div>'; }
  MV = { p, txs };
  return '<section data-tono="movs" class="card mcard" id="movs"><div class="card-h"><h2>Movimientos</h2><span class="aside">' + txs.length + ' en el periodo</span></div>' +
    '<div class="mtools"><div class="pills">' + [['todos','Todos'],['ingreso','Ingresos'],['gasto','Gastos'],['transferencia','Transferencias']].map(([k, l]) => '<button class="pill" data-txf="' + k + '" aria-pressed="' + (f === k) + '">' + l + '</button>').join('') + '</div>' +
    '<label class="msearch"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="txq" placeholder="Buscar nota, categoría, cuenta o valor" autocomplete="off" value="' + esc(ui.txq || '') + '"></label></div>' + filt +
    '<div class="mt-h"><span>Fecha</span><span>Descripción</span><span>Categoría</span><span>Cuenta</span><span style="text-align:right">Valor</span></div><div id="mtbody">' + movsBody(p, txs) + '</div></section>';
}
let MV = null;
document.addEventListener('input', e => { if (e.target.id !== 'txq' || !MV) return; ui.txq = e.target.value; const b = document.getElementById('mtbody'); if (b) b.innerHTML = movsBody(MV.p, MV.txs); });
DESK_MQ.addEventListener ? DESK_MQ.addEventListener('change', () => render()) : DESK_MQ.addListener(() => render());
window.addEventListener('scroll', () => document.body.classList.toggle('scrolled', window.scrollY > 40), { passive:true });
