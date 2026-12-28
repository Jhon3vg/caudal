/* De quién es la plata al sacarla, y cómo acomodarla entre cuentas.
   Dos reglas en todo lo que se registra con un botón (conReglas):
     1. No se puede sacar de una cuenta más de lo que tiene.
     2. Primero se gasta lo tuyo. Si el movimiento tocaría plata de otra persona, Caudal pregunta: cambiar de dueño
        (usas tu plata de otra cuenta) o usar la suya a sabiendas (queda en Personas, en Le debes).
   Para saber si se tocó plata de otros se recalcula toda la historia en orden (ajenaPersonas) y se compara cuánto tenía
   cada persona en cada cuenta antes y después: así también cuenta lo que se edita o se anota con fecha pasada.
   Acomodar no mueve plata en el banco: es un movimiento oculto src 'dueno' de una cuenta a ella misma (el saldo no cambia),
   con de = persona y fund = la cuenta donde queda su plata. 'repone' repone con tu plata lo que usaste de la suya.
   "Cambiar de dueño" al pagar se guarda así, con fecha de hoy y después del pago: el pago usa su plata y en el mismo momento
   tu plata de la otra cuenta pasa a ser suya. Nada queda por confirmar después. Llevan en lig el id del movimiento que los causó: se borran con él y, si se edita, se vuelven a decidir. Además se corrigen solos: el cálculo nunca
   repone más de lo usado ni mueve más de lo que hay suyo en la cuenta, así que si borras el pago dejan de tener efecto.
   En la hoja de la persona se ven como una sola línea: su plata pasó de una cuenta a otra. */
/* si ya le pagaste algo de lo que usaste, el gasto no se cambia ni se borra sin quitar antes ese pago: las cuentas dejarían de cuadrar */
const gastadaPaga = t => { const it = esGastada(t) && deudaItem(t.id); return !!(it && it.abonos.length); };
const GASTADA_PAGA = 'Ya le pagaste algo de esta deuda. Elimina primero ese pago, en la hoja de la persona.';
const pinta = t => t && [t.type, t.amount, t.date, t.accountId, t.toAccountId].join('|');
/* reconoce un movimiento entre los recién hechos aunque cambie de id; #n distingue dos iguales */
const llave = (t, l) => { const x = pinta(t); return x + '#' + l.slice(0, l.indexOf(t)).filter(y => pinta(y) === x).length; };
const NOTA_ACOMODO = 'Acomodo de plata';
const esPropia = a => !!a && !esDeuda(a) && !isCard(a);
function plataAjena(){ const r = {}; for (const [k, p] of ajenaPersonas()) for (const id in p.acc) if (p.acc[id] > 0) (r[id] = r[id] || {})[k] = p.acc[id]; return r; }
const sumaDe = o => Object.values(o || {}).reduce((s, v) => s + v, 0);
const nombreP = k => { const p = ajenaPersonas().get(k); return p ? p.nombre : k; };
const miaEn = (id, b, aj) => (b[id] || 0) - sumaDe(aj[id]);

/* foto para comparar y deshacer: cada movimiento como texto, saldos y plata de otros por cuenta */
function fotoEstado(){
  const m = new Map(); for (const t of S.transactions) m.set(t.id, JSON.stringify(t));
  const us = {}; for (const [k, p] of ajenaPersonas()) us[k] = p.usado;
  return { m, acc:S.accounts.slice(), inbox:(S.inbox || []).slice(), last:S.lastAccount, bal:balances(), aj:plataAjena(), us };
}
function volver(f){
  DCACHE = null; S.transactions = [...f.m.values()].map(x => JSON.parse(x)); S.accounts = f.acc.slice(); S.inbox = f.inbox.slice();
  if (f.last === undefined) delete S.lastAccount; else S.lastAccount = f.last;
}
const cambiados = f => S.transactions.filter(t => f.m.get(t.id) !== JSON.stringify(t));
/* qué tiene de malo lo aplicado frente a la foto de antes. libres: personas cuya plata sí se puede tocar (se la estás devolviendo,
   o el movimiento es con ella); permitidas: cuentas donde ya dijiste que se use la plata de otros */
function problema(f, libres, permitidas){
  libres = libres || []; permitidas = permitidas || [];
  const b = balances(), propias = S.accounts.filter(esPropia);
  for (const a of propias) { const antes = f.bal[a.id] || 0, ahora = b[a.id] || 0; if (ahora < 0 && ahora < antes) return { tipo:'fondos', acc:a.id, hay:Math.max(0, antes), saca:antes - ahora }; }
  const aj = plataAjena(); let peor = null;
  for (const a of propias) {
    if (permitidas.includes(a.id)) continue;
    const de = Object.entries(f.aj[a.id] || {}).filter(([k]) => !libres.includes(k)).map(([k, v]) => [k, v - ((aj[a.id] || {})[k] || 0)]).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
    const falta = de.reduce((s, [, v]) => s + v, 0);
    if (falta > 0 && (!peor || falta > peor.falta)) peor = { tipo:'ajena', acc:a.id, falta, de };
  }
  return peor;
}
const sinFondosTxt = p => 'En ' + accShort(p.acc) + ' solo hay ' + money(p.hay) + ' y esto saca ' + money(p.saca) + '. Esa plata no existe: baja el valor, usa otra cuenta o registra primero la plata que falta.';

/* aplica(): hace los cambios sin guardar y devuelve { err } o lo que necesite listo(r), que guarda y dibuja.
   Devuelve el texto del error, o '' si quedó guardado o si está esperando que la persona decida. */
function conReglas(aplica, listo, o){
  const inicio = fotoEstado(), libres = (o && o.libres || []).filter(Boolean), extra = [];
  /* al editar algo que ya tenía cambios de dueño, si cambió el valor, la cuenta o la fecha se quitan y se decide otra vez,
     comparando con cómo estaría todo sin ese movimiento */
  let sin = null; const viejo = o && o.edita && S.transactions.find(t => t.id === o.edita);
  /* en un gasto dividido cuentan todas sus partes: puede cambiar solo una */
  const comoEsta = () => { const v = S.transactions.find(t => t.id === viejo.id), g = (v && v.grp) || viejo.grp; return S.transactions.filter(t => t.id === viejo.id || (g && t.grp === g)).map(pinta).sort().join('/'); };
  if (viejo) { const f0 = comoEsta(), suyos = new Set(S.transactions.filter(t => t.id === viejo.id || (viejo.grp && t.grp === viejo.grp)).map(t => t.id)), deEl = t => (t.src === 'dueno' || t.src === 'repone' || esGastada(t)) && suyos.has(t.lig);
    if (S.transactions.some(deEl)) { const r = aplica(), cambio = (r && r.err) || comoEsta() !== f0; volver(inicio);
      if (r && r.err) return r.err;
      if (cambio && S.transactions.some(t => deEl(t) && gastadaPaga(t))) return GASTADA_PAGA;
      if (cambio) { const sinEl = S.transactions.filter(t => !deEl(t)); S.transactions = sinEl.filter(t => !suyos.has(t.id)); DCACHE = null; const f = fotoEstado(); sin = { aj:f.aj, us:f.us }; S.transactions = sinEl; DCACHE = null; } } }
  const intento = permitidas => {
    const antes = { ...fotoEstado(), ...(sin || {}) }, r = aplica();
    if (r && r.err) { volver(inicio); return r.err; }
    /* cambios de dueño ya elegidos: siempre con hora posterior al movimiento que los causó, para que surtan efecto de una vez */
    if (extra.length) { const hechos = cambiados(antes), ult = Math.max(Date.now(), ...hechos.map(t => t.ts || 0));
      /* el movimiento se crea otra vez al guardar y puede llevar otro id: se busca por cómo es */
      extra.forEach((x, i) => { const causa = hechos.find(t => llave(t, hechos) === x.lig), ts = ult + 1 + i;
        if (x.gastada) return S.transactions.push(gastadaTx(causa || hechos[0], x.persona, x.v, ts));
        const y = { ...x, ts }; if (causa) y.lig = causa.id; else delete y.lig; S.transactions.push(y); }); }
    const p = problema(antes, libres, permitidas);
    if (p && p.tipo === 'fondos') { volver(inicio); return sinFondosTxt(p); }
    if (p) {
      const hechos = cambiados(antes), moviendo = hechos.some(t => t.type === 'transferencia' && t.src !== 'dueno' && t.accountId === p.acc && esPropia(accById(t.toAccountId)));
      const comp = compensar(antes, p, hechos, moviendo);
      const elegir = cupos => { const causa = hechos.find(t => t.accountId === p.acc) || hechos[0], l = comp(cupos).map(x => ({ ...x, lig:x.lig || llave(causa, hechos) }));
        extra.push(...l); libres.push(...l.filter(x => x.gastada).map(x => normP(x.persona))); seguir(p, cupos.reduce((s, c) => s + c[1], 0), cupos, moviendo); };
      volver(antes);
      duenoPreguntar(p, moviendo, {
        cambiar:cupos => elegir(cupos), usar:() => elegir([]),
        cancelar:() => volver(inicio)
      });
      return '';
    }
    listo(r); if (hecho.length) toast(hecho.join(' '), 5000, tono); return '';
  };
  /* con lo elegido se guarda todo junto (el pago y de quién queda cada plata) y se dice cómo quedó: nada queda por confirmar */
  const hecho = []; let tono = 'movs'; /* azul si su plata solo cambió de cuenta; rojo si la gastaste y se la debes */
  let permitidas = [];
  const seguir = (p, mio, cupos, moviendo) => {
    const quien = p.de.map(([k]) => nombreP(k)).join(' y '), debe = p.falta - mio;
    if (mio) hecho.push('Registrado. ' + money(mio) + ' de ' + quien + ' ' + (cupos.length > 1 ? 'quedaron en tus otras cuentas.' : 'quedaron en ' + accShort(cupos[0][0]) + '.'));
    if (debe > 0 && !moviendo) tono = 'sale';
    if (debe > 0) hecho.push(moviendo ? money(debe) + ' de ' + quien + ' pasaron a la otra cuenta.' : (mio ? 'Los otros ' + money(debe) + ' quedaron en lo que le debes.' : 'Registrado. ' + money(debe) + ' quedaron en lo que le debes a ' + quien + '.'));
    permitidas = permitidas.concat(p.acc); const e = intento(permitidas); if (e) toast(e, 6000, 'avisos');
  };
  return intento([]);
}
/* lo que hace falta para que la plata usada de la otra persona quede repuesta con tu plata de otras cuentas (se calcula con el
   movimiento ya aplicado): lo que gastaste de la suya se repone y lo que se fue con una transferencia pasa allá.
   cupos = [[cuenta, valor]]: cuánto pone cada una; lo que no alcancen a cubrir queda como deuda en pausa (gastadaTx) */
function compensar(f, p, hechos, moviendo){
  const aj = plataAjena(), hoy = iso(new Date()), fecha = hechos.reduce((d, t) => t.date > d ? t.date : d, hoy);
  /* con cuál de los movimientos recién hechos se gastó cada parte: si van varios juntos (dividido, por voz), cada uno queda con lo suyo */
  const de = new Map(p.de.map(([k]) => [k, ((ajenaPersonas().get(k) || {}).usos || []).filter(u => u.acc === p.acc).map(u => [hechos.find(t => t.id === u.id), u.v]).filter(u => u[0]).map(([t, v]) => [llave(t, hechos), v])]));
  return cupos => { const l = [], c = cupos.map(x => x.slice());
    const tomar = (v, fn) => { for (const x of c) { const q = Math.min(v, x[1]); if (q > 0) { fn(x[0], q); x[1] -= q; v -= q; } } return v; };
    for (const [k, dec] of p.de) { const nombre = nombreP(k), us = (de.get(k) || []).map(x => x.slice()); let falta = dec;
      const porGasto = (v, fn) => { for (const u of us) { const q = Math.min(v, u[1]); if (q > 0) { fn(q, { lig:u[0] }); u[1] -= q; v -= q; } } if (v > 0) fn(v, {}); };
      /* en una transferencia propia, lo que llegó a la otra cuenta sigue siendo suyo. En cualquier otro movimiento, todo lo que faltó se gastó:
         no se resta nada más, para que Le debes suba siempre lo que decía la pregunta */
      if (moviendo) for (const id of Object.keys(aj)) { if (falta <= 0) break; if (id === p.acc) continue;
        const v = Math.min(falta, ((aj[id] || {})[k] || 0) - ((f.aj[id] || {})[k] || 0)); if (v <= 0) continue; falta -= v;
        tomar(v, (otra, q) => { if (id !== otra) l.push(acomodo(id, otra, nombre, q, fecha)); }); }
      const debe = tomar(falta, (id, q) => porGasto(q, (z, lig) => l.push({ ...acomodo(id, id, nombre, z, fecha), src:'repone', ...lig })));
      if (debe > 0) porGasto(debe, (z, lig) => l.push({ gastada:true, persona:nombre, v:z, ...lig })); /* se guarda como deuda en pausa */
    }
    return l; };
}
const acomodo = (de, a, persona, v, fecha, ts) => ({ id:uid(), type:'transferencia', amount:v, date:fecha || iso(new Date()), ts:ts || Date.now(), accountId:de, toAccountId:de, fund:a, de:persona, note:NOTA_ACOMODO, src:'dueno' });
/* para los botones que registran de una vez: el error sale como aviso */
function moverPlata(aplica, listo){ const e = conReglas(aplica, listo); if (e) toast(e, 6000, 'avisos'); }

/* ----- la pregunta: encima de la hoja que esté abierta, sin perder lo escrito ----- */
let DQ = null;
function duenoCerrar(){ const x = $('#dueno'); if (x) x.remove(); DQ = null; }
/* el botón atrás cierra solo la pregunta: la hoja de abajo sigue abierta con lo escrito */
window.addEventListener('popstate', e => {
  if (!DQ || NAVH.skip) return;
  e.stopImmediatePropagation(); const q = DQ; duenoCerrar(); q.cancelar();
  try { history.pushState({ cau:'dueno' }, ''); } catch (_) {} /* repone la entrada que gastó el atrás */
});
function duenoPreguntar(p, moviendo, acciones){
  duenoCerrar(); DQ = acciones;
  const b = balances(), aj = plataAjena(), quien = p.de.map(([k]) => nombreP(k)).join(' y ');
  const mias = S.accounts.filter(a => !a.hidden && esPropia(a) && a.id !== p.acc).map(a => [a.id, miaEn(a.id, b, aj)]).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]);
  const una = mias.filter(x => x[1] >= p.falta), ops = una.map(x => [[x[0], p.falta]]);
  /* si ninguna alcanza sola: entre varias, o lo que tengas y el resto queda como usado */
  if (!una.length && mias.length) { const l = []; let v = p.falta; for (const [id, x] of mias) { if (v <= 0) break; const q = Math.min(v, x); l.push([id, q]); v -= q; } ops.push(l); }
  const pone = ops.length ? ops[0].reduce((s, x) => s + x[1], 0) : 0, resto = p.falta - pone; acciones.ops = ops;
  /* corto: qué falta y los botones; cada botón dice en una línea qué pasa */
  const boton = (tono, attr, t, s) => '<button type="button" class="btn accent block dq" data-tono="' + tono + '" ' + attr + '><b>' + t + '</b><small>' + s + '</small></button>';
  const d = document.createElement('div'); d.id = 'dueno'; d.className = 'dueno'; d.dataset.tono = 'personas';
  d.innerHTML = '<div class="dueno-card" role="alertdialog" aria-labelledby="dq-t"><b id="dq-t">Te faltan ' + money(p.falta) + ' en ' + esc(accShort(p.acc)) + '</b>' +
    '<p class="insight">El resto ahí es de ' + esc(quien) + '.</p>' +
    ops.map((l, i) => boton('movs', 'data-dqc="' + i + '"', 'Usar mi plata de ' + l.map(([id]) => esc(accShort(id))).join(' y '),
      resto ? 'Pones ' + money(pone) + (moviendo ? ' y se mueven ' + money(resto) + ' de ' + esc(quien) : ' y le quedas debiendo ' + money(resto)) : 'La de ' + esc(quien) + ' queda completa')).join('') +
    (moviendo ? boton('movs', 'data-dqu', 'Mover la de ' + esc(quien), 'Sigue siendo suya en la otra cuenta') : boton('sale', 'data-dqu', 'Usar la de ' + esc(quien), 'Le quedas debiendo ' + money(p.falta))) +
    '<button type="button" class="btn ghost block" data-dqx>Cancelar</button></div>';
  document.body.appendChild(d);
}
document.addEventListener('click', e => {
  const el = e.target.closest('#dueno button'); if (!el || !DQ) return; e.stopPropagation();
  const q = DQ, d = el.dataset; duenoCerrar();
  if (d.dqc) return q.cambiar(q.ops[+d.dqc]);
  if (d.dqu !== undefined) return q.usar();
  q.cancelar();
}, true);

/* ----- Acomodar la plata: de quién es lo que hay en cada cuenta y pasarlo de una a otra -----
   Se acomoda la plata de una persona o la tuya ('_yo'). Cambiar de dueño la tuya es lo mismo visto al revés:
   la plata de otros de la cuenta de destino pasa a la de origen (acomodos de destino a origen). */
let AC = null;
const YO = '_yo';
function acomodarSheet(o){
  AC = { k:(o && o.k) || null, de:(o && o.de) || null, a:null, v:0, banco:false, nota:'' };
  acomodarDraw();
}
/* plata de otros en una cuenta, de la persona con más a la de menos */
const otrosEn = (id, aj) => Object.entries(aj[id] || {}).filter(([, x]) => x > 0).sort((x, y) => y[1] - x[1]);
function acomodarDraw(){
  const b = balances(), aj = plataAjena(), m = ajenaPersonas(), cuentas = S.accounts.filter(a => !a.hidden && esPropia(a));
  const gente = [...m].filter(([, p]) => sumaDe(p.acc) > 0);
  const quienes = [[YO, { nombre:'Mía' }]].concat(gente);
  if (!quienes.some(([k]) => k === AC.k)) AC.k = gente.length ? gente[0][0] : YO;
  const yo = AC.k === YO, p = yo ? null : m.get(AC.k);
  const enCuentas = yo ? cuentas.map(a => [a.id, miaEn(a.id, b, aj)]).filter(([, x]) => x > 0) : cuentas.filter(a => p.acc[a.id] > 0).map(a => [a.id, p.acc[a.id]]);
  const fuentes = (enCuentas.length > 1 ? [['_todas', enCuentas.reduce((s, [, x]) => s + x, 0)]] : []).concat(enCuentas);
  if (!fuentes.some(([id]) => id === AC.de)) AC.de = fuentes.length ? fuentes[0][0] : null;
  const todas = AC.de === '_todas'; if (todas) AC.banco = false;
  const tope = (fuentes.find(([id]) => id === AC.de) || [0, 0])[1], v = AC.v || tope, quien = yo ? 'tuya' : 'de ' + p.nombre;
  const chip = (attr, id, txt, on) => '<button type="button" class="chip" ' + attr + '="' + esc(id) + '" aria-pressed="' + on + '">' + txt + '</button>';
  /* en el destino se muestra lo que se va a cambiar: tu plata si acomodas la de otro, la de otros si acomodas la tuya */
  const enDestino = id => yo ? (AC.banco ? '' : ' · de otros ' + money(otrosEn(id, aj).reduce((s, [, x]) => s + x, 0))) : ' · tuyo ' + money(miaEn(id, b, aj));
  const tabla = cuentas.filter(a => (b[a.id] || 0) || aj[a.id]).map(a => '<div class="set"><div class="t"><b>' + esc(accShort(a.id)) + '</b><span class="quien"><em class="mio">Tuyo ' + money(miaEn(a.id, b, aj)) + '</em>' +
    Object.entries(aj[a.id] || {}).map(([k, x]) => '<em>' + esc(nombreP(k)) + ' ' + money(x) + '</em>').join('') + '</span></div><span class="num">' + money(b[a.id] || 0) + '</span></div>').join('');
  let h = '<div class="sheet-h"><b id="sheet-title">Acomodar la plata</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form acom">' +
    '<section class="card acom-t">' + tabla + '</section>' +
    '<div class="field"><span class="label">¿La plata de quién?</span><div class="chips">' + quienes.map(([k, x]) => chip('data-ack', k, esc(x.nombre), k === AC.k)).join('') + '</div></div>';
  if (!fuentes.length) h += '<p class="insight">' + (yo ? 'No tienes plata tuya en tus cuentas.' : 'No hay plata suya en tus cuentas.') + '</p></div>';
  else h += '<div class="field"><span class="label">Está en</span><div class="chips">' + fuentes.map(([id, x]) => chip('data-acde', id, (id === '_todas' ? 'Toda junta' : esc(accShort(id))) + ' · ' + money(x), id === AC.de)).join('') + '</div></div>' +
    '<div class="field"><span class="label">Que quede en</span><div class="chips">' + cuentas.filter(a => a.id !== AC.de).map(a => chip('data-aca', a.id, esc(accShort(a.id)) + enDestino(a.id), a.id === AC.a)).join('') + '</div></div>' +
    (todas ? '<p class="note">Junta en la cuenta que elijas toda la plata ' + esc(quien) + '. ' + (yo ? 'La plata de otros de esa cuenta pasa a las otras.' : 'Tu plata de esa cuenta pasa a las otras.') + '</p>' :
      '<div class="field"><label class="label" for="ac-amt">Valor</label><div class="amount ac-amt"><span>$</span><input id="ac-amt" inputmode="numeric" class="num" value="' + nf.format(v) + '"></div></div>') +
    (todas ? '' : '<div class="field"><div class="seg" role="group" aria-label="Cómo"><button type="button" data-acb="0" aria-pressed="' + !AC.banco + '">Solo cambiar de dueño</button><button type="button" data-acb="1" aria-pressed="' + AC.banco + '">La paso en el banco</button></div>' +
      '<span class="tile-s">' + (AC.banco ? 'Registra la transferencia: cambian los saldos y la plata se va ' + (yo ? 'como tuya.' : 'con ' + esc(p.nombre) + ' como dueña.') : 'Los saldos no cambian. ' + (yo ? 'La plata de otros de la cuenta de destino pasa a la cuenta de origen.' : 'Tu plata de la cuenta de destino pasa a la cuenta de origen.')) + '</span></div>') +
    (AC.banco ? notaPersonaCampo('ac-note', 'mover', yo ? '' : p.nombre, AC.nota) : '') +
    '<div class="err" id="ac-err"></div><button class="btn accent block" type="button" data-acgo>Acomodar</button></div>';
  if ($('#sheet').hidden) openSheet(h, 'cuentas'); else { const sc = $('#sheet').scrollTop; hojaTono('cuentas').innerHTML = '<div class="grab"></div>' + h; $('#sheet').scrollTop = sc; }
}
/* tu plata de 'de' pasa a 'a': la plata de otros que hay en 'a' pasa a 'de', de la persona con más a la de menos */
function cambiarMia(de, a, v, aj, ts){
  const l = []; let resta = v;
  for (const [k, x] of otrosEn(a, aj)) { if (resta <= 0) break; const q = Math.min(resta, x); l.push(acomodo(a, de, nombreP(k), q, null, ts + l.length)); resta -= q; }
  return l;
}
function acomodarGuardar(){
  const err = m => { $('#ac-err').textContent = m; };
  const b = balances(), aj = plataAjena(), yo = AC.k === YO, p = yo ? null : ajenaPersonas().get(AC.k), nombre = yo ? 'tu plata' : 'la plata de ' + p.nombre;
  const fin = (msg) => { sortTx(S); save(); AC = null; render(); toast(msg, 0, 'movs'); acomodarSheet(yo ? { k:YO } : null); };
  if (!AC.a) return err('Elige dónde quieres que quede.');
  const dest = AC.a;
  if (AC.de === '_todas') {
    const l = yo ? S.accounts.filter(a => esPropia(a) && a.id !== dest).map(a => [a.id, miaEn(a.id, b, aj)]).filter(([, x]) => x > 0)
      : Object.entries(p.acc).filter(([id, x]) => id !== dest && x > 0 && esPropia(accById(id)));
    const total = l.reduce((s, [, x]) => s + x, 0), cabe = yo ? otrosEn(dest, aj).reduce((s, [, x]) => s + x, 0) : miaEn(dest, b, aj);
    if (!total) return err('Toda ' + nombre + ' ya está en ' + accShort(dest) + '.');
    if (total > cabe) return err(yo ? 'En ' + accShort(dest) + ' hay ' + money(Math.max(0, cabe)) + ' de otros para cambiar: no alcanza para juntar ahí ' + money(total) + ' tuyos.'
      : 'En ' + accShort(dest) + ' tienes ' + money(Math.max(0, cabe)) + ' tuyos: no alcanza para juntar ahí ' + money(total) + ' de ' + p.nombre + '.');
    const ahora = Date.now(); let aj2 = aj;
    for (const [id, x] of l) { const nuevos = yo ? cambiarMia(id, dest, x, aj2, ahora + S.transactions.length) : [acomodo(id, dest, p.nombre, x, null, ahora + S.transactions.length)];
      S.transactions.push(...nuevos); if (yo) aj2 = plataAjena(); }
    return fin('Toda ' + nombre + ' quedó en ' + accShort(dest));
  }
  const v = leerPesos($('#ac-amt').value), tope = yo ? miaEn(AC.de, b, aj) : p.acc[AC.de] || 0;
  if (!v) return err('Escribe el valor.');
  if (v > tope) return err('Ahí solo hay ' + money(tope) + (yo ? ' tuyos.' : ' de ' + p.nombre + '.'));
  const listo = () => fin(money(v) + (yo ? ' tuyos quedan' : ' de ' + p.nombre + ' quedan') + ' en ' + accShort(dest));
  if (AC.banco) {
    const nota = notaPersonaLeer('ac-note'); if (!nota) return err('Escribe el comentario.');
    const e = conReglas(() => { S.transactions.push({ id:uid(), type:'transferencia', amount:v, date:iso(new Date()), ts:Date.now(), accountId:AC.de, toAccountId:dest, note:nota, ...(yo ? {} : { de:p.nombre }) }); }, listo, { libres:yo ? [] : [AC.k] });
    if (e) err(e); return;
  }
  if (yo) {
    const hay = otrosEn(dest, aj).reduce((s, [, x]) => s + x, 0);
    if (v > hay) return err('En ' + accShort(dest) + ' hay ' + money(hay) + ' de otros para cambiar: no alcanza para ' + money(v) + '. Baja el valor o usa "La paso en el banco".');
    S.transactions.push(...cambiarMia(AC.de, dest, v, aj, Date.now())); return listo();
  }
  const libre = miaEn(dest, b, aj);
  if (v > libre) return err('En ' + accShort(dest) + ' tienes ' + money(Math.max(0, libre)) + ' tuyos: no alcanza para cambiar ' + money(v) + '. Baja el valor o usa "La paso en el banco".');
  S.transactions.push(acomodo(AC.de, dest, p.nombre, v));
  listo();
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.acomodar !== undefined) { e.stopPropagation(); const [k, de] = d.acomodar.split('|'); return acomodarSheet({ k, de }); }
  if (!AC || !el.closest('.acom')) return;
  e.stopPropagation();
  AC.v = $('#ac-amt') ? leerPesos($('#ac-amt').value) : 0; AC.nota = ($('#ac-note') || {}).value || AC.nota;
  if (d.ack) { AC.k = d.ack; AC.de = null; AC.v = 0; }
  else if (d.acde) { AC.de = d.acde; AC.v = 0; if (AC.a === AC.de) AC.a = null; }
  else if (d.aca) AC.a = d.aca;
  else if (d.acb) AC.banco = d.acb === '1';
  else if (d.acgo !== undefined) return acomodarGuardar();
  else return;
  acomodarDraw();
}, true);
document.addEventListener('input', e => { if (e.target.id === 'ac-amt') pesosCampo(e.target); });
