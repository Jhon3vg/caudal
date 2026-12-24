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
const ajenoTxt = x => x.ajeno ? 'Tuyo ' + money(x.tuyo) + ' · ' + money(x.ajeno) + ' de ' + (x.quien.length ? esc(x.quien.slice(0, 2).join(' y ')) + (x.quien.length > 2 ? ' y otros' : '') : 'otros') : '';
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
function vCuentas(){
  const p = period(0); /* Cuentas no tiene selector de periodo: siempre el actual */
  const b = balances(), aj = ajenaPorCuenta(b), vis = cuentasOrden(), tops = vis.filter(a => !madreDe(a) || madreDe(a).hidden);
  const enCuentas = vis.reduce((x, a) => x + (b[a.id] || 0), 0), deOtros = vis.reduce((x, a) => x + ((aj[a.id] || {}).v || 0), 0), AT = ajenaTotales();
  let out = '<div class="hello"><h1>Cuentas</h1><p>' + tops.length + (tops.length === 1 ? ' cuenta activa' : ' cuentas activas') + '</p></div>';
  const aparts = vis.filter(a => a.apart), apartSum = aparts.reduce((x, a) => x + (b[a.id] || 0), 0), disp = dispTotal(b);
  const debe = enCuentas - deOtros - apartSum - disp;
  out += '<div class="tiles">' + carpeta('lime', ICO_BILLETERA, signo(enCuentas), 'En tus cuentas') + carpeta('green', tipoIcono('ingreso', 20), signo(disp), 'Disponible tuyo') + '</div>';
  const notas = [AT.suya ? money(deOtros) + ' son de otras personas (el detalle está en Personas).' : '', aparts.length ? 'Apartado ' + money(apartSum) + ' (' + esc(aparts.map(a => accShort(a.id)).join(', ')) + ').' : '', Math.round(debe) > 0 ? 'Ya se descuentan ' + money(debe) + ' que debes.' : ''].filter(Boolean);
  if (notas.length) out += '<p class="note">' + notas.join(' ') + '</p>';
  if (AT.suya) out += '<button type="button" class="btn ghost block" data-acomodar="">' + tipoIcono('transferencia') + 'Acomodar la plata</button>';
  const fila = (a, sub) => { const t = cuentaTipo(a), x = tuyoYAjeno(b, aj, a, !sub), at = ajenoTxt(x), subs = sub ? [] : subsDe(a.id);
    const info = [t, at, subs.length ? plural(subs.length, 'subcuenta', 'subcuentas') : cuadreTxt(a.id)].filter(Boolean).join(' · ');
    const mv = mvCuenta([a.id].concat(subs.map(z => z.id)), p);
    return '<div class="accrow' + (sub ? ' sub' : '') + '">' + (sub ? '' : '<span class="fico" aria-hidden="true">' + esc(iniciales(a.name)) + '</span>') + '<button class="acc" data-accsheet="' + esc(a.id) + '"><span class="nm">' + esc(a.name) + '<small>' + info + '</small></span><span class="am num ' + (x.tot < 0 ? 'neg' : '') + '">' + money(x.tot) + '<small class="mvp ' + (mv > 0 ? 'pos' : '') + '">' + (mv ? money(mv, true) + ' este periodo' : 'Sin movimiento este periodo') + '</small></span></button>' +
      '<button class="pill" data-accedit="' + esc(a.id) + '" aria-label="Editar ' + esc(a.name) + '">Editar</button></div>' +
      (subs.length ? subs.map(s => fila(s, true)).join('') + ((b[a.id] || 0) ? '<div class="accrow sub"><div class="acc"><span class="nm">Sin subcuenta<small>Plata de ' + esc(a.name) + ' que no está en ningún bolsillo</small></span><span class="am num">' + money(b[a.id]) + '</span></div></div>' : '') : ''); };
  out += '<div class="stack"><i class="folder back c-coral"></i><i class="folder back c-green"></i><section class="folder front c-lime"><div class="card-h"><h2>Tus cuentas</h2><button class="pill solid" data-newacc>+ Nueva</button></div><div>' +
    (tops.length ? tops.map(a => fila(a, false)).join('') : '<p class="insight">Aún no tienes cuentas. Agrega dónde guardas tu plata: efectivo, Nequi, tu banco…</p>') + '</div></section></div>';
  out += cardSummary();
  if (aiOn()) out += '<button class="btn block ghost" data-foto>Cuadrar con captura</button>';
  out += '<p class="note">Toca una cuenta para ver sus movimientos o cuadrarla con el saldo real del banco. Con Editar le cambias el nombre, el tipo, el orden o le creas subcuentas, como un bolsillo de ahorro y otro de gastos.</p>';
  return out;
}
