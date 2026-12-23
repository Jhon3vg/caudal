/* De quién es la plata al sacarla, y cómo acomodarla entre cuentas.
   Dos reglas en todo lo que se registra con un botón:
     1. No se puede sacar de una cuenta más de lo que tiene.
     2. Primero se gasta lo tuyo. Si no alcanza, Caudal pregunta: cambiar de dueño (usas tu plata de otra cuenta)
        o usar la plata de la otra persona a sabiendas.
   Acomodar no mueve plata en el banco: es un movimiento oculto src 'dueno' de una cuenta a ella misma (el saldo no cambia),
   con de = persona y fund = la cuenta donde queda su plata. 'repone' repone con tu plata lo que usaste de la suya. */
const esPropia = a => !!a && !esDeuda(a) && !isCard(a);
function plataAjena(){ const r = {}; for (const [k, p] of ajenaPersonas()) for (const id in p.acc) if (p.acc[id] > 0) (r[id] = r[id] || {})[k] = p.acc[id]; return r; }
const sumaDe = o => Object.values(o || {}).reduce((s, v) => s + v, 0);
const nombreP = k => { const p = ajenaPersonas().get(k); return p ? p.nombre : k; };
const miaEn = (id, b, aj) => (b[id] || 0) - sumaDe(aj[id]);

const fotoEstado = () => ({ tx:JSON.stringify(S.transactions), acc:S.accounts.slice(), inbox:(S.inbox || []).slice(), bal:balances(), aj:plataAjena() });
function volver(f){ DCACHE = null; S.transactions = JSON.parse(f.tx); S.accounts = f.acc.slice(); S.inbox = f.inbox.slice(); }
/* qué tiene de malo lo que se acaba de aplicar frente a la foto de antes; libres: personas cuya plata sí se puede sacar (se la estás devolviendo) */
function problema(f, libres){
  const b = balances(), propias = S.accounts.filter(esPropia);
  for (const a of propias) { const antes = f.bal[a.id] || 0, ahora = b[a.id] || 0; if (ahora < 0 && ahora < antes) return { tipo:'fondos', acc:a.id, hay:Math.max(0, antes), saca:antes - ahora }; }
  for (const a of propias) {
    const baja = (f.bal[a.id] || 0) - (b[a.id] || 0); if (baja <= 0) continue;
    const de = f.aj[a.id] || {}, libre = (f.bal[a.id] || 0) - sumaDe(de) + (libres || []).reduce((s, k) => s + (de[k] || 0), 0), falta = baja - libre;
    if (falta > 0) return { tipo:'ajena', acc:a.id, falta, tuyo:Math.max(0, libre), de:Object.entries(de).filter(([k]) => !(libres || []).includes(k)).sort((x, y) => y[1] - x[1]) };
  }
  return null;
}
const sinFondosTxt = p => 'En ' + accShort(p.acc) + ' solo hay ' + money(p.hay) + ' y esto saca ' + money(p.saca) + '. Esa plata no existe: baja el valor, usa otra cuenta o registra primero la plata que falta.';

/* aplica(): hace los cambios sin guardar y devuelve { err } o lo que necesite listo(r), que guarda y dibuja.
   Devuelve el texto del error, o '' si quedó guardado o si está esperando que la persona decida. */
function conReglas(aplica, listo, o){
  o = o || {};
  const inicio = fotoEstado(), cambios = [];
  const intento = permitidas => {
    const antes = fotoEstado(), r = aplica();
    if (r && r.err) { volver(inicio); return r.err; }
    const p = problema(antes, (o.libres || []));
    if (p && p.tipo === 'fondos') { volver(inicio); return sinFondosTxt(p); }
    if (p && !permitidas.includes(p.acc)) {
      const nuevos = S.transactions.filter(x => x.src !== 'dueno' && !inicio.tx.includes('"id":' + JSON.stringify(x.id)));
      const moviendo = nuevos.some(x => x.type === 'transferencia' && x.accountId === p.acc && esPropia(accById(x.toAccountId)));
      const fecha = (nuevos[0] || {}).date || o.fecha || iso(new Date()), ts = Math.min(...nuevos.map(x => x.ts || Infinity), o.ts || Infinity, Date.now()) - 1, liga = o.id || (nuevos[0] || {}).id;
      volver(antes);
      duenoPreguntar(p, moviendo, {
        cambiar:otra => { let resta = p.falta;
          for (const [k, v] of p.de) { const q = Math.min(v, resta); if (q <= 0) break; resta -= q; const c = acomodo(p.acc, otra, nombreP(k), q, fecha, ts - cambios.length, liga); cambios.push(c); S.transactions.push(c); }
          const e = intento(permitidas); if (e) toast(e, 6000); },
        usar:() => { const e = intento(permitidas.concat(p.acc)); if (e) toast(e, 6000); },
        cancelar:() => volver(inicio)
      });
      return '';
    }
    listo(r); return '';
  };
  return intento([]);
}
const acomodo = (de, a, persona, v, fecha, ts, liga) => ({ id:uid(), type:'transferencia', amount:v, date:fecha || iso(new Date()), ts:ts || Date.now(), accountId:de, toAccountId:de, fund:a, persona, de:persona, note:'Acomodo de plata', src:'dueno', ...(liga ? { auto:liga } : {}) });

/* para los botones que registran de una vez: el error sale como aviso */
function moverPlata(aplica, listo){ const e = conReglas(aplica, listo); if (e) toast(e, 6000); }

/* ----- la pregunta: encima de la hoja que esté abierta, sin perder lo escrito ----- */
let DQ = null;
function duenoCerrar(){ const x = $('#dueno'); if (x) x.remove(); DQ = null; }
window.addEventListener('popstate', duenoCerrar); /* el botón atrás también cierra la pregunta */
function duenoPreguntar(p, moviendo, acciones){
  duenoCerrar(); DQ = acciones;
  const b = balances(), aj = plataAjena(), quien = p.de.map(([k]) => nombreP(k)).join(' y ');
  const otras = S.accounts.filter(a => !a.hidden && esPropia(a) && a.id !== p.acc && miaEn(a.id, b, aj) >= p.falta).sort((x, y) => miaEn(y.id, b, aj) - miaEn(x.id, b, aj));
  const d = document.createElement('div'); d.id = 'dueno'; d.className = 'dueno';
  d.innerHTML = '<div class="dueno-card" role="alertdialog" aria-labelledby="dq-t"><b id="dq-t">Ahí hay plata de ' + esc(quien) + '</b>' +
    '<p class="insight">En ' + esc(accShort(p.acc)) + ' tienes <b>' + money(p.tuyo) + '</b> tuyos. Faltan <b>' + money(p.falta) + '</b> que son de ' + esc(quien) + '.</p>' +
    '<span class="label">Usar mi plata</span>' + (otras.length ? '<p class="note" style="padding:0;margin:0">La de aquí pasa a ser tuya y la misma cantidad de tu plata en la cuenta que elijas pasa a ser de ' + esc(quien) + '. No se mueve nada en el banco.</p>' +
      otras.map(a => '<button type="button" class="btn accent block" data-dqc="' + esc(a.id) + '">Cambiar con ' + esc(accShort(a.id)) + ' · tienes ' + money(miaEn(a.id, b, aj)) + '</button>').join('')
      : '<p class="note" style="padding:0;margin:0">Ninguna otra cuenta tiene ' + money(p.falta) + ' tuyos para cambiar.</p>') +
    '<button type="button" class="btn ghost block" data-dqu>' + (moviendo ? 'Mover también la plata de ' + esc(quien) : 'Usar la plata de ' + esc(quien)) + '</button>' +
    '<p class="note" style="padding:0;margin:-4px 0 0">' + (moviendo ? 'Sigue siendo suya, ahora en la cuenta de destino.' : 'Queda registrado en Personas que la usaste y se la debes.') + '</p>' +
    '<button type="button" class="pill" data-dqx>Cancelar</button></div>';
  document.body.appendChild(d);
}
document.addEventListener('click', e => {
  const el = e.target.closest('#dueno button'); if (!el || !DQ) return; e.stopPropagation();
  const q = DQ, d = el.dataset; duenoCerrar();
  if (d.dqc) return q.cambiar(d.dqc);
  if (d.dqu !== undefined) return q.usar();
  q.cancelar();
}, true);

/* ----- Acomodar la plata: de quién es lo que hay en cada cuenta y pasarlo de una a otra ----- */
let AC = null;
function acomodarSheet(o){
  AC = { k:(o && o.k) || null, de:(o && o.de) || null, a:null, v:0, banco:false, nota:'' };
  acomodarDraw();
}
function acomodarDraw(){
  const b = balances(), aj = plataAjena(), m = ajenaPersonas(), cuentas = S.accounts.filter(a => !a.hidden && esPropia(a));
  const gente = [...m].filter(([, p]) => sumaDe(p.acc) > 0 || p.usado > 0);
  if (!gente.some(([k]) => k === AC.k)) AC.k = gente.length ? gente[0][0] : null;
  const p = m.get(AC.k);
  const fuentes = p ? cuentas.filter(a => p.acc[a.id] > 0).map(a => [a.id, p.acc[a.id]]).concat(p.usado > 0 ? [['_usado', p.usado]] : []) : [];
  if (!fuentes.some(([id]) => id === AC.de)) AC.de = fuentes.length ? fuentes[0][0] : null;
  if (AC.de === '_usado') AC.banco = false;
  const tope = (fuentes.find(([id]) => id === AC.de) || [0, 0])[1], v = AC.v || tope;
  const chip = (attr, id, txt, on) => '<button type="button" class="chip" ' + attr + '="' + esc(id) + '" aria-pressed="' + on + '">' + txt + '</button>';
  const tabla = cuentas.filter(a => (b[a.id] || 0) || aj[a.id]).map(a => '<div class="set"><div class="t"><b>' + esc(accShort(a.id)) + '</b><span class="quien"><em class="mio">Tuyo ' + money(miaEn(a.id, b, aj)) + '</em>' +
    Object.entries(aj[a.id] || {}).map(([k, x]) => '<em>' + esc(nombreP(k)) + ' ' + money(x) + '</em>').join('') + '</span></div><span class="num">' + money(b[a.id] || 0) + '</span></div>').join('');
  let h = '<div class="sheet-h"><b id="sheet-title">Acomodar la plata</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form acom">' +
    '<section class="card" style="padding:4px 16px">' + tabla + '</section>';
  if (!p) h += '<p class="insight">No hay plata de otras personas en tus cuentas.</p></div>';
  else h += '<div class="field"><span class="label">¿La plata de quién?</span><div class="chips">' + gente.map(([k, x]) => chip('data-ack', k, esc(x.nombre), k === AC.k)).join('') + '</div></div>' +
    '<div class="field"><span class="label">Está en</span><div class="chips">' + fuentes.map(([id, x]) => chip('data-acde', id, (id === '_usado' ? 'La usé, por reponer' : esc(accShort(id))) + ' · ' + money(x), id === AC.de)).join('') + '</div></div>' +
    '<div class="field"><span class="label">Que quede en</span><div class="chips">' + cuentas.filter(a => a.id !== AC.de).map(a => chip('data-aca', a.id, esc(accShort(a.id)) + ' · tuyo ' + money(miaEn(a.id, b, aj)), a.id === AC.a)).join('') + '</div></div>' +
    '<div class="field"><label class="label" for="ac-amt">Valor</label><div class="amount" style="padding:10px 16px"><span>$</span><input id="ac-amt" inputmode="numeric" class="num" value="' + nf.format(v) + '" style="font-size:28px"></div></div>' +
    (AC.de === '_usado' ? '' : '<div class="field"><div class="seg" role="group" aria-label="Cómo"><button type="button" data-acb="0" aria-pressed="' + !AC.banco + '">Solo cambiar de dueño</button><button type="button" data-acb="1" aria-pressed="' + AC.banco + '">La paso en el banco</button></div>' +
      '<span class="tile-s">' + (AC.banco ? 'Registra la transferencia: cambian los saldos y la plata se va con ' + esc(p.nombre) + ' como dueña.' : 'Los saldos no cambian. Tu plata de la cuenta de destino pasa a la cuenta de origen.') + '</span></div>') +
    (AC.banco ? notaPersonaCampo('ac-note', 'mover', p.nombre, AC.nota) : '') +
    '<div class="err" id="ac-err"></div><button class="btn accent block" type="button" data-acgo>Acomodar</button></div>';
  if ($('#sheet').hidden) openSheet(h); else { const sc = $('#sheet').scrollTop; $('#sheet').innerHTML = '<div class="grab"></div>' + h; $('#sheet').scrollTop = sc; }
}
function acomodarGuardar(){
  const err = m => { $('#ac-err').textContent = m; };
  const b = balances(), aj = plataAjena(), p = ajenaPersonas().get(AC.k), v = leerPesos($('#ac-amt').value);
  const tope = AC.de === '_usado' ? p.usado : p.acc[AC.de] || 0;
  if (!v) return err('Escribe el valor.');
  if (v > tope) return err('Ahí solo hay ' + money(tope) + ' de ' + p.nombre + '.');
  if (!AC.a) return err('Elige dónde quieres que quede.');
  const listo = () => { sortTx(S); save(); AC = null; render(); toast(money(v) + ' de ' + p.nombre + ' quedan en ' + accShort(acc)); acomodarSheet(); }, acc = AC.a;
  if (AC.banco) {
    const nota = notaPersonaLeer('ac-note'); if (!nota) return err('Escribe el comentario.');
    const e = conReglas(() => { S.transactions.push({ id:uid(), type:'transferencia', amount:v, date:iso(new Date()), ts:Date.now(), accountId:AC.de, toAccountId:acc, note:nota, de:p.nombre }); }, listo, { libres:[AC.k] });
    if (e) err(e); return;
  }
  const libre = miaEn(acc, b, aj);
  if (v > libre) return err('En ' + accShort(acc) + ' tienes ' + money(Math.max(0, libre)) + ' tuyos: no alcanza para cambiar ' + money(v) + '. Baja el valor o usa "La paso en el banco".');
  S.transactions.push(AC.de === '_usado' ? { ...acomodo(acc, acc, p.nombre, v), src:'repone' } : acomodo(AC.de, acc, p.nombre, v));
  listo();
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.acomodar !== undefined) { e.stopPropagation(); const [k, de] = d.acomodar.split('|'); return acomodarSheet({ k, de }); }
  if (d.undueno) { e.stopPropagation(); if (el.dataset.arm !== '1') { el.dataset.arm = '1'; el.textContent = '¿Deshacer?'; return; }
    const t = S.transactions.find(x => x.id === d.undueno); if (!t) return; S.transactions = S.transactions.filter(x => x !== t); save(); render(); personaSheet(normP(t.de)); return toast('Acomodo deshecho'); }
  if (!AC || !el.closest('.acom')) return;
  e.stopPropagation();
  AC.v = leerPesos(($('#ac-amt') || {}).value); AC.nota = ($('#ac-note') || {}).value || AC.nota;
  if (d.ack) { AC.k = d.ack; AC.de = null; AC.v = 0; }
  else if (d.acde) { AC.de = d.acde; AC.v = 0; if (AC.a === AC.de) AC.a = null; }
  else if (d.aca) AC.a = d.aca;
  else if (d.acb) AC.banco = d.acb === '1';
  else if (d.acgo !== undefined) return acomodarGuardar();
  else return;
  acomodarDraw();
}, true);
document.addEventListener('input', e => { if (e.target.id === 'ac-amt') pesosCampo(e.target); });
