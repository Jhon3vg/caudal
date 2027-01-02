/* Cuentas: una sola lista, en el orden que la persona elige (sin grupos), con el reparto del disponible.
   Una cuenta puede tener subcuentas (bolsillos: ej. "Ahorro" y "Gasto" dentro de "Ualá"): la subcuenta guarda
   parentAcc con el id de su cuenta. La cuenta muestra su total (lo suyo más sus subcuentas) y debajo cada bolsillo.
   Cada fila separa lo que es tuyo de la plata de otras personas que guardas ahí (Personas › Tengo plata suya).
   Tocar la cuenta abre sus movimientos y el cuadre. Crear, editar, ordenar y eliminar solo se hace en Ajustes › Cuentas y personas (pedido de Yeferson, 2 ene). */
const ordenCuenta = (x, y) => (x.order || 0) - (y.order || 0);
const subsDe = id => S.accounts.filter(a => a.parentAcc === id && !a.hidden && !esDeuda(a)).sort(ordenCuenta);
const madreDe = a => (a && a.parentAcc && accById(a.parentAcc)) || null;
/* principales en su orden y, justo después de cada una, sus subcuentas */
const cuentasOrden = () => { const vis = S.accounts.filter(a => !a.hidden && !esDeuda(a));
  return vis.filter(a => !a.parentAcc || !vis.some(m => m.id === a.parentAcc)).sort(ordenCuenta).flatMap(m => [m, ...subsDe(m.id)]); };
const cuentaTipo = a => isCard(a) ? 'Tarjeta de crédito' : a.apart ? 'Apartada' : '';
/* lo tuyo y lo de otros dentro de una cuenta (con sus subcuentas) */
function tuyoYAjeno(b, aj, a, conSubs){
  const ids = [a.id].concat(conSubs ? subsDe(a.id).map(x => x.id) : []);
  const tot = ids.reduce((s, id) => s + (b[id] || 0), 0), ajeno = ids.reduce((s, id) => s + ((aj[id] || {}).v || 0), 0);
  const quien = [...new Set(ids.flatMap(id => (aj[id] || {}).quien || []))];
  return { tot, ajeno, tuyo:tot - ajeno, quien };
}
/* de dónde sale el total de plata de otros (el mismo de Personas): en tus cuentas y prestada */
function ajenaDesglose(AT, enVis){
  if (!AT.suya || (!AT.fuera && AT.cuentas === enVis)) return '';
  const l = [money(enVis) + ' en tus cuentas', AT.cuentas > enVis ? money(AT.cuentas - enVis) + ' en cuentas inactivas' : '', AT.fuera ? money(AT.fuera) + ' prestados a otros' : ''].filter(Boolean);
  return '<p class="note">De otras personas: ' + l.join(' · ') + '.</p>';
}
/* botón de cuenta para los selectores: nombre, saldo y, si hay plata de otros, cuánto es tuyo */
function cuentaTile(a, attrs, pressed, b, aj){
  const x = tuyoYAjeno(b, aj, a, false);
  return '<button type="button" class="ctile sm acct" ' + attrs + ' aria-pressed="' + pressed + '"><span class="nm">' + esc(accShort(a.id)) + '</span>' +
    '<span class="bal num' + (x.tot < 0 ? ' neg' : '') + '">' + money(x.tot) + '</span>' + (x.ajeno ? '<span class="bal2 num">tuyo ' + money(x.tuyo) + '</span>' : '') + '</button>';
}
/* cuentas para elegir: las de cada principal juntas; una principal con bolsillos sale solo si tiene plata propia */
function cuentasElegibles(b, incluir){
  return cuentasOrden().filter(a => a.id === incluir || !(subsDe(a.id).length && !(b[a.id] || 0)));
}
/* cuánto se movió una cuenta (y sus subcuentas) en el periodo: lo que antes mostraba Inicio */
function mvCuenta(ids, p){
  return S.transactions.filter(t => inP(t, p) && !hiddenTx(t)).reduce((s, t) => s + (ids.includes(t.accountId) ? (t.type === 'ingreso' || t.type === 'ajuste' ? t.amount : -t.amount) : 0) + (ids.includes(t.toAccountId) ? t.amount : 0), 0);
}
/* lo de adentro de una cuenta: tuyo y de otros, el periodo, el cuadre y sus bolsillos. Lo usan la carpeta abierta y el panel del computador */
function cuentaDetalle(a, x, { b, aj, p }){
  const subs = subsDe(a.id);
  const de = x.quien.length ? 'De ' + esc(x.quien.slice(0, 2).join(' y ')) + (x.quien.length > 2 ? ' y otros' : '') : 'De otros', mv = mvCuenta([a.id].concat(subs.map(z => z.id)), p);
  const bol = subs.map(s => { const y = tuyoYAjeno(b, aj, s, false); return '<button type="button" class="dato" data-accsheet="' + esc(s.id) + '"><span>' + esc(s.name) + (y.ajeno ? '<small>' + money(y.ajeno) + ' de ' + (y.quien.length ? esc(y.quien[0]) : 'otros') + '</small>' : '') + '</span><b class="num">' + signo(y.tot) + '</b>' + CHEV + '</button>'; }).join('');
  return (cuentaTipo(a) ? '<span class="ctas-t">' + cuentaTipo(a) + '</span>' : '') +
    '<div class="ctad">' + (x.ajeno ? dato('Tuyo', signo(x.tuyo)) + dato(de, money(x.ajeno)) : '') + dato('Este periodo', mv ? money(mv, true) : 'Sin movimiento') + (subs.length ? '' : dato('Cuadre con el banco', cuadreTxt(a.id).replace('Cuadrada h', 'H').replace('Cuadrada a', 'A'))) + '</div>' +
    (subs.length ? '<div class="ctad"><span class="label">Subcuentas</span>' + bol + ((b[a.id] || 0) ? dato('Fuera de las subcuentas', signo(b[a.id])) : '') + '</div>' : '');
}
/* los nombres de las carpetas van siempre en una sola línea. Si alguno no cabe, todos bajan parejo hasta un 82 %, para que la pila se vea
   igual; si aun así no cabe, solo ese baja un poco más, y al final se corta con puntos */
function nombresCaben(){
  const l = [...document.querySelectorAll('#main .cta .ctan,#main .tb-cta .ctan,#main .tb-pc .ctan,#ctapanel.front>.card-h h2')]; l.forEach(e => { e.style.fontSize = ''; });
  const abierto = e => e.matches('.cta.on .ctan,h2'), corta = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width > e.getBoundingClientRect().width + .05; }, /* con decimales: por menos de 1 px ya salen los puntos */
    base = new Map(l.map(e => [e, parseFloat(getComputedStyle(e).fontSize)]));
  const baja = (es, min) => { for (let k = 1; k > min && es.some(corta);) { k = Math.max(min, k - .03); es.forEach(e => { e.style.fontSize = (base.get(e) * k).toFixed(2) + 'px'; }); } };
  baja(l.filter(e => !abierto(e)), .82);
  l.filter(corta).forEach(e => { const k = (parseFloat(getComputedStyle(e).fontSize)); base.set(e, k); baja([e], abierto(e) ? .66 : .84); });
}
window.addEventListener('resize', () => { if (!isDesk()) nombresCaben(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => nombresCaben()).catch(() => {});
/* una cuenta como carpeta: al entrar todas están guardadas, con su nombre y su saldo, y se abre una a la vez.
   Tocar una la abre; tocar la abierta la guarda (quedan todas cerradas, ui.cta = ''); deslizarla hacia los lados
   pasa a la siguiente o a la anterior. */
function cuentaCarpeta(a, on, i, { b, aj, p }){
  const x = tuyoYAjeno(b, aj, a, true);
  const cab = '<span class="ctan">' + esc(a.name) + '</span>';
  const guardar = '<button type="button" class="ctah" data-ctacierra aria-expanded="true" aria-label="Guardar ' + esc(a.name) + '">' + cab + '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>';
  if (!on) return '<button type="button" class="folder cta ' + (i % 2 ? 'c-gray' : 'c-gray2') + '" data-ctaver="' + esc(a.id) + '" aria-expanded="false">' + cab + '<b class="num' + (x.tot < 0 ? ' neg' : '') + '">' + signo(x.tot) + '</b>' + CHEV + '</button>';
  return '<section class="folder cta on front c-blanco" data-ctaon>' + guardar + '<div class="ctat num">' + signo(x.tot) + '</div>' +
    cuentaDetalle(a, x, { b, aj, p }) +
    '<div class="ctab"><button type="button" class="btn sm" data-accsheet="' + esc(a.id) + '" data-cqm="cuadre">Cuadrar</button><button type="button" class="btn sm" data-accsheet="' + esc(a.id) + '" data-cqm="movs">Movimientos</button></div></section>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ctaver]'); if (b) { ui.cta = b.dataset.ctaver; return render(); }
  /* cualquier parte de la abierta que no sea otro botón la guarda */
  const on = !e.target.closest('.sheet') && e.target.closest('[data-ctaon]'), otro = e.target.closest('button'); if (on && (!otro || otro.dataset.ctacierra !== undefined)) { ui.cta = ''; render(); }
});
(() => {
  let x0 = null, y0 = 0;
  document.addEventListener('touchstart', e => { x0 = null; if (e.touches.length === 1 && e.target.closest && e.target.closest('[data-ctaon]') && !e.target.closest('.sheet')) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive:true });
  document.addEventListener('touchend', e => {
    if (x0 === null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const l = [...document.querySelectorAll('.ctas-l > *')], i = l.findIndex(n => n.dataset.ctaon !== undefined), z = l[i + (dx < 0 ? 1 : -1)];
    if (z) { ui.cta = z.dataset.ctaver; render(); }
  }, { passive:true });
})();
/* cómo se reparte lo que hay en tus cuentas. Siempre se cumple: total = disponible + de otros + apartado + por pagar */
function cuentasReparto(){
  const b = balances(), aj = ajenaPorCuenta(b), vis = cuentasOrden(), suma = (l, f) => l.reduce((x, a) => x + f(a), 0), aparts = vis.filter(a => a.apart);
  const total = suma(vis, a => b[a.id] || 0), otros = suma(vis, a => (aj[a.id] || {}).v || 0), apartado = suma(aparts, a => tuyoYAjeno(b, aj, a, false).tuyo), disp = dispTotal(b);
  const debe = Math.round(total - otros - apartado - disp);
  return { b, aj, vis, tops:vis.filter(a => !madreDe(a) || madreDe(a).hidden), aparts, total, otros, apartado, disp, debe };
}
/* una carpeta de una pila de totales (Cuentas y Personas): nombre, valor, una línea y la flecha que dice que se abre ahí mismo.
   attr es el data- que la abre; cuerpo() es lo de adentro, o null si no hay nada que mostrar */
function pilaCarpeta(attr, k, color, nombre, valor, sub, on, cuerpo){
  const cab = '<span class="ctan">' + nombre + '</span><b class="num">' + valor + '</b><small>' + sub + '</small>' + (cuerpo ? CHEV : ''), cls = 'folder tb-pc c-' + color, d = attr + '="' + k + '"';
  return !cuerpo ? '<div class="' + cls + '">' + cab + '</div>'
    : on ? '<section class="' + cls + ' front on"><button type="button" class="tb-pc-h" ' + d + ' aria-expanded="true">' + cab + '</button><div class="tb-pc-c">' + cuerpo() + '</div></section>'
    : '<button type="button" class="' + cls + '" ' + d + ' aria-expanded="false">' + cab + '</button>';
}
/* los totales, montados como en Personas y en el mismo orden de color: En tus cuentas, De otras personas y Disponible tuyo. Tocar uno lo abre
   ahí mismo, uno a la vez (ui.ctt), en celular y computador (pedido de Yeferson, 30 dic). Lo apartado o por pagar no lleva carpeta propia
   (ya se ve en su cuenta y en Personas): una línea en el total dice cuánto es, y la resta completa está en Disponible tuyo.
   Lo de adentro solo informa: nada se toca ni se cambia desde ahí, para eso están las cuentas y las personas (pedido de Yeferson, 31 dic) */
function cuentasPila(){
  const r = cuentasReparto(), aparte = r.apartado + Math.max(0, r.debe), n = r.otros ? personasLista().filter(p => p.suya > 0).length : 0;
  return pilaCarpeta('data-ctasver', 'total', 'rojo', 'En tus cuentas', signo(r.total), aparte > 0 ? money(aparte) + ' ' + [r.apartado ? 'apartado' : '', r.debe > 0 ? 'por pagar' : ''].filter(Boolean).join(' y ') : 'en ' + plural(r.tops.length, 'cuenta', 'cuentas'), ui.ctt === 'total', r.tops.length ? () => cuentasTotalVer(r) : null) +
    pilaCarpeta('data-ctasver', 'otros', 'gris', PERS_VER.suya, money(r.otros), !r.otros ? 'No guardas plata de nadie' : n ? 'de ' + plural(n, 'persona', 'personas') : 'está en tus cuentas', ui.ctt === 'otros', n ? () => cuentasOtrosVer(r) : null) +
    pilaCarpeta('data-ctasver', 'disp', 'blanco', 'Disponible tuyo', signo(r.disp), r.disp === r.total ? 'todo es tuyo' : 'lo que puedes usar', ui.ctt === 'disp', r.tops.length ? () => cuentasDispVer(r) : null);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-ctasver]'), el = b && $('#ctapila'); if (!el) return;
  const k = b.dataset.ctasver; ui.ctt = ui.ctt === k ? '' : k; el.innerHTML = cuentasPila(); nombresCaben(); const f = el.querySelector('[data-ctasver="' + k + '"]'); if (f) f.focus({ preventScroll:true }); });
/* dónde está lo tuyo o lo de otros, cuenta por cuenta, con su parte del total: la usan Disponible tuyo y De otras personas.
   l = [[cuenta, valor]] */
function cuentasFilas(l, color){
  l.sort((x, y) => y[1] - x[1]); const tot = l.reduce((s, x) => s + Math.max(0, x[1]), 0) || 1;
  return l.map(([a, v]) => { const pc = Math.max(0, v) / tot * 100;
    return '<div class="ctaparte"><span class="l1"><span>' + esc(accShort(a.id)) + '</span><small>' + (v > 0 ? (pc < .5 ? '<1' : Math.round(pc)) + '%' : '') + '</small><b class="num' + (v < 0 ? ' neg' : '') + '">' + signo(v) + '</b></span><span class="ctaparte-b"><i style="width:' + pc.toFixed(1) + '%;background:' + color + '"></i></span></div>'; }).join('');
}
const cuentasDonde = (l, color) => l.length ? '<div class="field"><span class="label">Dónde está</span><div>' + cuentasFilas(l, color) + '</div></div>' : '';
/* lo de adentro de cada total. Disponible tuyo: si algo se resta, la cuenta completa va primero: lo tuyo en tus cuentas menos cada
   cosa da exactamente el disponible; después, dónde está */
function cuentasDispVer(r){
  const { b, aj } = r, l = r.vis.filter(a => !a.apart).map(a => [a, tuyoYAjeno(b, aj, a, false).tuyo]).filter(x => x[1]), hay = l.filter(x => x[1] > 0);
  const resta = l.filter(x => x[1] < 0).map(([a, v]) => [esc(accShort(a.id)) + (isCard(a) ? ', lo que debes' : ', en negativo'), v]), por = {};
  for (const it of deudasAbiertas()) if (it.k === 'pagar' && !it.guardo) { const n = (it.t.persona || '').trim(); por[n] = (por[n] || 0) + it.falta; }
  for (const n in por) resta.push(['Por pagar' + (n ? ' a ' + esc(n) : ''), -por[n]]);
  const suma = hay.reduce((s, x) => s + x[1], 0), otro = Math.round(r.disp - suma - resta.reduce((s, x) => s + x[1], 0)); if (otro) resta.push(['Pagos por revisar en Personas', otro]);
  const debes = deudasAbiertas().reduce((s, it) => s + (it.k === 'pausa' ? it.falta : 0), 0) + gastadoAjeno(), x = [];
  if (r.apartado) x.push(dato('Aparte, en ' + esc(r.aparts.map(a => accShort(a.id)).join(', ')), signo(r.apartado)));
  if (debes) x.push(dato('Si pagas lo que debes, te queda', signo(r.disp - debes)));
  return (resta.length ? '<div class="field"><span class="label">De dónde sale</span><div>' + dato('Tuyo en tus cuentas', signo(suma)) + resta.map(([n, v]) => dato(n, signo(v))).join('') + '</div></div>' : '') +
    cuentasDonde(hay, PAL.blanco) + (x.length ? '<div>' + x.join('') + '</div>' : '');
}
/* De otras personas: lo mismo que en Personas, con la cifra de esta carpeta (lo que está en tus cuentas); si hay prestada o en cuentas inactivas, el total va aparte */
function cuentasOtrosVer(r){
  const l = personasLista().filter(p => p.suya > 0).sort((a, b) => b.suya - a.suya), total = l.reduce((s, p) => s + p.suya, 0);
  return persResumen('suya', l, r.otros !== total && total);
}
/* inactivas que quedaron en cero: su plata pasó a otra cuenta, así que sí cuentan al mirar hacia atrás (si no, parecería que esa plata apareció de la nada) */
const cuentasVaciadas = b => S.accounts.filter(a => inactiva(a) && !Math.round(b[a.id] || 0));
/* En tus cuentas: lo que cambió desde que empezó el periodo y cada cuenta con su parte tuya y de otros */
function cuentasTotalVer(r){
  const { b, aj } = r, ayer = new Date(period(0).start); ayer.setDate(ayer.getDate() - 1); const b0 = balances(iso(ayer)), antes = r.vis.concat(cuentasVaciadas(b)).reduce((x, a) => x + (b0[a.id] || 0), 0), cambio = r.total - antes;
  const l = r.tops.map(a => [a, tuyoYAjeno(b, aj, a, true)]).filter(x => Math.round(x[1].tot)).sort((x, y) => y[1].tot - x[1].tot) /* las vacías ya se ven en la lista de cuentas (pedido del 30 dic) */, max = l.reduce((x, y) => x + Math.max(0, y[1].tot), 0) || 1, pc = v => (Math.max(0, v) / max * 100).toFixed(1) + '%';
  return '<div>' + dato('Al empezar el periodo', signo(antes)) + dato('Cambio desde entonces', cambio ? money(cambio, true) : 'Sin cambio') + '</div>' +
    '<div class="field"><span class="label">Dónde está</span>' + (r.otros ? '<div class="legend"><span><i class="box"></i>Tuyo</span><span><i class="box aj"></i>De otras personas</span></div>' : '') +
    '<div>' + l.map(([a, x]) => '<div class="ctaparte"><span class="l1"><span>' + esc(a.name) + '</span><small>' + (x.tot > 0 ? Math.round(x.tot / max * 100) + '%' : '') + '</small><b class="num' + (x.tot < 0 ? ' neg' : '') + '">' + signo(x.tot) + '</b></span>' +
      '<span class="ctaparte-b"><i style="width:' + pc(x.tuyo) + '"></i><i class="aj" style="width:' + pc(x.ajeno) + '"></i></span></div>').join('') + '</div></div>';
}
const IR_AJUSTES = '<button type="button" class="pill" style="align-self:flex-start" data-go="ajustes" data-sec="cuentas">Ir a Cuentas y personas</button>';
const CUENTAS_VACIO = '<p class="insight">Aún no tienes cuentas. En Ajustes agregas dónde guardas tu plata: efectivo, Nequi, tu banco…</p>' + IR_AJUSTES;
function vCuentas(){
  const p = period(0); /* Cuentas no tiene selector de periodo: siempre el actual */
  const b = balances(), aj = ajenaPorCuenta(b), vis = cuentasOrden(), tops = vis.filter(a => !madreDe(a) || madreDe(a).hidden);
  let out = tbCab('Cuentas', plural(tops.length, 'cuenta activa', 'cuentas activas'), tbAcomodar());
  out += '<div id="ctapila">' + cuentasPila() + '</div>';
  const abierta = tops.some(a => a.id === ui.cta) ? ui.cta : ''; /* al entrar, todas guardadas (go) */
  out += '<section class="ctas"><div class="card-h"><h2>Tus cuentas</h2></div>' +
    (tops.length ? '<div class="ctas-l">' + tops.map((a, i) => cuentaCarpeta(a, a.id === abierta, i, { b, aj, p })).join('') + '</div>' : CUENTAS_VACIO) + '</section>';
  out += cardSummary();
  if (aiOn()) out += '<button class="btn block ghost" data-foto>Cuadrar con captura</button>';
  return out;
}
