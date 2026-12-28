/* Personas por voz y texto: en "Registrar con IA" se pueden decir cosas como "le debo 100 mil a Laura", "Pedro me dejó 50 mil",
   "le presté 200 mil a Juan", "le pagué 50 mil a Laura", "aparté 60 mil para Laura". Se entienden aquí mismo, sin internet,
   y la IA (cuando está disponible) ayuda con lo demás. Todo pasa por la hoja de revisión antes de guardar, y se guarda con
   las mismas funciones de la hoja de Personas (deudaNuevaAplicar y personaPagoAplicar), así los cálculos son los de siempre. */
const PT = { debo:'Le debo a alguien', presto:'Me prestó y entró a mi cuenta', guardo:'Tengo plata de alguien', preste:'Le presté a alguien', pago:'Le pagué lo que le debo', devolver:'Le devolví su plata', cobrar:'Me pagó lo que me debía', apartar:'Apartar para pagarle' };
const PT_K = { pago:'debes', devolver:'suya', cobrar:'teDebe', apartar:'apartar' }; /* qué pago por persona es cada uno */
const PT_NO_NOMBRE = new Set(['de','del','la','el','en','desde','por','con','para','a','que','y','e','mil','millones','pesos','hoy','ayer','antier','anteayer','efectivo','nequi','banco','cuenta','tarjeta','bancolombia','lulo','lunes','martes','miercoles','jueves','viernes','sabado','domingo','me','le','lo','se','un','una','mi','su','como','por','pagarle','pagar']);
const cap = w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const sinTilde = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
/* hasta dos palabras de un nombre desde una posición (saltando "mi"); '' si lo que sigue no parece un nombre */
function nombreTras(orig, desde){
  const t = orig.slice(desde).match(/[\p{L}]+|\d[\d.,]*/gu) || [], r = [];
  for (let i = 0; i < t.length && r.length < 2; i++) { const w = sinTilde(t[i]).toLowerCase();
    if (/^\d/.test(w)) break; if (w === 'mi' && !r.length) continue; if (PT_NO_NOMBRE.has(w)) break; r.push(cap(t[i])); }
  return r.join(' ');
}
/* igual, pero hacia atrás desde una posición ("Laura me dejó…") */
function nombreAntes(orig, hasta){
  const t = orig.slice(0, hasta).match(/[\p{L}]+|\d[\d.,]*/gu) || [], r = [];
  for (let i = t.length - 1; i >= 0 && r.length < 2; i--) { const w = sinTilde(t[i]).toLowerCase();
    if (/^\d/.test(w) || PT_NO_NOMBRE.has(w)) { if (w === 'mi' && r.length) continue; break; } r.unshift(cap(t[i])); }
  return r.join(' ');
}
/* la cuenta con más plata tuya (sin la de otros): para apartar, que la plata salga de donde sí hay */
function cuentaConPlataPropia(){
  const b = balances(), aj = ajenaPorCuenta(), l = S.accounts.filter(a => !a.hidden && !esDeuda(a) && !isCard(a) && !a.apart).map(a => ({ id:a.id, v:(b[a.id] || 0) - ((aj[a.id] || {}).v || 0) })).sort((x, y) => y.v - x.v);
  return l.length && l[0].v > 0 ? l[0].id : null;
}
/* la persona ya registrada que corresponde a ese nombre (igual, o con la misma primera palabra) */
function personaBuscar(nombre){
  const k = normP(nombre); if (!k) return null; const l = personasLista().filter(p => p.key !== '_');
  return l.find(p => p.key === k) || l.find(p => p.key.split(' ')[0] === k.split(' ')[0]) || null;
}
/* palabras que dicen qué pasó o cuánto, no el concepto */
const PV_VERBOS = new Set(['debo','quede','debiendo','debiendole','adeudo','preste','aparte','separe','reserve','dejo','dio','presto','entrego','dejaron','tengo','devolvi','pague','abone','transferi','consigne','envie','pago','pagaron','abono','devolvio','consigno','transfirio','paso','mando','envio','giro','guardo','guarde','guardar','plata','dinero','anota','registra','eran','son','fue','fueron','mill','millon','luca','lucas','medio']);
const PV_UNE = new Set(['de','del','la','el','los','las','para','por','en','con','a','al','que','y','un','una','unos','unas','su','mi','lo','sus','mis']);
/* dijo que gastó: entonces no es plata de nadie más, aunque el concepto se parezca a uno que usa con alguien */
const GASTO_DICHO = /\b(gaste|gastamos|compre|compramos|pague|pagamos|me costo|costo)\b/;
const palabras = s => notaClave(s).split(' ').filter(w => w.length > 2 && !/\d/.test(w) && !PT_NO_NOMBRE.has(w));
/* la persona ya registrada que se nombra en cualquier parte de la frase */
function personaDicha(p){
  const w = new Set(notaClave(p).split(' ')), l = personasLista().filter(x => x.key !== '_' && notaClave(x.nombre).split(' ').every(k => w.has(k))).sort((a, b) => b.key.length - a.key.length);
  return l.length ? l[0].nombre : '';
}
/* el comentario que ya usa con personas y que viene en lo dicho ("Tienda"), primero el de esa persona; '' si no hay */
function notaUsual(p, persona){
  const dicho = new Set(palabras(p)), de = new Set(notaClave(persona).split(' ')); let mejor = null;
  for (const t of S.transactions) { if (!t.persona || !t.note || hiddenTx(t) || NOTAS_APP.has(notaClave(t.note))) continue;
    const w = palabras(t.note); if (!w.length || !w.every(x => dicho.has(x)) || w.every(x => de.has(x))) continue;
    const sc = w.length * 1e14 + (normP(t.persona) === normP(persona) ? 1e13 : 0) + (t.ts || 0); if (!mejor || sc > mejor.sc) mejor = { n:t.note, sc }; }
  return mejor ? notaCanon(mejor.n) : '';
}
/* el concepto que dijo: uno de los suyos si coincide; si no, lo que queda de la frase sin persona, valor, fecha ni cuenta. Se puede cambiar al revisar */
function conceptoDicho(p, persona, acc){
  const u = notaUsual(p, persona); if (u) return u;
  const a = accById(acc), fuera = new Set(notaClave(persona + ' ' + (a ? a.name : '')).split(' ')), t = p.match(/[\p{L}]+|\d[\d.,\/-]*/gu) || [];
  let r = [], une = [];
  for (const x of t) { const w = normP(x);
    if (PV_UNE.has(w)) { if (r.length) une.push(x.toLowerCase()); continue; }
    if (/^\d/.test(w) || w.length < 3 || fuera.has(w) || PV_VERBOS.has(w) || PT_NO_NOMBRE.has(w)) { une = []; continue; }
    r.push(...une, x); une = []; }
  const n = r.join(' ').slice(0, 60); return n ? n[0].toUpperCase() + n.slice(1) : '';
}
/* si ese nombre es en realidad un concepto suyo ("la tienda me dejó…") */
const esConcepto = n => { const w = palabras(n); return !personaBuscar(n) && w.length > 0 && S.transactions.some(t => t.persona && t.note && w.every(x => palabras(t.note).includes(x))); };
/* la última cuenta donde le guardaste plata a esa persona */
function cuentaDeGuardo(persona){
  const t = S.transactions.filter(t => t.persona && normP(t.persona) === normP(persona) && personaClase(t) === 'guardo').sort((a, b) => (b.ts || 0) - (a.ts || 0))[0], a = t && accById(t.toAccountId);
  return a && !a.hidden ? a.id : null;
}
function personaDeParte(p){
  const a = montoEn(p); if (!a) return null; const v = a.v, sp = p, plain = plano(p);
  /* si dijo gasto, ingreso o transferencia, o es entre sus cuentas, no es de una persona */
  const dijo = tipoDicho(p); if (dijo === 'gasto' || dijo === 'ingreso' || transferenciaDe(p)) return null;
  const trasA = desde => { const m = /\ba\s+(?!\d)/.exec(plain.slice(desde)); return m ? nombreTras(p, desde + m.index + m[0].length) : ''; };
  const alrededor = m => nombreAntes(p, m.index) || nombreTras(p, m.index + m[0].length) || nombreTras(sp, a.i + a.len);
  let tipo = null, nombre = '', m;
  if ((m = /\bme\s+(?:presto|prestaron)\b/.exec(plain))) { tipo = 'presto'; nombre = alrededor(m) || trasA(0); }
  else if ((m = /\b(?:le\s+)?(?:debo|quede debiendo(?:le)?|adeudo)\b/.exec(plain))) { tipo = 'debo'; nombre = trasA(m.index + m[0].length); }
  else if ((m = /\b(?:le\s+)?preste\b/.exec(plain))) { tipo = 'preste'; nombre = trasA(m.index + m[0].length); }
  else if ((m = /\b(?:aparte|separe|reserve)\b/.exec(plain)) && /\bpara\b/.test(plain)) { tipo = 'apartar'; const q = /\bpara\s+(?:pagarle\s+a\s+|pagar\s+a\s+|pagarle\s+)?/.exec(plain); nombre = nombreTras(p, q.index + q[0].length); }
  else if ((m = /\bme\s+(?:dejo|dio|entrego|dejaron)\b/.exec(plain))) { tipo = 'guardo'; nombre = alrededor(m); }
  else if ((m = /\btengo\b[^.]*?\bde\s+(?!\d)/.exec(plain))) { tipo = 'guardo'; nombre = nombreTras(p, m.index + m[0].length); }
  else if ((m = /\b(le\s+)?(devolvi|pague|abone|transferi|consigne|envie|pase|mande|di|transferencia)\b/.exec(plain)) && (m[1] || personaBuscar(trasA(m.index + m[0].length)))) {
    nombre = trasA(m.index + m[0].length); const q = personaBuscar(nombre) || {}; /* mandarle plata: paga lo que debe o, si no debe, devuelve la suya */
    tipo = m[2] === 'devolvi' || (!/pague|abone/.test(m[2]) && !(q.debes > 0) && q.suya > 0) ? 'devolver' : 'pago'; }
  else if ((m = /\btransferencia\s+de\s+(?!\d)/.exec(plain)) && personaBuscar(nombreTras(p, m.index + m[0].length))) { tipo = 'llego'; nombre = nombreTras(p, m.index + m[0].length); }
  else if ((m = /\bme\s+(?:pago|pagaron|abono|devolvio)\b/.exec(plain))) { tipo = 'cobrar'; nombre = alrededor(m); }
  else if ((m = /\bme\s+(?:consigno|transfirio|paso|mando|envio|giro)\b/.exec(plain))) { tipo = 'llego'; nombre = alrededor(m); }
  if (tipo && (!nombre || esConcepto(nombre))) nombre = personaDicha(p);
  if (tipo && !nombre && tipo !== 'guardo' && tipo !== 'presto' && tipo !== 'llego') return null; /* "le debo a la tienda": no es plata de quien usa ese concepto */
  if (!tipo || !nombre) return personaHabitual(p);
  const pl = personaBuscar(nombre);
  /* "me consignó", "me pasó": si te debía, te pagó; si suele dejarte plata, es plata suya; si no, es un ingreso normal */
  if (tipo === 'llego') { tipo = pl && pl.teDebe > 0 ? 'cobrar' : pl && cuentaDeGuardo(pl.nombre) ? 'guardo' : null; if (!tipo) return null; }
  /* pagos, cobros y apartados solo si esa persona de verdad tiene algo abierto: si no, es un gasto o ingreso normal */
  if (tipo === 'pago' || tipo === 'apartar') { if (!pl || !(pl.debes > 0)) return null; }
  else if (tipo === 'devolver') { if (!pl || !(pl.suya > 0)) return null; }
  else if (tipo === 'cobrar') { if (!pl || !(pl.teDebe > 0)) return null; }
  const persona = pl ? pl.nombre : personaCanon(nombre), dicha = cuentaDicha(p);
  const acc = dicha || (tipo === 'devolver' && ajenaLibre(persona).acc) || (tipo === 'apartar' && cuentaConPlataPropia()) || (tipo === 'guardo' && cuentaDeGuardo(persona)) || lastAccount();
  return { type:'persona', pt:tipo, persona, amount:v, date:fechaDicha(p) || dateIn(p), note:mayus(conceptoDicho(p, persona, dicha)), accountId:acc, src:'texto' };
}
/* qué fue un movimiento de persona ya guardado: debo, presto, guardo o preste (null si es otra cosa) */
function personaClase(t){
  if (!t.persona || t.src === 'deuda' || t.src === 'ajena' || t.lig) return null;
  const P = deudaAcc('pagar'), C = deudaAcc('cobrar'), Z = deudaAcc('pausa');
  if (t.type === 'ajuste' && Z && t.accountId === Z.id) return 'debo';
  if (t.type === 'transferencia' && Z && t.accountId === Z.id) return 'presto';
  if (t.type === 'transferencia' && P && t.accountId === P.id) return 'guardo';
  if (t.type === 'transferencia' && C && t.toAccountId === C.id) return 'preste';
  return null;
}
/* lo que repites con alguien, aunque no digas "me dejó" ni "le debo": si lo dicho trae todas las palabras del concepto
   de un movimiento de persona anterior ("tienda mamá 50 mil" y antes guardaste "Tienda mamá" como plata de tu mamá),
   se registra igual: misma persona, mismo tipo, mismo concepto y la misma cuenta, salvo que digas otra. */
function personaHabitual(p){
  if (GASTO_DICHO.test(sinTilde(p).toLowerCase())) return null;
  const a = montoEn(p), dijo = tipoDicho(p); if (!a || dijo === 'gasto' || dijo === 'ingreso') return null; const v = a.v;
  const dicho = new Set(palabras(p)), quien = personaDicha(p); if (!dicho.size) return null;
  if (quien && !PERSONA_V.test(plano(p)) && new RegExp('\\bcon\\s+(?:mi\\s+)?' + plano(quien).replace(/[^a-z ]/g, '')).test(plano(p))) return null; /* "almuerzo con Laura" es un gasto */
  let mejor = null;
  for (const t of S.transactions) { const k = personaClase(t); if (!k || !t.note) continue;
    const w = palabras(t.note); if (!w.length || !w.every(x => dicho.has(x))) continue;
    const sc = (quien && normP(t.persona) === normP(quien) ? 1e15 : 0) + w.length * 1e13 + (t.ts || 0); if (!mejor || sc > mejor.sc) mejor = { t, k, sc }; }
  if (!mejor) return null;
  const { t, k } = mejor, c = notaClave(t.note);
  /* sin nombrar a nadie, un concepto que usa más en sus gastos o ingresos es de eso, no de una persona */
  if (!quien) { let otros = 0, suyos = 0; for (const x of S.transactions) if (x.note && notaClave(x.note) === c) { if (personaClase(x)) suyos++; else if (x.type === 'gasto' || x.type === 'ingreso') otros++; } if (suyos < 2 || otros >= suyos) return null;
    /* y tiene que ser solo eso: "tienda leche y pan" es una compra */
    const w = new Set(palabras(t.note)); if (!PERSONA_V.test(plano(p)) && palabras(conceptoLimpio(p, '')).some(x => !w.has(x))) return null; }
  /* mismo concepto con otra persona conocida ("tienda Laura"): vale para quien nombró */
  const persona = quien || t.persona, prev = normP(persona) === normP(t.persona) ? accById(k === 'guardo' || k === 'presto' ? t.toAccountId : t.accountId) : accById(k === 'guardo' ? cuentaDeGuardo(persona) : null);
  const acc = k === 'debo' ? null : cuentaDicha(p) || (prev && !prev.hidden ? prev.id : lastAccount());
  return { type:'persona', pt:k, persona, amount:v, date:fechaDicha(p) || dateIn(p), note:t.note, accountId:acc, src:'texto' };
}
/* valores dichos en palabras: "treinta y cinco mil" → 35000, "un millón y medio" → 1500000. Solo si llevan mil o millón */
const NUM_DICHO = (() => { const o = {}; 'un uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve'.split(' ').forEach((w, i) => { o[w] = i || 1; });
  o.una = 1; o.veintiun = 21; 'treinta cuarenta cincuenta sesenta setenta ochenta noventa'.split(' ').forEach((w, i) => { o[w] = 30 + i * 10; });
  o.cien = o.ciento = 100; 'doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'.split(' ').forEach((w, i) => { o[w] = 200 + i * 100; }); return o; })();
function numerosDichos(text){
  const t = String(text).split(/(\s+)/), k = i => sinTilde(t[i] || '').toLowerCase().replace(/[.,;]$/, ''), es = w => Object.prototype.hasOwnProperty.call(NUM_DICHO, w), MIL = new Set(['mil','lucas','luca','barras']), MILLON = new Set(['millon','millones','palo','palos']);
  let out = '';
  for (let i = 0; i < t.length; i++) { const w = k(i);
    if (!(es(w) || w === 'mil') || /\d$/.test(k(i - 2))) { out += t[i]; continue; }
    let j = i, tot = 0, cur = 0, hay = false, fin = i;
    for (; j < t.length; j += 2) { const x = k(j);
      if (es(x)) cur += NUM_DICHO[x];
      else if (MIL.has(x) && (x === 'mil' || cur)) { tot += (cur || 1) * 1e3; cur = 0; hay = true; }
      else if (MILLON.has(x) && (tot || cur)) { tot = (tot + cur || 1) * 1e6; cur = 0; hay = true; if (k(j + 2) === 'y' && k(j + 4) === 'medio') { tot += 5e5; j += 4; } }
      else if (x === 'y' && cur % 100 >= 30 && cur % 10 === 0 && es(k(j + 2)) && NUM_DICHO[k(j + 2)] < 10) continue;
      else break;
      fin = j; if (/[.,;]$/.test(t[j])) break; }
    if (!hay) { out += t[i]; continue; }
    out += (tot + cur) + ((t[fin].match(/[.,;]$/) || [''])[0]); i = fin; }
  /* "1 millón 200 mil", "2 millones y medio", "medio millón", "25 mil 500" */
  const H = Object.keys(NUM_DICHO).filter(w => NUM_DICHO[w] >= 100).join('|');
  out = out.replace(/\bmedio mill[oó]n\b/gi, '500000')
    .replace(new RegExp('\\b(\\d{1,3}) mil (' + H + ')\\b(?! mil)', 'gi'), (_, a, b) => +a * 1e3 + NUM_DICHO[b.toLowerCase()])
    .replace(/\b(\d{1,3}) mil (\d{3})\b(?!\s*mil|[.,]\d)/gi, (_, a, b) => +a * 1e3 + +b)
    .replace(/\b(\d+) mill[oó]n(?:es)? y medio\b/gi, (_, a) => +a * 1e6 + 5e5)
    .replace(/\b(\d+) mill[oó]n(?:es)?(?: y)? (\d{1,3}) mil\b/gi, (_, a, b) => +a * 1e6 + +b * 1e3)
    .replace(/\b(\d+) mill[oó]n(?:es)?(?: y)? (\d{5,6}|\d{2,3}\.\d{3})\b/gi, (_, a, b) => +a * 1e6 + +b.replace('.', ''));
  /* sin ninguna cifra ("taxi doce"): el último número dicho */
  if (!/\d/.test(out)) { let u = null; const re = /[\p{L}]+/gu; let m; const l = []; while ((m = re.exec(out))) l.push(m);
    l.forEach((m, i) => { const w = sinTilde(m[0]).toLowerCase(); if (!es(w) || NUM_DICHO[w] < 5) return; let v = NUM_DICHO[w], f = m.index + m[0].length;
      const y = l[i + 1], z = l[i + 2], q = z && sinTilde(z[0]).toLowerCase(); if (v >= 30 && v < 100 && y && y[0].toLowerCase() === 'y' && es(q) && NUM_DICHO[q] < 10) { v += NUM_DICHO[q]; f = z.index + z[0].length; }
      u = { v, i:m.index, f }; });
    if (u && !/^\s*(?:d[ií]as?|de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre))/i.test(out.slice(u.f))) out = out.slice(0, u.i) + (/^\s*pesos/i.test(out.slice(u.f)) ? '$' : '') + u.v + out.slice(u.f); }
  return out;
}
/* separa lo que es de personas de lo demás: { items, resto } (resto = texto que sigue siendo gastos o ingresos normales) */
function personaParse(text){
  const items = [], resto = []; let hereda = '';
  /* "gastos: almuerzo 20 mil, taxi 10 mil": el tipo dicho al comienzo vale para lo que sigue, salvo que diga otra cosa */
  for (const p of partesDe(text)) { const dijo = tipoDicho(p); let it = null;
    if (dijo) hereda = dijo; else if (hereda && hereda !== 'transferencia' && !PERSONA_V.test(plano(p))) { resto.push(hereda + ' ' + p); continue; }
    try { it = personaDeParte(p); } catch (_) {} if (it) items.push(it); else resto.push(p); }
  return { items, resto:resto.join(' , ') };
}
/* lo que lee la IA: nombre, tipo y cuenta; se valida igual que lo local */
function personaIA(x){
  if (!x || x.type !== 'persona' || !PT[x.pt]) return null;
  const amount = Math.round(Math.abs(+x.amount || 0)), nombre = String(x.persona || '').trim(); if (!amount || !nombre) return null;
  const a = accById(x.accountId), pl = personaBuscar(nombre); const quien = pl ? pl.nombre : personaCanon(nombre.split(/\s+/).map(w => w[0].toUpperCase() + w.slice(1)).join(' ')), n = mayus(String(x.note || '')).slice(0, 60);
  return { type:'persona', pt:x.pt, persona:quien, amount, date:/^\d{4}-\d{2}-\d{2}$/.test(x.date || '') ? x.date : iso(new Date()), note:n && (notaUsual(n, quien) || n), accountId:a && !isCard(a) && !esDeuda(a) ? a.id : lastAccount(), src:'ia' };
}
/* qué le cuenta la IA de las personas que ya existen, para que sepa si es un pago o un gasto normal */
const personaPrompt = () => { const l = personasLista().filter(p => p.key !== '_' && personaAbierta(p)).map(p => p.nombre + ' (' + personaResumen(p) + ')');
  const m = new Map(); for (const t of S.transactions) { const k = personaClase(t); if (k && t.note) { const c = notaCanon(t.note) + ' → ' + t.persona + ', ' + k; m.set(c, (m.get(c) || 0) + 1); } }
  const usos = [...m].sort((a, b) => b[1] - a[1]).slice(0, 20).map(x => x[0]);
  return '- persona: si el movimiento es con otra persona por plata que se debe, se presta o se guarda, usa type "persona" con pt: debo (el usuario le debe y esa plata no está en sus cuentas), presto (alguien le prestó y esa plata entró a su cuenta), guardo (alguien le dejó plata que queda en su cuenta pero sigue siendo de esa persona), preste (el usuario le prestó), pago (el usuario le pagó lo que le debe), devolver (el usuario le devolvió plata que le había dejado), cobrar (la persona le pagó lo que le debía) o apartar (el usuario separa plata de su cuenta para pagarle, sin entregársela todavía). Para estos usa persona = nombre y accountId = cuenta donde queda o de donde sale la plata (null en debo) y note = el concepto que dijo ("" si no dijo ninguno). Gastos, ingresos y transferencias entre sus cuentas NO son persona.\n' +
    (usos.length ? 'Así anota lo de personas (concepto → persona, pt): ' + usos.join('; ') + '. Si dice uno de esos conceptos sin decir que lo compró o lo gastó, es de esa persona.\n' : '') +
    (l.length ? 'Personas con saldo abierto: ' + l.join('; ') + '.\n' : ''); };
/* se aplica una persona de la revisión con las mismas funciones de la hoja de Personas */
function personaVozAplicar(it){
  if (it.pt === 'debo' || it.pt === 'presto' || it.pt === 'guardo' || it.pt === 'preste') return deudaNuevaAplicar({ tipo:it.pt, persona:it.persona, amt:it.amount, acc:it.accountId, note:notaCanon(it.note || ''), date:it.date });
  const pl = personaBuscar(it.persona); if (!pl) return { err:'No encontré a ' + it.persona + ' en Personas.' };
  return personaPagoAplicar(pl.key, PT_K[it.pt], it.amount, it.accountId, it.date, notaCanon(it.note || ''));
}
function rvPersona(it, i){
  /* el comentario lo escribe la persona; Caudal solo sugiere el de su tipo con un toque (nunca lo pone ni lo cambia solo) */
  const sug = (it.persona || '').trim() && !(it.note || '').trim() ? notasPersonaHab(PT_K[it.pt] || it.pt, it.persona.trim(), null, '') : [];
  const cuenta = it.pt !== 'debo', lbl = { guardo:'¿En qué cuenta está?', presto:'¿A qué cuenta entró?', cobrar:'¿A qué cuenta llegó?', apartar:'Se queda en', devolver:'¿De qué cuenta sale?' }[it.pt] || '¿De qué cuenta sale?';
  const gente = personasLista().filter(p => p.key !== '_').map(p => '<option value="' + esc(p.nombre) + '"></option>').join('');
  return '<div class="rv' + (it.err ? ' bad' : '') + '"><select class="inp" data-rv="' + i + '" data-f="type" aria-label="Qué pasó">' + rvTipos(it) + '</select><div class="rv-top">' +
    '<div class="rv-amt"><span>$</span><input inputmode="numeric" class="num" data-rv="' + i + '" data-f="amount" value="' + (it.amount ? nf.format(it.amount) : '') + '" aria-label="Valor"></div>' +
    '<button class="x" data-rvdel="' + i + '" aria-label="Descartar">✕</button></div>' +
    '<input class="inp" data-rv="' + i + '" data-f="persona" value="' + esc(it.persona || '') + '" placeholder="¿Con quién?" list="rv-gente" autocomplete="off" autocapitalize="words" aria-label="Persona"><datalist id="rv-gente">' + gente + '</datalist>' +
    (cuenta ? '<div class="field"><span class="label">' + lbl + '</span><div class="cgrid">' + S.accounts.filter(a => !a.hidden && !esDeuda(a) && !isCard(a)).map(a => '<button type="button" class="ctile sm" data-rvacc="' + i + '" data-id="' + esc(a.id) + '" aria-pressed="' + (it.accountId === a.id) + '"><span class="nm">' + esc(accShort(a.id)) + '</span></button>').join('') + '</div></div>' : '') +
    '<input class="inp" data-rv="' + i + '" data-f="note" value="' + esc(it.note || '') + '" placeholder="Escribe tu comentario" aria-label="Comentario" autocapitalize="sentences">' +
    (sug.length ? '<div class="chips">' + sug.map(x => '<button type="button" class="chip" data-rvnota="' + i + '" data-rvtxt="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>' : '') +
    '<input class="inp" type="date" data-rv="' + i + '" data-f="date" value="' + it.date + '" aria-label="Fecha">' +
    (it.err ? '<span class="err" style="margin:0">' + esc(it.err) + '</span>' : '') + '</div>';
}
/* sugerencia de comentario en la revisión: solo se pone si la persona la toca */
document.addEventListener('click', e => { const b = e.target.closest('[data-rvnota]'); if (!b || !SM || !SM.items) return;
  const it = SM.items[+b.dataset.rvnota]; if (!it) return; it.note = b.dataset.rvtxt; if (it.type === 'gasto' || it.type === 'ingreso') it.categoryId = guess(it.note, it.type, learn()).cat || it.categoryId; drawReview(); });
