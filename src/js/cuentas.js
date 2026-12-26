/* Cuentas: una sola lista, en el orden que la persona elige (sin grupos), con el reparto del disponible.
   Una cuenta puede tener subcuentas (bolsillos: ej. "Ahorro" y "Gasto" dentro de "Ualá"): la subcuenta guarda
   parentAcc con el id de su cuenta. La cuenta muestra su total (lo suyo más sus subcuentas) y debajo cada bolsillo.
   Cada fila separa lo que es tuyo de la plata de otras personas que guardas ahí (Personas › Tengo plata suya).
   Tocar la cuenta abre sus movimientos y el cuadre; el botón Editar abre su nombre, tipo y orden. */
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
/* de dónde sale el total de plata de otros (el mismo de Personas): en tus cuentas, prestada y ya usada */
function ajenaDesglose(AT, enVis){
  if (!AT.suya || (!AT.fuera && !AT.usado && AT.cuentas === enVis)) return '';
  const l = [money(enVis) + ' en tus cuentas', AT.cuentas > enVis ? money(AT.cuentas - enVis) + ' en cuentas ocultas' : '', AT.fuera ? money(AT.fuera) + ' prestados a otros' : '', AT.usado ? money(AT.usado) + ' que ya usaste y debes reponer' : ''].filter(Boolean);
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
/* una cuenta como carpeta: al entrar todas están guardadas, con su nombre y su saldo, y se abre una a la vez.
   Tocar una la abre; tocar la abierta la guarda (quedan todas cerradas, ui.cta = ''); deslizarla hacia los lados
   pasa a la siguiente o a la anterior. */
function cuentaCarpeta(a, on, i, { b, aj, p }){
  const x = tuyoYAjeno(b, aj, a, true), subs = subsDe(a.id);
  const cab = '<span class="ctan">' + esc(a.name) + '</span>';
  const guardar = '<button type="button" class="ctah" data-ctacierra aria-expanded="true" aria-label="Guardar ' + esc(a.name) + '">' + cab + '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>';
  if (!on) return '<button type="button" class="folder cta ' + (i % 2 ? 'c-gray' : 'c-gray2') + '" data-ctaver="' + esc(a.id) + '" aria-expanded="false">' + cab + '<b class="num' + (x.tot < 0 ? ' neg' : '') + '">' + signo(x.tot) + '</b></button>';
  const de = x.quien.length ? 'De ' + esc(x.quien.slice(0, 2).join(' y ')) + (x.quien.length > 2 ? ' y otros' : '') : 'De otros', mv = mvCuenta([a.id].concat(subs.map(z => z.id)), p);
  const bol = subs.map(s => { const y = tuyoYAjeno(b, aj, s, false); return '<button type="button" class="dato" data-accsheet="' + esc(s.id) + '"><span>' + esc(s.name) + (y.ajeno ? '<small>' + money(y.ajeno) + ' de ' + (y.quien.length ? esc(y.quien[0]) : 'otros') + '</small>' : '') + '</span><b class="num">' + signo(y.tot) + '</b>' + CHEV + '</button>'; }).join('');
  return '<section class="folder cta on front c-lila" data-ctaon>' + guardar + '<div class="ctat num">' + signo(x.tot) + '</div>' +
    (cuentaTipo(a) ? '<span class="ctas-t">' + cuentaTipo(a) + '</span>' : '') +
    '<div class="ctad">' + (x.ajeno ? dato('Tuyo', signo(x.tuyo)) + dato(de, money(x.ajeno)) : '') + dato('Este periodo', mv ? money(mv, true) : 'Sin movimiento') + (subs.length ? '' : dato('Cuadre con el banco', cuadreTxt(a.id).replace('Cuadrada h', 'H').replace('Cuadrada a', 'A'))) + '</div>' +
    (subs.length ? '<div class="ctad"><span class="label">Bolsillos</span>' + bol + ((b[a.id] || 0) ? dato('Fuera de los bolsillos', signo(b[a.id])) : '') + '</div>' : '') +
    '<div class="ctab"><button type="button" class="btn sm" data-accsheet="' + esc(a.id) + '">Movimientos y cuadre</button><button type="button" class="btn sm sec" data-accedit="' + esc(a.id) + '">Editar</button></div></section>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ctaver]'); if (b) { ui.cta = b.dataset.ctaver; return render(); }
  /* cualquier parte de la abierta que no sea otro botón la guarda */
  const on = e.target.closest('[data-ctaon]'), otro = e.target.closest('button'); if (on && (!otro || otro.dataset.ctacierra !== undefined)) { ui.cta = ''; render(); }
});
(() => {
  let x0 = null, y0 = 0;
  document.addEventListener('touchstart', e => { x0 = null; if (e.touches.length === 1 && e.target.closest && e.target.closest('[data-ctaon]')) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive:true });
  document.addEventListener('touchend', e => {
    if (x0 === null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const l = [...document.querySelectorAll('.ctas-l > *')], i = l.findIndex(n => n.dataset.ctaon !== undefined), z = l[i + (dx < 0 ? 1 : -1)];
    if (z) { ui.cta = z.dataset.ctaver; render(); }
  }, { passive:true });
})();
function vCuentas(){
  const p = period(0); /* Cuentas no tiene selector de periodo: siempre el actual */
  const b = balances(), aj = ajenaPorCuenta(b), vis = cuentasOrden(), tops = vis.filter(a => !madreDe(a) || madreDe(a).hidden);
  const enCuentas = vis.reduce((x, a) => x + (b[a.id] || 0), 0), deOtros = vis.reduce((x, a) => x + ((aj[a.id] || {}).v || 0), 0), AT = ajenaTotales();
  let out = '<div class="hello"><h1>Cuentas</h1><p>' + tops.length + (tops.length === 1 ? ' cuenta activa' : ' cuentas activas') + '</p></div>';
  const aparts = vis.filter(a => a.apart), apartSum = aparts.reduce((x, a) => x + (b[a.id] || 0), 0), disp = dispTotal(b);
  const debe = enCuentas - deOtros - apartSum - disp;
  out += '<div class="tiles">' + carpeta('lila', ICO_BILLETERA, signo(enCuentas), 'En tus cuentas') + carpeta('turquesa', tipoIcono('ingreso', 20), signo(disp), 'Disponible tuyo') + '</div>';
  /* por qué el disponible es menor que el total: un renglón por motivo */
  const resta = [AT.suya && deOtros ? dato('De otras personas', money(deOtros)) : '', aparts.length ? dato('Apartado en ' + esc(aparts.map(a => accShort(a.id)).join(', ')), money(apartSum)) : '', Math.round(debe) > 0 ? dato('Lo que debes, ya descontado', money(debe)) : ''].join('');
  if (resta) out += '<div class="datos">' + resta + '</div>';
  if (AT.suya) out += '<button type="button" class="btn ghost block" data-acomodar="">' + tipoIcono('transferencia') + 'Acomodar la plata</button>';
  const abierta = tops.some(a => a.id === ui.cta) ? ui.cta : ''; /* al entrar, todas guardadas (go) */
  out += '<section class="ctas"><div class="card-h"><h2>Tus cuentas</h2><button class="pill solid" data-newacc>+ Nueva</button></div>' +
    (tops.length ? '<div class="ctas-l">' + tops.map((a, i) => cuentaCarpeta(a, a.id === abierta, i, { b, aj, p })).join('') + '</div>' : '<p class="insight">Aún no tienes cuentas. Agrega dónde guardas tu plata: efectivo, Nequi, tu banco…</p>') + '</section>';
  out += cardSummary();
  if (aiOn()) out += '<button class="btn block ghost" data-foto>Cuadrar con captura</button>';
  return out;
}
