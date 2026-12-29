/* Personas: con quién tienes plata pendiente, en un apartado propio (fuera de Cuentas).
   Una sola fila por persona con su total: todo lo que le debes, la plata suya que tienes y lo que te debe se suma,
   sin importar cuántas veces lo registraste. Se reconoce a la persona por el nombre, sin mayúsculas ni tildes.
   Por dentro cada deuda sigue siendo un movimiento (deudas.js); los pagos por persona se reparten entre sus
   deudas abiertas, de la más vieja a la más nueva. */
const normP = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
/* el nombre como ya se escribió antes, para que "laura" y "Laura" queden juntos */
function personaCanon(n){
  const k = normP(n); if (!k) return '';
  const t = S.transactions.slice().sort((a, b) => (a.ts || 0) - (b.ts || 0)).find(x => x.persona && normP(x.persona) === k);
  return t ? t.persona.trim() : String(n).trim().replace(/\s+/g, ' ');
}
/* cada persona con sus totales abiertos: debes (le debes, incluidas las en pausa y su plata que gastaste), suya (su plata en tus cuentas), teDebe */
function personasLista(){
  const m = new Map();
  for (const it of deudasTodas()) {
    const nom = it.t.persona ? it.t.persona.trim() : '', key = nom ? normP(nom) : '_';
    const x = m.get(key) || { key, nombre:nom || 'Sin nombre', debes:0, suya:0, teDebe:0, items:[], ult:'' };
    if (it.falta) { if (it.k === 'cobrar') x.teDebe += it.falta; else if (it.guardo) x.suya += it.falta; else x.debes += it.falta; }
    x.items.push(it); const d = [it.t.date].concat(it.abonos.map(a => a.date)).sort().pop(); if (d > x.ult) x.ult = d;
    m.set(key, x);
  }
  /* su plata que gastaste ya no la tienes: es algo que le debes, y se paga como cualquier otra deuda */
  for (const [key, a] of ajenaPersonas()) { const x = m.get(key); if (!x) continue; x.suya -= a.usado; x.debes += a.usado;
    for (const u of a.deuda) { x.items.push({ t:{ id:u.id, date:u.d, ts:u.ts, persona:x.nombre, note:u.nota }, k:'usado', usada:true, monto:u.v, falta:u.falta, pagado:u.v - u.falta, abonos:[] }); if (u.d > x.ult) x.ult = u.d; } }
  return [...m.values()].sort((a, b) => (personaAbierta(b) ? 1 : 0) - (personaAbierta(a) ? 1 : 0) || b.ult.localeCompare(a.ult));
}
const personaAbierta = p => p.debes + p.suya + p.teDebe > 0;
function personaResumen(p){
  const l = [p.debes ? 'le debes ' + money(p.debes) : '', p.suya ? 'tienes ' + money(p.suya) + ' suyos' : '', p.teDebe ? 'te debe ' + money(p.teDebe) : ''].filter(Boolean);
  return l.length ? l.join(' · ') : 'sin pendientes';
}
const iniciales = n => (String(n).trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('') || '?').toUpperCase();
const DEU_KIND = { debes:x => !x.guardo && x.k !== 'cobrar', suya:x => x.guardo, teDebe:x => x.k === 'cobrar' };

/* ----- vista Personas ----- */
/* pagos que no caen en ninguna deuda: nunca se esconden */
function personasSobrantes(){
  const sob = deudaSobrantes();
  return !sob.length ? '' : '<section class="card"><div class="card-h"><h2>Revisa estos pagos</h2><span class="aside warn">' + money(sob.reduce((s, x) => s + x.v, 0)) + '</span></div>' +
    '<p class="insight">No corresponden a ninguna deuda abierta (la deuda se borró o el pago fue mayor). Ábrelos y corrige el valor o la persona.</p><div>' +
    sob.map(({ x, v }) => '<button class="set deuda" type="button" data-tx="' + esc(x.id) + '"><span class="t"><b>' + esc(x.note || 'Pago') + '</b><span>' + fmtShort(parseISO(x.date)) + ' · sobran ' + money(v) + '</span></span><span class="num">' + money(x.amount) + '</span></button>').join('') + '</div></section>';
}
/* ----- las tres carpetas montadas, en celular y computador: tocar una la abre ahí mismo con un resumen de cada persona (persResumen) ----- */
/* carpetas de color siempre en el orden rojo, gris, blanco, en toda la app (pedido de Yeferson, 29 dic) */
const PERS_PILA = [['debes', 'rojo', 'No le debes a nadie', 'a '], ['suya', 'gris', 'No guardas plata de nadie', 'de '], ['teDebe', 'blanco', 'Nadie te debe', '']];
/* resumen de cada persona dentro de su carpeta (pedido de Yeferson, 29 dic): un dato que sirva, no lo que ya se hace al entrar a la persona.
   Le debes: desde cuándo y cuánto te queda si le pagas. De otras personas: en qué cuentas está lo de cada una, y Devolver.
   Te deben: desde cuándo, cuánto te ha pagado y de quién es la plata si no era tuya. Pagar y cobrar se hacen entrando a la persona */
function desdeTxt(d, corta){ const n = daysAgo(d), m = Math.floor(n / 30); return n === 0 ? 'Desde hoy' : n === 1 ? 'Desde ayer' : 'Desde el ' + fmtShort(parseISO(d)) + (n < 0 || corta ? '' : ', hace ' + (n < 60 ? n + ' días' : m + ' meses')); }
function persResumen(k, l){
  const disp = dispTotal(balances()), aj = ajenaPersonas(), suma = (its, f) => its.reduce((s, it) => s + (f(it) ? it.falta : 0), 0);
  const queda = v => v < 0 ? ['te faltan', money(-v)] : ['te quedan', money(v)], ren = (n, v) => '<span class="pren"><span>' + n + '</span>' + (v ? '<b class="num">' + v + '</b>' : '') + '</span>';
  /* lo que está en Por pagar ya se descontó del disponible; lo que te deben de plata de otros no vuelve a ser tuyo */
  const cambia = its => k === 'debes' ? suma(its, it => it.k !== 'pagar') : suma(its, it => !it.t.de); let todo = 0;
  const h = l.map(p => { const its = p.items.filter(it => it.falta && DEU_KIND[k](it)), pagado = its.reduce((s, it) => s + it.pagado, 0), monto = its.reduce((s, it) => s + it.monto, 0), mio = cambia(its), r = []; todo += mio;
    const cab = '<span class="pav" aria-hidden="true">' + esc(iniciales(p.nombre)) + '</span><span class="t"><b>' + esc(p.nombre) + '</b><span>' + desdeTxt(its.map(it => it.t.date).sort()[0], k === 'suya') + '</span></span><b class="num">' + money(p[k]) + '</b>';
    if (k === 'debes') { const [t, v] = queda(disp - mio); if (pagado) r.push(ren('Ya le pagaste', money(pagado) + ' de ' + money(monto))); r.push(ren('Si le pagas, ' + t, v)); }
    if (k === 'teDebe') { r.push(ren('Te ha pagado', pagado ? money(pagado) + ' de ' + money(monto) : 'Nada aún')); const de = [...new Set(its.filter(it => it.t.de).map(it => personaCanon(it.t.de)))]; if (de.length) r.push(ren('Le prestaste plata de ' + esc(de.join(' y ')))); }
    if (k === 'suya') { const a = aj.get(p.key) || { acc:{}, fuera:0 }, don = Object.keys(a.acc).filter(id => a.acc[id]).sort((x, y) => a.acc[y] - a.acc[x]).map(id => { const c = accById(id); return [c ? esc(accShort(id)) + (c.hidden ? ' (oculta)' : '') : 'Otra cuenta', a.acc[id]]; });
      if (a.fuera) don.push(['Prestada a otra persona', a.fuera]);
      don.forEach(([n, v]) => r.push(ren(n, money(v)))); }
    return '<div class="pres"><div class="pver"><button type="button" class="pver-t" data-persona="' + esc(p.key) + '">' + cab + '</button>' + (k === 'suya' ? '<button type="button" class="pill solid" data-perspagar="suya|' + esc(p.key) + '">Devolver</button>' : '') + '</div>' + r.join('') + '</div>'; }).join('');
  const [t, v] = queda(disp - todo), fin = k === 'debes' && l.length > 1 ? dato('Si pagas todo, ' + t, v) : k === 'teDebe' && todo ? dato(l.length > 1 ? 'Si te pagan todo, tendrás' : 'Si te paga, tendrás', signo(disp + todo)) : '';
  return '<div>' + h + '</div>' + (fin ? '<div class="pfin">' + fin + '</div>' : '') + (k === 'suya' && !isDesk() ? '<button type="button" class="btn ghost block" data-acomodar="">' + tipoIcono('transferencia') + 'Acomodar la plata</button>' : '');
}
function persPila(){
  const l = personasLista();
  return PERS_PILA.map(([k, color, nada, de]) => { const ps = l.filter(p => p[k] > 0).sort((a, b) => b[k] - a[k]), tot = ps.reduce((s, p) => s + p[k], 0), on = ui.pvt === k && ps.length;
    const cab = '<span class="ctan">' + PERS_VER[k].t + '</span><b class="num">' + money(tot) + '</b><small>' + (ps.length ? de + plural(ps.length, 'persona', 'personas') : nada) + '</small>' + (ps.length ? CHEV : ''), cls = 'folder tb-pc c-' + color;
    if (!ps.length) return '<div class="' + cls + '">' + cab + '</div>';
    return on ? '<section class="' + cls + ' front on"><button type="button" class="tb-pc-h" data-pvt="' + k + '" aria-expanded="true">' + cab + '</button><div class="tb-pc-c">' + persResumen(k, ps) + '</div></section>'
      : '<button type="button" class="' + cls + '" data-pvt="' + k + '" aria-expanded="false">' + cab + '</button>'; }).join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-pvt]'), el = b && $('#perspila'); if (!el) return;
  const k = b.dataset.pvt; ui.pvt = ui.pvt === k ? '' : k; el.innerHTML = persPila(); nombresCaben(); const f = el.querySelector('[data-pvt="' + k + '"]'); if (f) f.focus({ preventScroll:true }); });
function vPersonas(){
  const l = personasLista(), ab = l.filter(personaAbierta), paz = l.filter(p => !personaAbierta(p) && p.key !== '_');
  const AT = ajenaTotales(), enCuentas = cuentasOrden().reduce((a, c) => a + ((ajenaPorCuenta(balances())[c.id] || {}).v || 0), 0);
  let h = '<div class="hello con"><div><h1>Personas</h1><p>Con quién tienes plata pendiente</p></div><button type="button" class="btn sm" data-dnueva>+ Nuevo</button></div>' + deudasCierre() +
    '<div id="perspila">' + persPila() + '</div>' +
    ajenaDesglose(AT, enCuentas) + personasSobrantes();
  h += '<section class="card"><div class="card-h"><h2>Con pendientes</h2>' + (ab.length ? '<span class="aside">' + plural(ab.length, 'persona', 'personas') + '</span>' : '') + '</div>';
  if (ab.length) h += '<div class="prows">' + ab.map(personaFila).join('') + '</div>';
  else h += '<p class="insight">No tienes nada pendiente con nadie. Con <b>Nuevo</b> registras lo que le debes a alguien, la plata de otra persona que tienes en tu cuenta o lo que prestaste. Si vuelves a usar el mismo nombre, se suma a su total.</p>';
  h += '</section>';
  if (paz.length) h += '<section class="card"><div class="card-h"><h2>Sin pendientes</h2><span class="aside">' + plural(paz.length, 'persona', 'personas') + '</span></div><div class="prows">' + paz.map(personaFila).join('') + '</div></section>';
  return h + '<p class="note">La plata de otros está en tus cuentas, pero no es tuya. Lo que te deben no suma hasta que te paguen. Cada persona aparece una sola vez: si le prestas o le debes otra vez, se suma a su total. Toca una persona para ver su historial, abonar o agregar algo nuevo.</p>';
}
/* detalle de Le debes, Tienes de otras personas o Te deben: quiénes son, desde cuándo y el botón para pagar, devolver o cobrar ahí mismo */
const PERS_VER = {
  debes:{ t:'Le debes', cls:'gas', btn:'Pagar', nada:'No le debes a nadie.', nuevo:'pausa', nt:'Registrar algo que debes' },
  suya:{ t:'De otras personas', cls:'per', btn:'Devolver', nada:'No tienes plata de otras personas.', nuevo:'pagar', nt:'Registrar plata que te dejaron' },
  teDebe:{ t:'Te deben', cls:'pos', btn:'Cobrar', nada:'Nadie te debe plata.', nuevo:'cobrar', nt:'Registrar un préstamo' }
};
/* 'cuentas' es la misma hoja abierta desde Cuentas: la cifra es la de esa carpeta (lo que está en tus cuentas) y lo demás va aparte */
function personasVerSheet(k0){
  const k = k0 === 'cuentas' ? 'suya' : k0, V = PERS_VER[k], l = personasLista().filter(p => p[k] > 0).sort((a, b) => b[k] - a[k]), total = l.reduce((s, p) => s + p[k], 0), enVis = cuentasReparto().otros, solo = k0 === 'cuentas' && enVis !== total;
  let h = '<div class="sheet-h"><b id="sheet-title">' + V.t + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow"><span class="label">' + (l.length ? (solo ? 'En tus cuentas' : plural(l.length, 'persona', 'personas')) : 'Nada pendiente') + '</span><div class="tile-v num ' + V.cls + '">' + money(solo ? enVis : total) + '</div></section>';
  openSheet(h + persVerCuerpo(k, l, solo, total) + '<button type="button" class="btn ' + (l.length ? 'ghost ' : '') + 'block" data-dnueva="' + V.nuevo + '">' + V.nt + '</button></div>', 'personas');
}
/* quiénes son y, si es plata de otros, dónde está; es la hoja que se abre desde Cuentas */
function persVerCuerpo(k, l, solo, total){
  const V = PERS_VER[k]; let h = '';
  if (!l.length) h += '<div class="empty">' + V.nada + '</div>';
  /* la plata de otros: primero dónde está (igual que Disponible tuyo) y luego de quién es */
  const suyas = k === 'suya' && l.length;
  if (suyas) { const m = {}, AT = ajenaTotales(); for (const x of ajenaPersonas().values()) for (const id in x.acc) if (x.acc[id]) m[id] = (m[id] || 0) + x.acc[id];
    const vis = new Set(cuentasOrden().map(a => a.id)), ids = Object.keys(m), ocultas = ids.filter(id => !vis.has(id)).reduce((s, id) => s + m[id], 0);
    h += cuentasDonde(ids.filter(id => vis.has(id)).map(id => [accById(id), m[id]]), PAL.gris) + (AT.fuera || ocultas ? '<div>' + (AT.fuera ? dato('Prestada a otra persona', money(AT.fuera)) : '') + (ocultas ? dato('En cuentas ocultas', money(ocultas)) : '') +
      (solo ? dato('Es de ellos en total', money(total)) : '') + '</div>' : ''); }
  if (l.length) h += (suyas ? '<div class="field"><span class="label">De quién es</span>' : '') + '<div>' + l.map(p => { const its = p.items.filter(it => it.falta && DEU_KIND[k](it)), desde = its.map(it => it.t.date).sort()[0];
    return '<div class="pver"><button type="button" class="pver-t" data-persona="' + esc(p.key) + '"><span class="pav" aria-hidden="true">' + esc(iniciales(p.nombre)) + '</span><span class="t"><b>' + esc(p.nombre) + '</b><span>' + (its.length > 1 ? its.length + ' desde el ' : 'Desde el ') + (desde ? fmtShort(parseISO(desde)) : '') + '</span></span><b class="num">' + money(p[k]) + '</b></button>' +
      '<button type="button" class="pill solid" data-perspagar="' + k + '|' + esc(p.key) + '">' + V.btn + '</button></div>'; }).join('') + '</div>' + (suyas ? '</div>' : '');
  if (suyas) h += '<button type="button" class="btn ghost block" data-acomodar="">' + tipoIcono('transferencia') + 'Acomodar la plata</button>';
  return h;
}
/* un solo valor: todo lo que tienes pendiente con la persona (lo que le debes más lo suyo que tienes); cuánto es de cada cosa se ve al
   abrirla. Lo que te debe es otra cosa y va aparte (pedido de Yeferson, 28 dic). Rojo si le debes algo, gris si solo tienes plata suya */
function personaFila(p){
  const abierta = personaAbierta(p), v = [['Pendiente', p.debes + p.suya, p.debes ? 'gas' : 'per'], ['Te debe', p.teDebe, 'pos']].filter(x => x[1]);
  const val = ([n, x, c]) => '<span class="pv2"><span>' + n + '</span><em class="num ' + c + '">' + money(x) + '</em></span>', nom = '<b>' + esc(p.nombre) + '</b>', dos = v.length > 1, fila = ([n, x, c]) => '<span class="pval"><span>' + n + '</span><em class="num ' + c + '">' + money(x) + '</em></span>';
  /* siempre dos renglones, para que todos los recuadros midan igual (pedido de Yeferson, 29 dic): si además te debe, ese valor va al lado del nombre */
  return '<button class="prow" data-persona="' + esc(p.key) + '"><span class="pav" aria-hidden="true">' + esc(iniciales(p.nombre)) + '</span><span class="t">' +
    (!abierta ? nom + '<span>Última vez, ' + fmtShort(parseISO(p.ult)) + '</span>' : (dos ? '<span class="pval uno">' + nom + val(v[1]) + '</span>' : nom) + fila(v[0])) + '</span>' +
    (abierta ? '' : '<span class="pos">✓</span>') + CHEV + '</button>';
}

/* agregar algo con esta persona: tres botones en un renglón, en el mismo orden y color de los totales que tienen encima */
function personaAgregar(p){
  return '<div><span class="label">Agregar con ' + esc(p.nombre) + '</span><div class="pagrega">' +
    [['debo', 'gas', 'gasto', 'Le debo'], ['guardo', 'per', '', 'Me dejó plata'], ['preste', 'pos', 'ingreso', 'Le presté']].map(([id, c, ic, t]) =>
      '<button type="button" data-pnueva="' + id + '"><i class="' + c + '" aria-hidden="true">' + (ic ? tipoIcono(ic, 18) : ICO_BILLETERA) + '</i>' + t + '</button>').join('') + '</div></div>';
}

/* detalle corto de un renglón del historial, al tocarlo */
const detFecha = (d, ts) => { const x = ts && new Date(ts); return fmtShort(parseISO(d)) + (x && iso(x) === d ? ', ' + x.toLocaleTimeString('es-CO', { hour:'numeric', minute:'2-digit' }) : ''); };
const detDatos = l => l.filter(x => x && x[1]).map(([n, v]) => dato(n, esc(v))).join('');
/* su plata cambió de cuenta: qué pasó, sin nombrar el gasto (ese es tuyo y va en tu historial) */
const detMovio = x => detDatos([['Fecha', detFecha(x.d, x.ts)], ['Estaba en', x.de && accById(x.de) ? accShort(x.de) : ''], ['Quedó en', x.a.map(id => accShort(id)).join(' y ')],
  ['Por qué', { pago:'Pagaste algo con tu plata', acomodo:'La acomodaste', transf:'Pasaste plata entre cuentas' }[x.por]], ['Lo que tienes suyo', 'No cambió']]);
/* la gastaste: en qué, de dónde salió y cuánto falta */
function detUsada(it){
  const id = it.t.lig || it.t.id, t = id && S.transactions.find(x => x.id === id);
  return detDatos([['Fecha', detFecha(it.t.date, t ? t.ts : it.t.ts)], ['Categoría', t && t.type === 'gasto' ? catPath(t.categoryId) : ''], ['Salió de', t && accById(t.accountId) ? accShort(t.accountId) : ''], t && t.amount !== it.monto && ['Pago completo', money(t.amount)],
    it.pagado && ['Ya le pagaste', money(it.pagado)], ['Te falta pagarle', it.falta ? money(it.falta) : 'Nada']]) + (t ? detBtn(t.id, 'Ver el gasto') : '');
}
const detBtn = (id, t, k) => '<button type="button" class="pill" data-' + (k || 'tx') + '="' + esc(id) + '">' + t + '</button> ';
/* lo que dejó, lo que le debes o lo que le prestaste: cuánto se ha pagado y cuánto falta */
function detItem(it){
  const t = it.t, uso = it.abonos.filter(esGastada).reduce((s, a) => s + a.amount, 0), pago = it.pagado - uso;
  return detDatos([['Fecha', detFecha(t.date, t.ts)], [it.guardo || it.entro ? 'Llegó a' : 'Salió de', it.guardo || it.entro ? accShort(t.toAccountId) : it.k === 'cobrar' ? accShort(t.accountId) : ''], ['Categoría', t.type === 'gasto' ? catPath(t.categoryId) : ''],
    pago > 0 && [it.k === 'cobrar' ? 'Ya te pagó' : it.guardo ? 'Ya le devolviste' : 'Ya le pagaste', money(pago)], uso > 0 && ['Usaste', money(uso)], [it.k === 'cobrar' ? 'Te falta recibir' : it.guardo ? 'Todavía tienes' : 'Te falta pagarle', it.falta ? money(it.falta) : 'Nada']]) +
    detBtn(t.id, 'Editar') + (it.abonos.length ? detBtn(t.id, 'Ver abonos', 'dver') : '');
}
/* ----- hoja de una persona: totales, acciones e historial ----- */
let PS = null;
function personaSheet(key){
  const p = personasLista().find(x => x.key === key); if (!p) { closeSheet(); return render(); }
  PS = { key };
  const accion = (k, txt) => p[k] ? '<button class="btn accent block" type="button" data-ppagar="' + k + '">' + txt + ' · ' + money(p[k]) + '</button>' : '';
  const ev = [];
  for (const it of p.items) {
    const causa = it.usada && S.transactions.find(x => x.id === (it.t.lig || it.t.id));
    if (it.usada) { const n = (causa && causa.note) || it.t.note; ev.push({ d:it.t.date, ts:it.t.ts || 0, v:it.monto, sube:true, txt:n || 'Usaste su plata', nota:'Le quedaste debiendo' + (n ? ' · usaste su plata' : ''), c:'gas', det:detUsada(it) }); }
    else ev.push({ d:it.t.date, ts:it.t.ts || 0, v:it.monto, sube:true, kind:1, det:detItem(it), c:{ teDebe:'pos', suya:'per', debes:'gas' }[deudaClase(it)], txt:it.k === 'cobrar' ? 'Le prestaste' + (it.t.de ? ' plata de ' + it.t.de : '') : it.guardo && it.t.lig ? 'Apartaste para pagarle' + (it.t.toAccountId ? ' en ' + accShort(it.t.toAccountId) : '') : it.guardo ? 'Te dejó su plata' + (it.t.toAccountId ? ' en ' + accShort(it.t.toAccountId) : '') : it.entro ? 'Te prestó en ' + accShort(it.t.toAccountId) : it.k === 'pausa' ? 'Le quedaste debiendo' : 'Pagó por ti', nota:it.t.note || '' });
    for (const a of it.abonos) { if (a.lig) continue; /* lo apartado y lo usado ya salen como una sola línea */ const ya = ev.find(e => e.pago === a.id); if (ya) { ya.v += a.amount; continue; }
      const que = it.k === 'cobrar' ? 'Te pagó' : it.guardo && a.auto !== '*usado' ? 'Le devolviste' : 'Le pagaste', cta = accShort(it.k === 'cobrar' ? a.toAccountId : a.accountId);
      ev.push({ d:a.date, ts:a.ts || 0, pago:a.id, v:a.amount, sube:false, c:'', txt:a.note || que, nota:que + ' · ' + cta, det:detDatos([['Fecha', detFecha(a.date, a.ts)], [it.k === 'cobrar' ? 'Llegó a' : 'Salió de', cta]]) + detBtn(a.id, 'Editar') }); }
  }
  /* préstamos hechos con su plata: siguen siendo suyos, pero los tiene otra persona */
  for (const it of deudasTodas()) if (it.k === 'cobrar' && it.t.de && normP(it.t.de) === p.key)
    ev.push({ d:it.t.date, ts:it.t.ts || 0, v:it.monto, sube:true, c:'', det:detItem(it), txt:'Prestaste de su plata' + (it.t.persona ? ' a ' + it.t.persona : ''), nota:it.falta ? 'faltan ' + money(it.falta) : 'ya te pagaron' });
  const AP = ajenaPersonas().get(p.key);
  /* cuando su plata cambió de cuenta: una sola línea, sin el gasto que lo causó (ese fue con tu plata y va en tu historial) */
  if (AP) { const l = AP.movs.filter(x => !x.ap).sort((x, y) => x.ts - y.ts), g = [];
    for (const x of l) { const u = g[g.length - 1]; if (u && u.de === x.de && u.d === x.d && x.ts - u.ts <= 5) { u.v += x.v; u.ts = x.ts; if (!u.a.includes(x.a)) u.a.push(x.a); } else g.push({ ...x, a:[x.a], ts0:x.ts }); }
    for (const x of g) ev.push({ d:x.d, ts:x.ts, v:x.v, c:'mov', det:detMovio(x), txt:'Su plata pasó ' + (x.de && accById(x.de) ? 'de ' + accShort(x.de) + ' ' : '') + 'a ' + x.a.map(id => accShort(id)).join(' y '), nota:'Movimiento' });
    for (const x of AP.movs) if (x.ap) ev.push({ d:x.d, ts:x.ts, v:x.v, c:'', det:detDatos([['Fecha', detFecha(x.d, x.ts)], ['Se quedó en', accShort(x.a)], ['Por qué', 'Apartaste tu plata para pagarle']]), txt:x.nota, nota:'Apartaste para pagarle en ' + accShort(x.a) }); }
  /* dónde está su plata: suma exactamente lo que tienes suyo */
  const fila = (txt, v, mover) => '<div class="set"><div class="t"><b>' + txt + '</b></div><span class="num">' + money(v) + '</span>' + (mover ? '<button type="button" class="pill" data-acomodar="' + esc(p.key + '|' + mover) + '">Mover</button>' : '') + '</div>';
  const donde = AP && p.suya > 0 ? Object.keys(AP.acc).map(id => fila(esc(accShort(id)), AP.acc[id], id)).join('') + (AP.fuera ? fila('Prestada a otra persona', AP.fuera) : '') : '';
  /* colores (28 dic, sin saturar): solo lo que cambia algo con la persona: rojo le quedas debiendo, gris te dejó plata, blanco te debe,
     gris su plata cambió de cuenta. Pagos, devoluciones y cobros son cosas cerradas: en blanco, con su visto.
     El comentario es el título; qué fue queda debajo */
  for (const x of ev) if (x.kind && x.nota) { const c = x.nota; x.nota = x.txt; x.txt = c; }
  ev.sort((a, b) => b.d.localeCompare(a.d) || b.ts - a.ts);
  const h = '<div class="sheet-h"><b id="sheet-title">' + esc(p.nombre) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form pers">' +
    '<section class="card glow" style="padding:16px"><div class="stats3"><div><span>Le debes</span><b class="num' + (p.debes ? ' gas' : '') + '">' + money(p.debes) + '</b></div><div><span>Tienes suyo</span><b class="num' + (p.suya ? ' per' : '') + '">' + money(p.suya) + '</b></div><div><span>Te debe</span><b class="num' + (p.teDebe ? ' pos' : '') + '">' + money(p.teDebe) + '</b></div></div>' +
    (personaAbierta(p) ? '' : '<p class="note" style="padding:0;margin:10px 0 0">Sin pendientes ✓</p>') +
    '</section>' + personaAgregar(p) + (donde ? '<div><span class="label">Dónde está su plata</span>' + donde + '</div>' : '') +
    accion('debes', 'Pagarle') + (p.debes ? '<button class="btn ghost block" type="button" data-ppagar="apartar">Apartar para pagarle · ' + money(p.debes) + '</button><p class="note" style="padding:0;margin:-6px 0 0">Usa tu plata de una cuenta, pero se queda ahí: pasa a ser suya y baja lo que le debes.</p>' : '') + accion('suya', 'Devolverle su plata') + accion('teDebe', 'Registrar que te pagó') +
    (p.key !== '_' ? '<button class="btn ghost block" type="button" data-buscar="persona:' + esc(p.key) + '">Ver todos sus movimientos</button>' : '') +
    '<div><span class="label">Historial</span>' + ev.map(x => '<details class="pdet"><summary class="set deuda"><span class="t"><b>' + esc(x.txt) + '</b><span>' + fmtShort(parseISO(x.d)) + (x.nota ? ' · ' + esc(x.nota) : '') + '</span></span><span class="num ' + x.c + '">' + (x.sube === false ? '<i class="pos">✓</i> ' : '') + money(x.v) + '</span></summary><div class="pdet-d">' + x.det + '</div></details>').join('') + '</div></div>';
  if ($('#sheet').hidden) openSheet(h, 'personas'); else hojaTono('personas').innerHTML = '<div class="grab"></div>' + h;
}

/* ----- pagar, devolver o cobrar por persona: el valor se reparte entre sus deudas de ese tipo, de la más vieja a la más nueva ----- */
let PP = null;
function personaPagoDraw(){
  const ap = PP.k === 'apartar', K = ap ? 'debes' : PP.k, p = personasLista().find(x => x.key === PP.key), total = p ? p[K] : 0, sale = PP.k !== 'teDebe' && !ap;
  const b = balances(), aj = ajenaPorCuenta(b), opts = cuentasElegibles(b, PP.acc).filter(a => !isCard(a));
  const tit = { debes:'Pagarle a ', suya:'Devolverle a ', teDebe:'Te pagó ', apartar:'Apartar para ' }[PP.k] + p.nombre;
  const h = '<div class="sheet-h"><b id="sheet-title">' + esc(tit) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form ppago">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + { debes:'Le debes en total', suya:'Tienes suyo en total', teDebe:'Te debe en total', apartar:'Le debes en total' }[PP.k] + '</span><div class="tile-v num">' + money(total) + '</div><span class="tile-s">' + (ap ? 'La plata no sale de la cuenta: queda apartada como de ' + esc(p.nombre) + ' hasta que se la entregues. Baja lo que le debes y sube lo que tienes suyo.' : 'Puedes pagar todo o una parte; lo que falte sigue en su total.') + '</span></section>' +
    '<div class="field"><label class="label" for="pp-amt">Valor</label><div class="amount" style="padding:10px 16px"><span>$</span><input id="pp-amt" inputmode="numeric" class="num" value="' + nf.format(PP.v || total) + '" style="font-size:28px"></div></div>' +
    '<div class="field"><span class="label">' + (ap ? 'Se queda en' : sale ? 'Sale de' : 'Llega a') + '</span><div class="cgrid">' + opts.map(a => cuentaTile(a, 'data-ppacc="' + esc(a.id) + '"', PP.acc === a.id, b, aj)).join('') + '</div></div>' +
    notaPersonaCampo('pp-note', PP.k, p.nombre, PP.note) +
    '<div class="err" id="pp-err"></div><button class="btn accent block" type="button" data-ppgo>' + (ap ? 'Apartar' : 'Registrar') + '</button></div>';
  if ($('#sheet').hidden) return openSheet(h, 'personas'); /* desde las carpetas no hay hoja abierta */
  hojaTono('personas').innerHTML = '<div class="grab"></div>' + h;
}
/* aplica un pago, devolución, cobro o apartado por persona (lo usan la hoja de la persona y el registro por voz):
   devuelve { err } o { msg, key } y no guarda ni dibuja. k: 'debes' | 'suya' | 'teDebe' | 'apartar' */
function personaPagoAplicar(key, k, v, acc, fecha, nota){
  const ap = k === 'apartar', K = ap ? 'debes' : k, p = personasLista().find(x => x.key === key);
  if (!p) return { err:'No encontré a esa persona.' };
  if (!v) return { err:'Escribe el valor.' }; /* al devolver de más, el resto paga la suya que gastaste */
  const deUso = f => p.items.reduce((s, x) => s + (x.usada && f(x) ? x.falta : 0), 0), gastada = deUso(() => true), tope = p[K] + (k === 'suya' ? gastada : 0);
  if (v > tope) return { err:'Es más del total (' + money(tope) + ').' }; if (!accById(acc)) return { err:'Elige la cuenta.' };
  if (ap) { const b = balances(), propia = (b[acc] || 0) - ((ajenaPorCuenta()[acc] || {}).v || 0);
    if (v > propia) return { err:'En ' + accShort(acc) + ' solo tienes ' + money(Math.max(0, propia)) + ' tuyos (el resto es de otras personas). Elige otra cuenta, o acomoda la plata primero (Personas › Acomodar).' }; }
  /* un solo movimiento por pago (auto '*clase'): Caudal lo reparte por dentro entre sus deudas, de la más vieja a la más nueva.
     Solo si lo que le debes está en dos cuentas de deuda distintas (Por pagar y En pausa) quedan dos movimientos, uno por cada una. */
  let resta = k === 'suya' ? Math.min(v, p.suya) : v, n = 0, usada = Math.min(v - resta, deUso(x => x.k === 'usado')); const enPausa = v - resta - usada, ahora = Date.now(), dia = fecha || iso(new Date()), porCuenta = new Map();
  for (const it of p.items.filter(x => x.falta && DEU_KIND[K](x)).sort((a, b) => a.t.date.localeCompare(b.t.date) || (a.t.ts || 0) - (b.t.ts || 0))) {
    if (resta <= 0) break; const parte = Math.min(resta, it.falta); resta -= parte; if (it.k === 'usado') { usada += parte; continue; } const D = deudaAcc(it.k);
    porCuenta.set(D.id, (porCuenta.get(D.id) || 0) + parte);
  }
  const falta = Math.max(0, p[K] - v);
  /* apartar: la plata no sale de tu cuenta. Son dos movimientos enlazados (lig): el pago de la deuda desde tu cuenta y la plata suya que entra a esa misma cuenta.
     Los cálculos de siempre los resuelven solos y en Movimientos se ve una sola línea (el pago queda oculto) */
  nota = (nota || '').trim() || notaPersona(k, p.nombre);
  if (ap) { const lig = uid(), P = deudaCrear('pagar');
    for (const [D, monto] of porCuenta) {
      S.transactions.push({ id:uid(), type:'transferencia', amount:monto, date:dia, ts:ahora + n++, accountId:acc, toAccountId:D, note:nota, src:'deuda', auto:'*debes', persona:p.nombre, lig });
      S.transactions.push({ id:uid(), type:'transferencia', amount:monto, date:dia, ts:ahora + n++, accountId:P.id, toAccountId:acc, note:nota, persona:p.nombre, lig }); }
    if (usada) S.transactions.push({ ...acomodo(acc, acc, p.nombre, usada, dia, ahora + n++), src:'repone', note:nota }); /* su plata que gastaste vuelve a estar completa en esa cuenta */
    return { key, msg:'Apartado ' + money(v) + ' para ' + p.nombre + (falta ? ' · le debes ' + money(falta) : ' · saldada') }; }
  for (const [D, monto] of porCuenta) S.transactions.push({ id:uid(), type:'transferencia', amount:monto, date:dia, ts:ahora + n++,
    accountId:k === 'teDebe' ? D : acc, toAccountId:k === 'teDebe' ? acc : D, note:nota, src:'deuda', auto:k === 'suya' ? '*tiene' : '*' + k, persona:p.nombre });
  if (enPausa) S.transactions.push({ id:uid(), type:'transferencia', amount:enPausa, date:dia, ts:ahora + n++, accountId:acc, toAccountId:deudaAcc('pausa').id, note:nota, src:'deuda', auto:'*debes', persona:p.nombre });
  if (usada) S.transactions.push({ id:uid(), type:'transferencia', amount:usada, date:dia, ts:ahora + n++, accountId:acc, toAccountId:deudaCrear('pagar').id, note:nota, src:'deuda', auto:'*usado', persona:p.nombre });
  return { key, msg:falta ? 'Abono registrado · faltan ' + money(falta) : k === 'teDebe' ? p.nombre + ' te pagó todo' : k === 'suya' ? 'Le devolviste todo a ' + p.nombre : 'Le pagaste todo a ' + p.nombre };
}
function personaPagoGuardar(){
  const nota = notaPersonaLeer('pp-note'); if (!nota) { $('#pp-err').textContent = 'Escribe el comentario.'; return; }
  const { key, k, acc, suelto } = PP, v = leerPesos($('#pp-amt').value);
  const e = conReglas(() => personaPagoAplicar(key, k, v, acc, null, nota), r => { PP = null; sortTx(S); save(); render(); if (suelto) closeSheet(); else personaSheet(r.key); toast(r.msg, 0, TONO_CLASE[k]); }, { libres:k === 'suya' ? [key] : [] });
  if (e) $('#pp-err').textContent = e;
}
/* abre el pago de la persona de PS: k es debes, suya, teDebe o apartar */
function personaPagar(k){
  const pl = planFor(period(0)), pref = (pl && pl.from) || lastAccount(), p = personasLista().find(x => x.key === PS.key);
  /* para devolver su plata, se propone la cuenta donde la tienes */
  const donde = k === 'suya' && p ? (p.items.find(x => x.guardo && x.falta) || {}).t : null;
  /* suelto: se abrió desde las carpetas, sin otra ventana detrás; al guardar se vuelve a ellas */
  PP = { key:PS.key, k, suelto:$('#sheet').hidden, acc:donde ? donde.toAccountId : accById(pref) && !esDeuda(accById(pref)) ? pref : null }; return personaPagoDraw();
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.persona) { e.stopPropagation(); PP = null; return personaSheet(d.persona); }
  if (d.pnueva && PS) { e.stopPropagation(); const p = personasLista().find(x => x.key === PS.key); deudaNuevaSheet(); DN.tipo = d.pnueva; DN.persona = p ? p.nombre : ''; return deudaNuevaDraw(); }
  if (d.persver) { e.stopPropagation(); return personasVerSheet(d.persver); }
  if (d.perspagar) { e.stopPropagation(); const i = d.perspagar.indexOf('|'); PS = { key:d.perspagar.slice(i + 1) }; return personaPagar(d.perspagar.slice(0, i)); }
  if (d.ppagar && PS) { e.stopPropagation(); return personaPagar(d.ppagar); }
  if (!PP || !el.closest('.ppago')) return;
  e.stopPropagation();
  if (d.ppacc) { PP.v = leerPesos($('#pp-amt').value); PP.note = ($('#pp-note') || {}).value || ''; PP.acc = d.ppacc; return personaPagoDraw(); }
  if (d.ppgo !== undefined) return personaPagoGuardar();
}, true);
document.addEventListener('input', e => { if (e.target.id === 'pp-amt') pesosCampo(e.target); });
