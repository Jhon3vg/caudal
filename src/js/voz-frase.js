/* Entender una frase dicha o escrita: gastos, ingresos y transferencias entre tus cuentas, sin internet.
   (Lo de personas está en voz-personas.js.) Orden por cada parte de la frase:
   1. Si dices el tipo ("gasto…", "ingreso…", "transferencia…"), ese manda: nunca se convierte en algo de una persona.
   2. Transferencia: dos cuentas tuyas, o un verbo de mover plata (pasé, retiré, consigné, ahorré…) con una cuenta tuya.
   3. Persona (personaDeParte).  4. Lo demás: ingreso si lo dice el verbo o tu historial; si no, gasto.
   El comentario es el que ya usas para eso (notaDeSiempre) o, si es nuevo, lo que dijiste con mayúscula inicial y en los nombres. */
const MESES_V = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const FECHA_V = new RegExp('\\b\\d{1,2}[\\/-]\\d{1,2}(?:[\\/-]\\d{2,4})?\\b|\\b(?:el\\s+)?(\\d{1,2}|[a-z]+)\\s+de\\s+(' + MESES_V.join('|') + ')\\b|\\bhace\\s+(\\d{1,2}|[a-z]+)\\s+dias?\\b|\\ba\\s+las\\s+\\d{1,2}(?::\\d{2})?\\b', 'g');
const plano = s => sinTilde(String(s)).toLowerCase();
const numDe = w => /^\d+$/.test(w) ? +w : Object.prototype.hasOwnProperty.call(NUM_DICHO, w) ? NUM_DICHO[w] : 0;
/* tapa un trozo sin mover las posiciones; # corta la frase (ver conceptoLimpio) */
const tapar = (s, i, len) => s.slice(0, i) + '#'.padEnd(len) + s.slice(i + len);
function sinFechas(p){
  let r = p; const n = plano(p); let m; FECHA_V.lastIndex = 0;
  while ((m = FECHA_V.exec(n))) { if ((m[1] && !numDe(m[1])) || (m[3] && !numDe(m[3]))) continue; r = tapar(r, m.index, m[0].length); }
  return r;
}
/* "15 de diciembre", "hace tres días", "anoche"; null si no dice ninguna de esas */
function fechaDicha(text){
  const n = plano(text), d = new Date(); d.setHours(12, 0, 0, 0); let m;
  if ((m = /\bhace\s+(\d{1,2}|[a-z]+)\s+dias?\b/.exec(n)) && numDe(m[1])) { d.setDate(d.getDate() - numDe(m[1])); return iso(d); }
  if ((m = new RegExp('\\b(\\d{1,2}|[a-z]+)\\s+de\\s+(' + MESES_V.join('|') + ')\\b').exec(n)) && numDe(m[1]) && numDe(m[1]) < 32) { const x = new Date(d.getFullYear(), MESES_V.indexOf(m[2]), numDe(m[1]), 12); if (x > d) x.setFullYear(x.getFullYear() - 1); return iso(x); }
  if (/\banoche\b/.test(n)) { d.setDate(d.getDate() - 1); return iso(d); }
  return null;
}
const DICE_FECHA = /\b(hoy|ayer|anteayer|antier|anoche|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/;
const diceFecha = p => DICE_FECHA.test(plano(p)) || sinFechas(p) !== p;
/* el valor de una parte: el que lleva mil, millón o $; si no, el último. Nunca el número de una fecha ni el de "D1" */
function montoEn(p){
  const s = sinFechas(p).replace(/(?<![\p{L}\d])\p{L}+\d+\b/gu, x => /^cop/i.test(x) ? x : ' '.repeat(x.length));
  const l = amountsIn(s).filter(a => a.v > 0); if (!l.length) return null;
  const con = l.filter(a => a.unit || a.money), gr = l.filter(a => a.v >= 1000), a = (con.length ? con : gr.length ? gr : l).slice(-1)[0];
  return { v:!a.unit && !a.money && a.v < 1000 ? a.v * 1000 : a.v, i:a.i, len:a.len };
}
/* separa la frase en movimientos: cada parte termina con su valor; lo que no trae valor se queda con su vecino. Dictando no hay comas, así que
   también se corta donde empieza otro valor ("almuerzo 20 mil taxi 10 mil") o donde se dice qué pasó ("… me dejó mamá 50 mil") */
const VALE = a => a.v > 0 && (a.unit || a.money || a.v >= 1000), DE_COMPLEMENTO = /^\s*(?:en|de|del|desde|con|a|al|para|por|hacia|hoy|ayer|anoche|anteayer|antier|el)\b/;
const QUE_PASO = /\b(?:gaste|compre|pague|recibi|cobre|vendi|gane|transferi|pase|retire|consigne|deposite|ahorre|(?:le|les)\s+(?:debo|preste|pague|devolvi|abone)|preste|aparte|me\s+(?:dejo|dejaron|dio|dieron|entrego|entregaron|presto|prestaron|pago|pagaron|abono|abonaron|devolvio|devolvieron|consigno|consignaron|transfirio|transfirieron|paso|pasaron|mando|mandaron|envio|enviaron|giro|giraron|llego|llegaron|entro|entraron|regalo|regalaron)|gastos?|ingresos?|transferencias?)\b/g;
function valoresEn(p){ const s = sinFechas(p).replace(/(?<![\p{L}\d])\p{L}+\d+\b/gu, x => /^cop/i.test(x) ? x : ' '.repeat(x.length)); return amountsIn(s).filter(VALE).sort((a, b) => a.i - b.i); }
/* corta un trozo que trae varios valores */
function porValores(x){
  const l = valoresEn(x); if (l.length < 2) return [x];
  const n = plano(x), primero = !conceptoSuelto(x.slice(0, l[0].i)), out = []; let ini = 0;
  for (let k = 0; k < l.length - 1; k++) { const a = l[k].i + l[k].len, b = l[k + 1].i, medio = n.slice(a, b); let c = -1;
    if (/^\s*(?:de|del)\b.*\bde\s*\$?$/.test(medio) || /\b(?:eran|era|son|es)\s*\$?$/.test(medio)) continue; /* "50 mil de una deuda de 200 mil" es uno solo */
    const v = [...medio.matchAll(QUE_PASO)].filter(m => !/\b(?:de|del|el|la|un|mi)\s+$/.test(medio.slice(0, m.index)))[0];
    if (v) { const q = nombreAntes(x, a + v.index), w = q && plano(x.slice(a, a + v.index)).lastIndexOf(plano(q)); c = a + (q && w >= 0 ? w : v.index); } /* "… y mamá me dejó": el nombre va con lo que hizo */
    else if (primero) c = b;
    else { const cs = cuentasEn(x.slice(a, b)); let f = 0; /* lo que sigue pegado al valor ("en Nequi", "ayer") es suyo; lo demás ya es otro */
      for (const z of cs) if (/^\s*(?:(?:en|de|desde|con|a|al|la|el|mi|cuenta)\s+)*$/.test(medio.slice(f, z.i)) && /\S/.test(medio.slice(f, z.i))) f = z.i + z.len;
      const h = /^\s*(?:hoy|ayer|anoche|anteayer|antier)\b/.exec(medio.slice(f)); if (h) f += h[0].length;
      c = !f && DE_COMPLEMENTO.test(medio) ? b : a + f; }
    out.push(x.slice(ini, c)); ini = c; }
  out.push(x.slice(ini)); return out.map(y => y.replace(/^[\s,]+|[\s,]+$/g, '').replace(/^(?:y|e)\s+|\s+(?:y|e)$/gi, '')).filter(Boolean);
}
/* si un trozo dice algo más que verbos, nexos y cuentas */
const conceptoSuelto = t => { let s = t; for (const c of cuentasEn(t)) s = tapar(s, c.i, c.len); return (s.match(/[\p{L}]+/gu) || []).some(w => { const k = plano(w); return !VF_RUIDO.has(k) && !PV_UNE.has(k) && !PV_VERBOS.has(k); }); };
function partesDe(text){
  const t = String(text).normalize('NFC').replace(/\n+/g, ' , ').split(/(\s*(?:(?<!\d),|,(?!\d)|;|\+|\.\s|\s(?:y|e|además|ademas|luego|también|tambien|después|despues)\s)\s*)/i), out = []; let suelto = [];
  const pega = () => { out[out.length - 1] += suelto.join(''); suelto = []; };
  for (let k = 0; k < t.length; k += 2) for (const x of porValores(t[k].trim())) { if (!x) continue;
    const u = k && /^\s*[ye]\s*$/i.test(t[k - 1]) ? ' ' + t[k - 1].trim() + ' ' : ' ';
    if (!out.length) { out.push(x); continue; }
    if (!montoEn(out[out.length - 1])) { out[out.length - 1] += u + x; continue; }
    const m = montoEn(x); if (!m) { suelto.push(u + x); continue; }
    /* "taxi 10 mil, mercado, 50 mil": lo que quedó suelto es de este valor si el valor llega solo */
    if (suelto.length && !conceptoSuelto(x) && !tipoDicho(x)) { while (suelto.length && DE_COMPLEMENTO.test(plano(suelto[0]))) out[out.length - 1] += suelto.shift(); out.push((suelto.join('').trim().replace(/^[ye]\s+/i, '') + ' ' + x).trim()); suelto = []; }
    else { const q = suelto[suelto.length - 1]; /* "…20 mil, queso y jamón 30 mil": va con lo que sigue */
      if (q && u !== ' ' && !/^ [ye] /i.test(q) && !DE_COMPLEMENTO.test(plano(q)) && m.i > 0) { suelto.pop(); pega(); out.push(q.trim() + u + x); } else { pega(); out.push(x); } } }
  pega(); return seguidas(out);
}
/* "me dejó mamá 50 mil en Nequi y 30 mil en Lulo", "gasté 20 mil en almuerzo y 10 mil en taxi", "pasé 50 mil de Nequi a Lulo y 20 mil a efectivo":
   la parte que empieza por el valor y no dice qué pasó sigue a la anterior. Se le pone lo que le falta, con las palabras que ya dijo */
function seguidas(l){
  for (let k = 1; k < l.length; k++) { const p = l[k], a = l[k - 1], n = plano(p), na = plano(a), m = montoEn(p);
    if (!m || conceptoSuelto(p.slice(0, m.i)) || tipoDicho(p) || PERSONA_V.test(n) || ENTRA_V.test(n) || MUEVE_V.test(n)) continue;
    const cs = cuentasEn(p), propio = p.replace(/^\s*(?:y|e|otros?|otras?|más|mas)\s+/i, ''), v = PERSONA_V.exec(na), ma = montoEn(a);
    if (v && tipoDicho(a) !== 'gasto') { /* con una persona: el nombre puede venir en cualquiera de las dos */
      const q = personaDicha(a) || nombreAntes(a, v.index) || nombreTras(a, v.index + v[0].length) || (/^(?:le|les|debo|preste|devolvi|adeudo)/.test(v[0]) && (/\ba\s+(?!\d)/.exec(na) ? nombreTras(a, /\ba\s+(?!\d)/.exec(na).index + 2) : '')) || '', q2 = personaDicha(p);
      if (!q && q2) { l[k - 1] = a + ' de ' + q2; }
      const quien = q2 || q; if (!quien) { l[k] = v[0] + ' ' + propio; continue; }
      const c = conceptoLimpio(p, ''), dicho = c && !vfPal(c).every(w => vfPal(quien).includes(w)), nota = dicho || cs.length === 0 ? '' : conceptoDicho(a, quien, (cuentasEn(a)[0] || {}).id);
      l[k] = (/^me\b/.test(v[0]) ? quien + ' ' + v[0] : v[0] + ' a ' + quien) + ' ' + propio + (nota ? ' de ' + nota : '') + (cs.length ? '' : ctaTxt(a)); continue; }
    const tr = transferenciaDe(a);
    if (tr) { const de = cs.some(c => c.rol === 'de'), aa = cs.some(c => c.rol !== 'de'); if (!cs.length) continue;
      l[k] = 'transferencia ' + propio + (!de && tr.accountId ? ' desde ' + accById(tr.accountId).name : '') + (!aa && tr.toAccountId ? ' a ' + accById(tr.toAccountId).name : ''); continue; }
    const tipo = tipoDicho(a) || (ENTRA_V.test(na) ? 'ingreso' : null); if (tipo && tipo !== 'transferencia') l[k] = tipo + ' ' + propio + (conceptoLimpio(p, tipo) ? '' : ' de ' + conceptoLimpio(a, tipo)); }
  return l;
}
/* la cuenta que se dijo antes, para repetirla */
const ctaTxt = a => { const c = cuentasEn(a)[0]; return c ? ' en ' + accById(c.id).name : ''; };

/* ----- qué tipo dijo ----- */
const VF_INICIO = /^(?:(?:registra(?:r|me|re)?|registre|anota(?:r|me)?|agrega(?:r|me)?|apunta(?:r|me)?|pon(?:er|me)?|guarda(?:r|me)?|crea(?:r|me)?|haz(?:me)?|hacer|quiero|necesito|por favor|nuev[oa]|un|una|otr[oa]|hoy|ayer|anoche|anteayer|antier|tuve|hice|fue|como|el|la)\s+)*/;
/* con quién: verbos que hablan de plata con otra persona */
const PERSONA_V = /\b(debo|debiendo(?:le)?|adeudo|preste|aparte|separe|reserve|les? (?:devolvi|pague|abone|transferi|consigne|envie|pase|mande|di)|devolvi|me (?:dejo|dejaron|dio|entrego|presto|prestaron|pago|pagaron|abono|devolvio|consigno|transfirio|paso|mando|envio|giro))\b/;
/* el tipo dicho con todas las letras: 'gasto' | 'ingreso' | 'transferencia' | null */
function tipoDicho(p){
  const n = plano(p).trim(), r = n.replace(VF_INICIO, ''), m = /^(gastos?|egresos?|ingresos?|transferencias?|traslados?)\b/.exec(r);
  const de = w => /^(gasto|egreso)/.test(w) ? 'gasto' : /^ingreso/.test(w) ? 'ingreso' : 'transferencia';
  if (m) return de(m[1]);
  if (/\b(gaste|gastamos|compre|compramos|me costo|costo|costaron)\b/.test(n)) return 'gasto';
  const x = /\b(gasto|egreso|ingreso|transferencia)\b/.exec(n); return x && !PERSONA_V.test(n) ? de(x[1]) : null;
}
const ENTRA_V = /\b(recibi|cobre|gane|vendi|me (?:pagaron|pago|consignaron|consigno|transfirieron|transfirio|enviaron|envio|mandaron|mando|giraron|giro|pasaron|paso|dieron|dio|regalaron|regalo|devolvieron|devolvio|reembolsaron|ingresaron|llego|llegaron|entro|entraron|abonaron|abono)|ingresaron|ingrese|salario|sueldo|nomina|quincena|reembolso)\b|(?<!\b(?:mi|una|su|la) )\bprima\b/;

/* ----- cuentas nombradas, aunque el dictado las escriba distinto ("neki", "wala", "davi plata") ----- */
const fon = w => plano(w).replace(/[^a-z0-9]/g, '').replace(/^(?:hu|gu|w)(?=[aeio])/, 'u').replace(/h/g, '').replace(/qu(?=[ei])|c(?=[aou]|$|[^eihaou])|q/g, 'k').replace(/c(?=[ei])|z/g, 's').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/(.)\1+/g, '$1');
const CTA_COMUN = new Set(['bank','banco','cuenta','tarjeta','bolsillo','principal','nomina','ahorro','ahorros','credito','debito','de','del','la','el','mi','para','por']);
const CTA_BANCO = new Set(['nequi','uala','lulo','bancolombia','daviplata','davivienda','bbva','nu','nubank','rappipay','rappicuenta','dale','movii','falabella','popular','colpatria','scotiabank','itau','occidente','bogota','efectivo','caja'].map(fon));
/* cuentas de la frase, en orden: { id, i, len, rol:'de'|'a'|'en'|'' } */
function cuentasEn(p){
  const n = plano(p), tk = [...n.matchAll(/[a-z0-9]+/g)].map(m => ({ w:m[0], f:fon(m[0]), i:m.index, fin:m.index + m[0].length })), uso = {};
  for (const t of S.transactions) uso[t.accountId] = (uso[t.accountId] || 0) + 1;
  const igual = (a, b) => a === b || (b.length >= 5 && a.length >= 5 && a[0] === b[0] && distancia(a, b) <= 1), formas = [];
  for (const a of S.accounts) { if (a.hidden || esDeuda(a)) continue;
    const w = norm(a.name).split(' ').filter(Boolean).map(x => ({ x, f:fon(x) })), pa = a.parentAcc && accById(a.parentAcc), pw = pa ? norm(pa.name).split(' ').filter(Boolean).map(x => ({ x, f:fon(x) })) : [];
    const banco = w.some(x => CTA_BANCO.has(x.f)); if (!w.length) continue;
    formas.push({ a, l:w, banco, p:3 }); if (pw.length) formas.push({ a, l:pw.concat(w), banco:true, p:4 });
    if (w.length > 1) for (const x of w) if (x.x.length >= 3 && !CTA_COMUN.has(x.x)) formas.push({ a, l:[x], banco:CTA_BANCO.has(x.f), p:1 });
    if (/efectivo/i.test((a.group || '') + ' ' + a.name)) for (const x of ['efectivo', 'cash', 'billete', 'billetes']) formas.push({ a, l:[{ x, f:fon(x) }], banco:true, p:2 }); }
  const out = [];
  for (let i = 0; i < tk.length;) { let best = null;
    for (const f of formas) { let k = 0; while (k < f.l.length && tk[i + k] && igual(tk[i + k].f, f.l[k].f)) k++;
      let n2 = k === f.l.length ? k : 0; if (!n2 && f.l.length === 1 && tk[i + 1] && f.l[0].f.length >= 5 && fon(tk[i].w + tk[i + 1].w) === f.l[0].f) n2 = 2;
      if (!n2) continue; const sc = n2 * 1e7 + f.p * 1e6 + Math.min(9e5, uso[f.a.id] || 0); if (!best || sc > best.sc) best = { f, k:n2, sc }; }
    if (!best) { i++; continue; }
    const m = /\b(desde|del?|con|al?|hacia|para|en|por)\s+(?:(?:la|el|mi|cuenta|de|bolsillo|banco|tarjeta)\s+)*$/.exec(n.slice(0, tk[i].i)), pr = m ? m[1] : '';
    const rol = /^(desde|del?|con|por)$/.test(pr) ? 'de' : /^(al?|hacia|para)$/.test(pr) ? 'a' : pr ? 'en' : '', fin = tk[i + best.k - 1].fin;
    /* un bolsillo o cuenta con nombre común ("Moto") solo es cuenta si dices desde, en, con o a */
    if (best.f.banco || (pr && !/^(de|para|por)$/.test(pr)) || MUEVE_V.test(n)) out.push({ id:best.f.a.id, i:tk[i].i, len:fin - tk[i].i, rol });
    i += best.k; }
  return out;
}
const cuentaDicha = p => { const l = cuentasEn(p); return l.length ? l[0].id : null; };

/* ----- transferencias entre tus cuentas ----- */
const MUEVE_V = /\b(transferencias?|traslados?|transferi|transferir|traslade|movi|mover|pase|pasar|mande|envie|retire|retiros?|saque|consigne|deposite|meti|ahorre|guarde)\b/;
const ctaEfectivo = () => S.accounts.find(a => !a.hidden && !esDeuda(a) && /efectivo/i.test((a.group || '') + ' ' + a.name)) || null;
/* lo último que hiciste entre cuentas propias, para completar la que no digas */
const pasosTuyos = f => S.transactions.filter(t => t.type === 'transferencia' && !t.persona && !t.src?.match(/deuda|dueno|repone|ajena/) && !hiddenTx(t) && [t.accountId, t.toAccountId].every(id => { const a = accById(id); return a && !a.hidden && !esDeuda(a); }) && f(t)).sort((a, b) => (b.ts || 0) - (a.ts || 0));
function transferenciaDe(p){
  const tipo = tipoDicho(p); if (tipo && tipo !== 'transferencia') return null;
  const n = plano(p), am = montoEn(p); if (!am) return null;
  const l = cuentasEn(p), saca = /\b(retire|retiros?)\b/.test(n) || (/\bsaque\b/.test(n) && (l.length || /\bcajero\b/.test(n))), mete = /\b(consigne|deposite|meti)\b/.test(n), ahorra = /\bahorre\b/.test(n), ef = ctaEfectivo();
  if (PERSONA_V.test(n) || (personaDicha(p) && l.length < 2)) return null;
  let de = l.find(x => x.rol === 'de'), a = l.find(x => x !== de && (x.rol === 'a' || x.rol === 'en')); const sueltas = l.filter(x => x !== de && x !== a);
  if (saca && a && !de && !(ef && a.id === ef.id)) { de = a; a = null; } /* "retiré 50 mil en Nequi": salió de ahí */
  if (!de && sueltas.length && (saca || sueltas.length > 1 || a)) de = sueltas.shift(); if (!a && sueltas.length) a = sueltas.shift();
  let di = de && de.id, ai = a && a.id; const mueve = tipo === 'transferencia' || saca || ahorra || (MUEVE_V.test(n) && !!a);
  if (!mueve && !(de && a && de.rol === 'de' && a.rol === 'a')) { const h = pasoHabitual(p); if (!h) return null; di = h.accountId; ai = h.toAccountId; }
  if (saca && !ai && ef) ai = ef.id;
  if (ahorra && !ai) { const x = S.accounts.find(x => !x.hidden && !esDeuda(x) && /ahorro/i.test(x.name + ' ' + (x.group || ''))); if (!x) return null; ai = x.id; }
  if (mete && !di && ef && ef.id !== ai) di = ef.id;
  /* "transferencia a Juan": no es entre tus cuentas, es plata que salió */
  if (tipo === 'transferencia' && !ai && nombrePropio(p)) return null;
  if (!di && ai) { const h = pasosTuyos(t => t.toAccountId === ai)[0], u = lastAccount(); di = h ? h.accountId : u !== ai ? u : (S.accounts.find(x => !x.hidden && !esDeuda(x) && !isCard(x) && x.id !== ai) || {}).id || null; }
  if (di && !ai) { const h = pasosTuyos(t => t.accountId === di)[0]; ai = h ? h.toAccountId : null; }
  if (!di) di = lastAccount(); if (di === ai) ai = null;
  let nota = conceptoLimpio(p, 'transferencia');
  if (!nota) { const h = ai && pasosTuyos(t => t.accountId === di && t.toAccountId === ai && (t.note || '').trim() && !NOTAS_APP.has(notaClave(t.note)))[0]; nota = h ? notaCanon(h.note) : saca ? 'Retiro' : ahorra ? 'Ahorro' : ai ? 'Transferencia a ' + accShort(ai) : ''; }
  return { type:'transferencia', amount:am.v, date:fechaDicha(p) || dateIn(p), note:nota, categoryId:null, accountId:di, toAccountId:ai, src:'texto', _t:1, _n:1, _a:1 };
}
/* "ahorro 80 mil": si ese comentario solo lo usas al pasar plata entre tus cuentas, es eso otra vez */
function pasoHabitual(p){
  if (tipoDicho(p)) return null; const c = notaClave(conceptoLimpio(p, '')); if (!c) return null;
  if (S.transactions.some(t => (t.type === 'gasto' || t.type === 'ingreso') && notaClave(t.note) === c)) return null;
  const l = pasosTuyos(t => notaClave(t.note) === c); return l.length > 1 ? l[0] : null;
}

/* ----- el comentario ----- */
const VF_RUIDO = new Set(('gasto gastos egreso egresos gaste gastamos ingreso ingresos transferencia transferencias traslado transferi transferir traslade movi mover pase pasar mande envie retire retiro saque consigne deposite meti ahorre tengo ingresaron ingrese registra registrar registrame registre anota anotar anotame agrega agregar apunta apuntar pon poner ponme crea crear haz hacer quiero necesito favor nuevo nueva hice tuve compre compramos pague pagamos costo costaron valio valor total fue fueron eran son recibi cobre gane vendi pagaron pago consignaron consigno transfirieron transfirio enviaron envio mandaron mando giraron giro pasaron paso dieron dio regalaron devolvieron devolvio reembolsaron llego llegaron entro entraron abonaron hoy ayer anoche anteayer antier lunes martes miercoles jueves viernes sabado domingo pesos peso plata dinero mil millon millones luca lucas palo palos cuenta tarjeta credito debito efectivo cajero bolsillo me le se desde hacia como aproximadamente otro otra').split(' '));
const VF_NOMBRES = new Set(('mama papa mami papi mamita papito abuela abuelo abuelita abuelito hermana hermano tia tio prima primo sobrina sobrino suegra suegro cunada cunado madrina padrino novia novio esposa esposo hija hijo ' +
  'laura maria juan jose pedro carlos luis andres camilo camila daniel daniela david diana diego sofia santiago sebastian valentina valeria mariana natalia paula andrea angela ana jorge miguel felipe alejandro alejandra carolina catalina sandra patricia martha marta gloria luz claudia monica adriana liliana marcela lina juliana julian nicolas mateo samuel tomas martin gabriel gabriela isabella isabel lucia manuela sara oscar fernando fernanda ricardo javier jaime hernan hector william wilson edwin fabian fredy jhon john yeferson jefferson cristian kevin brayan steven esteban ivan mauricio german gustavo rafael raul ramiro rodrigo ruben sergio victor yolanda blanca rosa carmen teresa cecilia beatriz viviana leidy yuliana tatiana ximena karen katherine').split(' '));
/* "a Juan", "de Marta": un nombre de persona detrás de a, de o para ('' si no hay) */
function nombrePropio(p){ const n = plano(p); for (const m of n.matchAll(/\b(?:a|de|para)\s+(?:mi\s+)?([a-z]+)/g)) if (VF_NOMBRES.has(m[1])) return cap(p.substr(m.index + m[0].length - m[1].length, m[1].length)); return ''; }
/* mayúscula al comienzo y en los nombres de personas; lo demás queda como lo dijiste */
function mayus(s){
  s = notaCanon(s); if (!s) return ''; const gente = new Map();
  for (const x of personasLista()) if (x.key !== '_') for (const w of x.nombre.split(/\s+/)) if (w.length > 2) gente.set(plano(w), w);
  const r = s.replace(/[\p{L}]+/gu, w => { const k = plano(w); return gente.has(k) && !PV_UNE.has(k) ? gente.get(k) : VF_NOMBRES.has(k) && w === w.toLowerCase() ? cap(w) : w; });
  return r[0].toUpperCase() + r.slice(1);
}
const vfPal = s => notaClave(s).split(' ').filter(w => w && !PV_UNE.has(w));
const vfIgual = (a, b) => a === b || fon(a) === fon(b) || a + 's' === b || b + 's' === a || (Math.min(a.length, b.length) >= 5 && a[0] === b[0] && distancia(a, b) <= 1);
/* el comentario tuyo que corresponde a lo dicho, tal como lo escribes ('' si no hay uno claro):
   el mismo con otra escritura o, si dijiste solo una parte ("internet"), el único que usas con esa palabra ("Internet casa") */
function notaDeSiempre(dicho, tipo){
  const k = notaClave(dicho), w = vfPal(dicho); if (!w.length) return '';
  const l = notasTuyas(t => t.type === tipo && !t.persona), ex = l.find(x => notaClave(x.txt) === k); if (ex) return ex.txt;
  const casa = l.map(x => ({ x, p:vfPal(x.txt) })).filter(y => { const q = y.p.slice(); return w.every(a => { const i = q.findIndex(b => vfIgual(a, b)); if (i < 0) return false; q.splice(i, 1); return true; }); });
  const orden = (a, b) => b.x.n - a.x.n || b.x.ult.localeCompare(a.x.ult), mismas = casa.filter(y => y.p.length === w.length).sort(orden);
  if (mismas.length) return mismas[0].x.txt;
  /* solo el nombre de alguien ("mamá") no dice qué fue */
  const gente = new Set(personasLista().flatMap(x => vfPal(x.nombre))); if (w.every(x => gente.has(x) || VF_NOMBRES.has(x))) return '';
  casa.sort(orden); return casa.length && casa[0].x.n > 1 && (casa.length === 1 || casa[0].x.n >= 3 * casa[1].x.n) ? casa[0].x.txt : '';
}
/* lo que queda de la frase al quitar valor, fecha, cuentas y las palabras que solo dicen qué hacer */
function conceptoLimpio(p, tipo){
  let s = sinFechas(p); const am = montoEn(p); if (am) s = tapar(s, am.i, am.len);
  for (const c of cuentasEn(p)) s = tapar(s, c.i, c.len);
  const r = []; let une = [];
  for (const x of s.match(/[\p{L}\p{N}]+|#/gu) || []) { const w = plano(x);
    if (x === '#') { une = []; continue; }
    if (PV_UNE.has(w)) { if (r.length) une.push(x.toLowerCase()); continue; }
    if (VF_RUIDO.has(w) || /^\d+$/.test(w) || (w.length < 2) || (w.length < 3 && x === x.toLowerCase() && !/\d/.test(w))) { une = []; continue; }
    r.push(...une, x); une = []; }
  const n = r.join(' ').slice(0, 80); return n ? notaDeSiempre(n, tipo || 'gasto') || mayus(n) : '';
}

/* ----- categoría por tema, cuando todavía no hay historial ----- */
const TEMAS = [
  ['gasto', /\b(taxi|uber|didi|indrive|indriver|cabify|bus|buses|buseta|transmilenio|sitp|metro|pasajes?|peajes?|parqueadero|gasolina|tanquear|tanqueada|transporte)\b/, [/transport/, /taxi|uber|gasolina|carro|moto|vehic/]],
  ['gasto', /\b(mercado|supermercado|fruver|frutas?|verduras?|carne|leche|huevos|pan|panaderia|arroz|aseo|exito|d1|ara|olimpica|jumbo|tienda)\b/, [/mercado/, /aliment|comida|hogar|casa/]],
  ['gasto', /\b(almuerzos?|desayunos?|cena|comida|restaurante|hamburguesas?|pizza|empanadas?|cafe|tinto|helados?|cervezas?|snacks?|domicilio|rappi|pollo|onces|gaseosas?)\b/, [/comida|aliment|restaur|antojo/, /salid|ocio/, /mercado/]],
  ['gasto', /\b(luz|agua|gas|internet|recibos?|celular|telefono|energia|acueducto|codensa|enel|recarga|servicios?)\b/, [/servicio|recibo/]],
  ['gasto', /\b(arriendo|alquiler|administracion)\b/, [/arriendo|vivienda|alquiler/, /hogar|casa/]],
  ['gasto', /\b(drogueria|farmacia|medicinas?|medicamentos?|medico|odontologo|eps|examen(?:es)? medicos?)\b/, [/salud|medic|farmac/]],
  ['gasto', /\b(cursos?|universidad|colegio|libros?|matricula|semestre|cuadernos?|utiles)\b/, [/educa|estudi/]],
  ['gasto', /\b(netflix|spotify|disney|youtube|suscripcion)\b/, [/suscrip/, /ocio|entreten|diver/]],
  ['gasto', /\b(cine|fiesta|conciertos?|rumba|paseo|juegos?)\b/, [/ocio|entreten|diver|salid/]],
  ['gasto', /\b(ropa|zapatos|camisas?|camisetas?|pantalon(?:es)?|tenis|chaqueta)\b/, [/ropa|vestuario|personal/, /compras/]],
  ['ingreso', /\b(salario|sueldo|nomina|quincena|prima)\b/, [/salario|sueldo|nomina/]]
];
function catDeTema(txt, tipo){
  const n = norm(txt), l = S.categories.filter(c => c.type === tipo && !c.hidden && !c.parentId);
  for (const [ty, w, cs] of TEMAS) if (ty === tipo && w.test(n)) for (const q of cs) { const c = l.find(c => q.test(norm(c.name))); if (c) return c.id; }
  return tipo === 'ingreso' && l.length === 1 ? l[0].id : null;
}

/* un aviso del banco pegado, no una frase tuya que nombra un banco o trae $ */
function esBanco(text){
  const n = norm(text); if (/\b(compraste|pagaste|transferiste|recibiste|retiraste|realizaste|compra por|transaccion|t deb|t cred)\b/.test(n) || /\*\s?\d{3,4}/.test(text)) return true;
  return !/\b(gasto|gaste|compre|pague|ingreso|recibi|transferencia de|transferi|pase|retire|saque|me|mi)\b/.test(n) && (/:/.test(text) || /\b(saldo|disponible|producto|exitos[ao]|informa)\b/.test(n));
}
/* gastos, ingresos y transferencias de un texto. _t: dijo el tipo · _n: el comentario ya es tuyo · _a: dijo la cuenta */
function localParse(text){
  if (esBanco(text)) { const bank = bankParse(text); if (bank) return [bank]; }
  const L = learn(), items = []; let fecha = null, hereda = null;
  const partes = partesDe(numerosDichos(text));
  for (const p of partes) {
    const am = montoEn(p); if (!am) continue;
    if (diceFecha(p)) fecha = fechaDicha(p) || dateIn(p); const date = fecha || iso(new Date());
    const dicho = tipoDicho(p), tr = !(hereda && hereda !== 'transferencia' && !dicho) && transferenciaDe(p); hereda = dicho || hereda;
    if (tr) { items.push({ ...tr, date }); continue; }
    const pers = nombrePropio(p), manda = pers && /\b(transferencia|transferi|envie|mande|consigne|pase|gire)\b/.test(plano(p));
    let type = dicho === 'transferencia' ? (manda ? 'gasto' : 'transferencia') : dicho || (ENTRA_V.test(plano(p)) ? 'ingreso' : hereda !== 'transferencia' && hereda) || null;
    if (type === 'transferencia') { items.push({ type, amount:am.v, date, note:conceptoLimpio(p, type), categoryId:null, accountId:lastAccount(), toAccountId:null, src:'texto', _t:1 }); continue; }
    if (!type) { const k = notaClave(conceptoLimpio(p, 'ingreso')), usa = ty => S.transactions.some(t => t.type === ty && !t.persona && notaClave(t.note) === k); type = k && usa('ingreso') && !usa('gasto') ? 'ingreso' : 'gasto'; }
    let note = conceptoLimpio(p, type); if (manda && type === 'gasto' && vfPal(note).length <= 1) note = 'Transferencia a ' + pers;
    if (!note && /\bregal/.test(plano(p))) note = 'Regalo';
    const g = guess(note, type, L), acc = cuentaDicha(p), suya = !!note && !!L.notes[norm(note)];
    items.push({ type, amount:am.v, date, note, categoryId:g.cat || catDeTema(note || p, type), accountId:acc || g.acc || lastAccount(), src:'texto', ...(dicho || hereda ? { _t:1 } : {}), ...(suya ? { _n:1 } : {}), ...(acc ? { _a:1 } : {}) });
  }
  return items;
}
/* lo que leyó la IA junto con lo entendido aquí: el tipo, el comentario y la cuenta que dijiste no se pierden, y algo
   solo es de una persona si la frase lo dice */
function juntarIA(loc, ia, dicho){
  const pers = PERSONA_V.test(plano(dicho)), L = learn();
  const normal = x => { const type = tipoDicho(dicho) === 'ingreso' || ENTRA_V.test(plano(dicho)) ? 'ingreso' : 'gasto', note = x.note || ''; const c = guess(note, type, L).cat || catDeTema(note || dicho, type); return { type, amount:x.amount, date:x.date, note, categoryId:c, accountId:x.accountId, src:'ia' }; };
  if (loc.length !== ia.length) return ia.map(x => x.type === 'persona' && !pers ? normal(x) : x);
  return ia.map((x, i) => { const l = loc[i];
    if (l.type === 'transferencia') return { ...l, toAccountId:l.toAccountId || (x.toAccountId !== l.accountId && x.toAccountId) || null };
    if (x.type === 'persona' && !l._t && pers) return x;
    if (x.type === 'transferencia' && !l._t && x.toAccountId && x.toAccountId !== x.accountId) return x;
    const y = x.type === 'persona' || x.type === 'transferencia' ? normal(x) : x, type = l._t ? l.type : y.type;
    return { ...y, type, date:l.date, note:l.note || y.note, categoryId:(type === l.type && l.categoryId) || (type === y.type && y.categoryId) || catDeTema(l.note || y.note, type), accountId:l.accountId || y.accountId }; });
}

/* ----- en la revisión ----- */
/* un solo selector con todo: lo que se leyó como persona se puede pasar a gasto, ingreso o transferencia, y al revés */
function rvTipos(it){
  const v = it.type === 'persona' ? it.pt : it.type, o = (k, n) => '<option value="' + k + '"' + (v === k ? ' selected' : '') + '>' + n + '</option>';
  return ['ingreso','gasto','transferencia'].map(k => o(k, TIPOS[k].nombre)).join('') + (it.inboxId ? '' : '<optgroup label="Con una persona">' + Object.keys(PT).map(k => o(k, PT[k])).join('') + '</optgroup>');
}
function rvCambiar(it, v){
  const a = accById(it.accountId);
  if (PT[v]) { if (it.type !== 'persona' && !it.persona) it.persona = personaDicha(it.note || ''); it.type = 'persona'; it.pt = v; if (v !== 'debo' && (!a || isCard(a) || esDeuda(a))) it.accountId = lastAccount(); return; }
  it.type = v; delete it.pt; if (!a || esDeuda(a)) it.accountId = lastAccount();
  it.categoryId = v === 'transferencia' ? null : guess(it.note || '', v, learn()).cat || catDeTema(it.note || '', v);
  if (v === 'transferencia' && !it.toAccountId) { const h = pasosTuyos(t => t.accountId === it.accountId)[0]; it.toAccountId = h ? h.toAccountId : null; }
}
/* comentarios tuyos parecidos, para cambiarlo con un toque; si ya es uno tuyo no sale nada */
function rvSugerencias(it, i){
  const l = notasTuyas(t => t.type === it.type && !t.persona), k = notaClave(it.note || ''); if (k && l.some(x => notaClave(x.txt) === k)) return '';
  const s = mejores(l, it.note || ''); return s.length ? '<div class="chips">' + s.map(x => '<button type="button" class="chip" data-rvnota="' + i + '" data-rvtxt="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>' : '';
}
