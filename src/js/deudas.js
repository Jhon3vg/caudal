/* Deudas: tres cuentas fijas en el grupo "Deudas"; cada deuda puede llevar la persona (t.persona).
   Por pagar: lo que alguien pagó por ti (un gasto en Por pagar) o plata de otra persona que tienes en tu
     cuenta (una transferencia de Por pagar a tu cuenta). Su saldo es negativo y resta de tu disponible:
     esa plata está en tu cuenta pero no es tuya.
   En pausa: lo que debes y no tienes en tus cuentas (un ajuste negativo en la cuenta "Deudas en pausa",
     que está apartada). No resta de tu disponible hasta que la pagas desde una de tus cuentas.
     Si te la prestaron y sí entró, es una transferencia de En pausa a tu cuenta (it.entro): sube tu saldo y tu disponible,
     no cuenta como ingreso del periodo y queda en lo que le debes. Se paga igual que cualquier otra deuda en pausa.
   Por cobrar: lo que prestaste. Está apartada: no suma a tu disponible hasta que te paguen.
   Los pagos son transferencias con src 'deuda' y auto = id de la deuda, para saber cuánto falta de cada una.
   Prestar plata de otra persona: el préstamo lleva t.de = nombre de la dueña. Esa plata sale de su parte en tu cuenta
     (no de la tuya), no resta de tu disponible y, cuando te pagan, vuelve a quedar como suya en la cuenta donde llega. */
const DEUDA = { pagar:{ name:'Por pagar', orden:900 }, cobrar:{ name:'Por cobrar', orden:901 }, pausa:{ name:'Deudas en pausa', orden:902 } };
const esDeuda = a => !!(a && a.debt);
const deudaAcc = k => S.accounts.find(a => a.debt === k) || null;
function deudaCrear(k){
  let a = deudaAcc(k); if (a) return a;
  a = { id:uid(), name:DEUDA[k].name, group:'Deudas', order:DEUDA[k].orden, hidden:false, debt:k };
  if (k === 'cobrar' || k === 'pausa') a.apart = true;
  S.accounts.push(a); return a;
}
/* disponible: cuentas visibles que no están apartadas (Por cobrar y En pausa lo están; Por pagar resta con su saldo negativo).
   Por pagar resta toda la plata de otros, así que se suma de vuelta la que no está en esas cuentas: la prestada y la que está en
   cuentas apartadas u ocultas (si no, se restaría dos veces) y la que gastaste, que es una deuda como
   las demás de Le debes: no resta hasta que la pagas. Siempre: disponible = lo tuyo en esas cuentas - lo que está en Por pagar */
const dispTotal = b => S.accounts.filter(a => !a.hidden && !a.apart).reduce((s, a) => s + (b[a.id] || 0), 0) + prestadoAjeno() + gastadoAjeno() + ajenaEn(a => !a || a.hidden || a.apart);
/* plata de otros que está en las cuentas que cumplen la condición */
const ajenaEn = f => { let s = 0; for (const p of ajenaPersonas().values()) for (const id in p.acc) if (f(accById(id))) s += p.acc[id]; return s; };
/* lo que debes: ya está comprometido aunque la plata siga en tu cuenta */
const debesTotal = b => { const P = deudaAcc('pagar'); return P ? Math.max(0, -(b[P.id] || 0)) : 0; };

/* color de un movimiento, para su aviso: con personas, el mismo de Le debes (rojo), Te deben (verde) y Tienes de otras personas (rosado). Devolver la suya va en blanco: ni entra ni sale plata tuya */
const TONO_CLASE = { debes:'sale', debo:'sale', presto:'sale', suya:'general', guardo:'personas', apartar:'personas', teDebe:'entra', preste:'entra' };
const tonoTx = t => !t ? 'general' : TONO_CLASE[movClase(t)] || ({ gasto:'sale', ingreso:'entra', transferencia:'movs' })[t.type] || 'general';
/* qué tipo de saldo con la persona es cada deuda: debes (le debes), suya (su plata la tienes tú), teDebe (te debe) */
const deudaClase = it => it.k === 'cobrar' ? 'teDebe' : it.guardo ? 'suya' : 'debes';
/* todas las deudas con sus abonos (de la más antigua a la más reciente); las abiertas son las que tienen saldo.
   Un abono puede ser de una sola deuda (auto = id de la deuda) o un pago por persona (auto = '*debes', '*suya' o '*teDebe'
   y persona): un solo movimiento que se reparte entre sus deudas de ese tipo, de la más vieja a la más nueva. */
let DCACHE = null;
/* devolver tiene dos casos: '*tiene' le devuelve la plata suya que tienes y '*usado' le paga la suya que gastaste (está en Le debes).
   Los dos bajan lo que te dejó; '*suya' es como se guardaba antes */
const PAGO_CLASE = { tiene:'suya', usado:'suya', gastada:'suya' };
/* gastaste plata de alguien y aceptaste debérsela (dueno.js): un solo movimiento de En pausa a Por pagar. Baja lo que tienes suyo y queda
   como deuda en pausa, igual que cualquier otra. Se guarda, no se calcula: Le debes siempre sube justo ese valor (pedido de Yeferson, 28 dic).
   lig = el gasto que la causó; no sale en Movimientos porque ahí ya está ese gasto */
const esGastada = t => t.src === 'deuda' && t.auto === '*gastada';
const gastadaTx = (causa, persona, v, ts) => ({ id:uid(), type:'transferencia', amount:v, date:causa.date, ts, accountId:deudaCrear('pausa').id, toAccountId:deudaCrear('pagar').id, note:causa.note || '', persona, src:'deuda', auto:'*gastada', lig:causa.id });
function deudasTodas(){
  const P = deudaAcc('pagar'), C = deudaAcc('cobrar'), Z = deudaAcc('pausa'); if (!P && !C && !Z) { DCACHE = null; return []; }
  /* firma de todos los movimientos (fecha, tipo, cuentas, valor, persona…): si algo cambia, se recalcula */
  let firma = S.transactions.length + ':' + S.accounts.length;
  { let h = 0; for (const x of S.transactions) { const s = x.id + x.date + x.type + x.amount + (x.accountId || '') + (x.toAccountId || '') + (x.auto || '') + (x.persona || '') + (x.de || '') + (x.pending ? 1 : 0) + (x.ts || 0) + (x.src || '') + (x.fund || '') + (x.lig || '') + (x.note || '');
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; } firma += ':' + h; }
  if (DCACHE && DCACHE.tx === S.transactions && DCACHE.firma === firma) return DCACHE.out;
  const abonos = {}, porPersona = [], sobra = [];
  for (const x of S.transactions) if (x.type === 'transferencia' && x.src === 'deuda') { if (x.auto && x.auto[0] === '*') { if (x.persona) porPersona.push(x); } else if (x.auto) (abonos[x.auto] = abonos[x.auto] || []).push(x); }
  const out = [];
  for (const t of S.transactions) {
    const guardo = !!P && t.type === 'transferencia' && t.accountId === P.id && t.src !== 'deuda';
    const k = P && ((t.type === 'gasto' && t.accountId === P.id) || guardo) ? 'pagar'
      : C && t.type === 'transferencia' && t.toAccountId === C.id && t.src !== 'deuda' ? 'cobrar'
      : Z && t.accountId === Z.id && ((t.type === 'ajuste' && t.amount < 0) || (t.type === 'transferencia' && (t.src !== 'deuda' || esGastada(t)))) ? 'pausa' : null;
    if (!k) continue;
    const monto = Math.abs(t.amount), ab = (abonos[t.id] || []).slice(), pagado = ab.reduce((a, x) => a + x.amount, 0);
    out.push({ t, k, guardo, entro:k === 'pausa' && t.type === 'transferencia' && !esGastada(t), usada:esGastada(t), monto, abonos:ab, pagado, falta:Math.max(0, monto - pagado) });
  }
  out.sort((a, b) => a.t.date.localeCompare(b.t.date) || (a.t.ts || 0) - (b.t.ts || 0));
  porPersona.sort((a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0));
  for (const x of porPersona) {
    const clase = PAGO_CLASE[x.auto.slice(1)] || x.auto.slice(1), quien = normP(x.persona); let resta = x.amount;
    for (const it of out) {
      if (resta <= 0) break;
      if (!it.falta || deudaClase(it) !== clase || normP(it.t.persona) !== quien) continue;
      const D = deudaAcc(it.k); if (!D || (clase === 'teDebe' ? x.accountId : x.toAccountId) !== D.id) continue;
      const parte = Math.min(resta, it.falta); resta -= parte;
      it.abonos.push(parte === x.amount ? x : { ...x, amount:parte, total:x.amount }); it.pagado += parte; it.falta -= parte;
    }
    if (resta > 0) sobra.push({ x, v:resta });
  }
  /* pagos que no caen en ninguna deuda: su deuda ya no existe o pagan de más. No se esconden: Personas los muestra */
  const ids = new Set(out.map(it => it.t.id));
  for (const id in abonos) if (!ids.has(id)) for (const x of abonos[id]) sobra.push({ x, v:x.amount });
  for (const it of out) if (it.pagado > it.monto) { const x = it.abonos[it.abonos.length - 1]; sobra.push({ x, v:it.pagado - it.monto }); }
  for (const it of out) it.abonos.sort((a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0));
  DCACHE = { tx:S.transactions, firma, out, sobra, aj:null };
  return out;
}
const deudaSobrantes = () => { deudasTodas(); return DCACHE ? DCACHE.sobra : []; };
const deudaItem = id => deudasTodas().find(x => x.t.id === id) || null;
/* de qué tipo es un movimiento con persona: debes | suya | teDebe | apartar | debo | presto | guardo | preste (null si no es con persona) */
function movClase(t, por){
  if (!t || !t.persona || esGastada(t)) return null;
  if (t.lig) return 'apartar';
  if (t.src === 'deuda') { if (t.auto && t.auto[0] === '*') return t.auto === '*usado' ? 'debes' : PAGO_CLASE[t.auto.slice(1)] || t.auto.slice(1); const it = t.auto && (por ? por.get(t.auto) : deudaItem(t.auto)); return it ? deudaClase(it) : null; }
  const P = deudaAcc('pagar'), C = deudaAcc('cobrar'), Z = deudaAcc('pausa');
  if (t.type === 'ajuste' && Z && t.accountId === Z.id) return 'debo';
  if (t.type === 'transferencia' && Z && t.accountId === Z.id) return 'presto';
  if (t.type === 'transferencia' && P && t.accountId === P.id) return 'guardo';
  if (t.type === 'transferencia' && C && t.toAccountId === C.id) return 'preste';
  return null;
}
const deudasAbiertas = () => deudasTodas().filter(x => x.falta > 0);
/* plata de cada persona que tienes: { clave: { nombre, suya, fuera, usado, acc:{ id:v } } }.
   suya: lo que aún no le devuelves (lo mismo que dice Personas). Siempre se cumple suya = cuentas + fuera + usado:
     acc:    dónde está. Se sigue movimiento por movimiento, en orden: entra en la cuenta donde la recibiste; lo que gastas
             o sacas de una cuenta sale primero de tu plata, y solo cuando tu parte no alcanza toca la de otros: si es
             una transferencia a otra de tus cuentas, su plata se mueve con ella; si no, queda como usada.
     fuera:  lo que de su plata prestaste y aún no te pagan. Cuando te pagan, vuelve a ser suya en la cuenta donde llega.
     usado:  lo que de su plata gastaste: en Personas es algo que Le debes, no plata suya que tengas (pedido de Yeferson, 28 dic).
     deuda:  de qué movimientos viene lo usado y cuánto falta de cada uno.  movs: cuándo cambió de cuenta, para su historial. */
function ajenaPersonas(){
  const items = deudasTodas(); if (DCACHE && DCACHE.aj) return DCACHE.aj;
  const m = new Map(), suyaDe = new Map();
  for (const it of items) if (it.guardo && it.falta) { const k = normP(it.t.persona) || '_'; suyaDe.set(k, (suyaDe.get(k) || 0) + it.falta); }
  const prestamo = new Map(), deTx = new Map(); /* préstamos hechos con plata de otros; pago → partes por deuda */
  for (const it of items) { if (it.k === 'cobrar' && it.t.de) prestamo.set(it.t.id, it); for (const a of it.abonos) (deTx.get(a.id) || deTx.set(a.id, []).get(a.id)).push({ it, v:a.amount }); }
  const guarda = new Map(items.filter(it => it.guardo).map(it => [it.t.id, it]));
  if (!guarda.size) return m;
  const per = n => { const k = normP(n) || '_'; if (!m.has(k)) m.set(k, { nombre:(n || '').trim(), suya:0, fuera:0, usado:0, acc:{}, usos:[], movs:[], deuda:[], presta:0, mio:0, antes:0, tot:0 }); return m.get(k); };
  const propia = id => { const a = accById(id); return !!a && !esDeuda(a) && !isCard(a); };
  const bal = {}, held = {}; /* held[cuenta] = Map(clave → valor) */
  const H = id => held[id] || (held[id] = new Map()), totH = id => { let s = 0; for (const v of H(id).values()) s += v; return s; };
  const sacar = (id, k, v) => { const h = H(id), q = Math.min(v, h.get(k) || 0); if (q) h.set(k, (h.get(k) || 0) - q); return q; };
  /* baja lo usado y dice de qué gasto era: r es lo que falta de cada uno. Lo pagado o repuesto se descuenta del más viejo al más nuevo,
     así un gasto ya saldado nunca deja cupo para que un cambio de dueño suelto se lleve uno nuevo (error del 28 dic) */
  const baja = (p, v, cual) => { v = Math.min(v, p.usado); p.usado -= v; let r = v; for (const u of p.usos) { if (r <= 0) break; if (cual && !cual(u)) continue; const z = Math.min(r, u.r); u.r -= z; r -= z; } return v; };
  /* quita v de la plata de una persona. Lo que gastaste de la suya (usado) solo baja al pagárselo ('*usado') o si le devolviste más
     de lo que tenías: así, lo que aceptaste deber nunca desaparece de Le debes por devolverle otra parte.
     Lo que sobre de una devolución se recuerda, para no contar dos veces su plata: si parte estaba prestada, ese préstamo pasa a ser
     tuyo (mio); si la devolución quedó anotada antes de que la recibieras, se descuenta al recibirla (antes) */
  const quitarPersona = (k, v, id, t) => { const p = m.get(k), auto = t.auto;
    if (auto === '*gastada') { let r = v; for (const u of p.usos) if (u.id === t.lig) { const z = Math.min(r, u.r); u.v -= z; r -= baja(p, z, x => x === u); } v = r; } /* ya es una deuda guardada: no se muestra dos veces */
    const usado = () => { v -= baja(p, v); };
    if (auto === '*usado' || auto === '*gastada') usado();
    /* de sus cuentas solo sale lo que sobra frente a lo que tienes suyo (tot): quitarle más la dejaba como debida otra vez */
    if (auto === '*usado') { let hay = p.usado + p.presta - p.mio; for (const c in held) hay += held[c].get(k) || 0; v = Math.max(0, Math.min(v, hay - p.tot));
      for (const c in held) { const q = Math.min(v, (held[c].get(k) || 0), Math.max(0, totH(c) - Math.max(0, bal[c] || 0))); if (q > 0) v -= sacar(c, k, q); } id = null; }
    if (id) v -= sacar(id, k, v);
    for (const c of Object.keys(held).sort((a, b) => (held[b].get(k) || 0) - (held[a].get(k) || 0))) { if (v <= 0) break; v -= sacar(c, k, v); }
    usado(); if (auto === '*gastada') return; const l = Math.max(0, Math.min(v, p.presta - p.mio)); p.mio += l; p.antes += v - l; };
  /* su plata pasó de una cuenta a otra. Si es la segunda parte del mismo movimiento (lig), se junta en un solo paso */
  const movio = (t, k, v, de, a) => { const por = t.src === 'repone' || t.lig ? 'pago' : t.src === 'dueno' ? 'acomodo' : 'transf', l = m.get(k).movs, x = t.lig && de && l.find(z => z.id === t.lig && z.a === de && z.v > 0);
    if (x) { const q = Math.min(x.v, v); x.v -= q; l.push({ id:t.id, d:t.date, ts:t.ts || 0, v:q, de:x.de, a, por }); v -= q; }
    if (v > 0 && de !== a) l.push({ id:t.id, d:t.date, ts:t.ts || 0, v, de, a, por }); };
  const tx = S.transactions.slice().sort((a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0));
  /* cada cambio de dueño solo vale para el pago que lo causó (lig). Los guardados antes no llevan lig: valen para lo que ya
     existía al guardarlos, con un margen de 2 s, porque algunos quedaron con hora anterior a la de su pago; lo que en su momento
     no encontró qué mover se completa al terminar el día. Sin este límite, el cambio suelto de un pago borrado se pegaba al
     siguiente y anulaba "Usar la plata de" (error del 28 dic) */
  let espera = [], diaEn = ''; const ids = new Set(S.transactions.map(t => t.id));
  const suyo = (t, x) => t.lig ? x.id === t.lig : x.ts <= (t.ts || 0) + 2000;
  const acomodar = (t, a, tarde) => { const k = normP(t.de); if (!m.has(k) || !propia(t.fund) || (t.lig && !ids.has(t.lig))) return 0; let q; const suma = l => l.reduce((s, x) => s + x.v, 0);
    if (t.src === 'dueno') { const h0 = H(t.accountId).get(k) || 0; q = Math.min(a, h0, tarde ? suma(m.get(k).movs.filter(x => x.a === t.accountId && x.ts >= (t.ts || 0) && suyo(t, x))) : a); H(t.accountId).set(k, h0 - q); }
    else { const p = m.get(k); q = Math.min(a, p.usado); if (t.note === NOTA_ACOMODO) q = Math.min(q, p.usos.reduce((s, x) => s + (suyo(t, x) ? x.r : 0), 0)); else baja(p, q); }
    if (q) { const h = H(t.fund), p = m.get(k); h.set(k, (h.get(k) || 0) + q);
      if (t.src === 'dueno') movio(t, k, q, t.accountId, t.fund);
      else if (t.note !== NOTA_ACOMODO) p.movs.push({ id:t.id, d:t.date, ts:t.ts || 0, v:q, a:t.fund, ap:true, nota:t.note }); /* la apartaste después para pagarle */
      else { let r = q; for (let i = p.usos.length - 1; i >= 0 && r > 0; i--) { const u = p.usos[i], z = suyo(t, u) ? Math.min(r, u.r) : 0; if (!z) continue; u.v -= z; r -= baja(p, z, x => x === u); movio(t, k, z, u.acc, t.fund); } /* pagaste con tu plata: ese gasto no fue con la suya, solo cambió de cuenta */
        if (r) movio(t, k, r, null, t.fund); } }
    desborde(t.fund, null, t); return a - q; };
  const cerrarDia = () => { const l = espera; espera = []; for (const [t, a] of l) acomodar(t, a, true); };
  for (const t of tx) {
    if (t.date !== diaEn) { cerrarDia(); diaEn = t.date; }
    const a = t.amount;
    if (t.type === 'transferencia' && t.pending) continue;
    /* acomodo (dueno.js): su plata pasa de una cuenta a otra sin que cambie ningún saldo, o repones la que usaste */
    if (t.src === 'dueno' || t.src === 'repone') { const falta = acomodar(t, a); if (falta > 0 && (t.src === 'dueno' || t.note === NOTA_ACOMODO)) espera.push([t, falta]); continue; } /* apartar no espera: se llevaría una deuda nueva */
    /* transferencia en la que dijiste de quién era la plata que pasabas (Acomodar › La paso en el banco) */
    if (t.type === 'transferencia' && t.de && t.src !== 'deuda' && propia(t.accountId) && propia(t.toAccountId)) { const k = normP(t.de), h0 = H(t.accountId).get(k) || 0, q = Math.min(a, h0); H(t.accountId).set(k, h0 - q);
      bal[t.accountId] = (bal[t.accountId] || 0) - a; bal[t.toAccountId] = (bal[t.toAccountId] || 0) + a; if (q) { const h = H(t.toAccountId); h.set(k, (h.get(k) || 0) + q); if (m.has(k)) movio(t, k, q, t.accountId, t.toAccountId); }
      desborde(t.accountId, t.toAccountId, t); continue; }
    /* recibiste plata de alguien */
    if (guarda.has(t.id)) { const p = per(t.persona), ya = Math.min(a, p.antes), v = a - ya; p.antes -= ya; p.tot += a; bal[t.toAccountId] = (bal[t.toAccountId] || 0) + a;
      if (propia(t.toAccountId)) { const h = H(t.toAccountId), k = normP(p.nombre) || '_'; h.set(k, (h.get(k) || 0) + v); } else p.usado += v; /* entró a una tarjeta: no la tienes, se la debes */
      continue; }
    /* devolviste su plata, o te pagaron un préstamo hecho con plata de otros */
    const partes = deTx.get(t.id);
    if (partes) {
      if (propia(t.accountId)) bal[t.accountId] = (bal[t.accountId] || 0) - a;
      if (propia(t.toAccountId)) bal[t.toAccountId] = (bal[t.toAccountId] || 0) + a;
      let resto = a;
      for (const { it, v } of partes) {
        if (it.guardo) { resto -= v; per(it.t.persona).tot -= v; quitarPersona(normP(it.t.persona) || '_', v, t.accountId, t); }
        else if (prestamo.has(it.t.id) && propia(t.toAccountId)) { resto -= v; const k = normP(it.t.de), p = per(it.t.de), mio = Math.min(v, p.mio), h = H(t.toAccountId); p.mio -= mio; p.presta -= v; h.set(k, (h.get(k) || 0) + v - mio); }
      }
      if (propia(t.accountId)) desborde(t.accountId, null, t);
      continue;
    }
    /* prestaste plata de otra persona */
    if (prestamo.has(t.id)) { bal[t.accountId] = (bal[t.accountId] || 0) - a; const k = normP(t.de); { const p = per(t.de); p.presta += a; let v = a - sacar(t.accountId, k, a);
        for (const c of Object.keys(held)) { if (v <= 0) break; v -= sacar(c, k, v); } const u = baja(p, v); p.mio += v - u; }
      desborde(t.accountId, null, t); continue; }
    /* todo lo demás: entradas suman; salidas toman primero tu plata */
    const sale = t.type === 'gasto' ? t.accountId : t.type === 'transferencia' ? t.accountId : t.type === 'ajuste' && a < 0 ? t.accountId : null;
    const entra = t.type === 'ingreso' || (t.type === 'ajuste' && a > 0) ? t.accountId : t.type === 'transferencia' ? t.toAccountId : null;
    const v = Math.abs(a);
    if (sale) bal[sale] = (bal[sale] || 0) - v;
    if (entra) bal[entra] = (bal[entra] || 0) + v;
    if (sale && propia(sale)) desborde(sale, t.type === 'transferencia' && propia(t.toAccountId) ? t.toAccountId : null, t);
  }
  cerrarDia();
  /* si en una cuenta queda menos plata que la de otros, lo que falta salió con este movimiento: va a la cuenta destino o queda como usado */
  function desborde(id, destino, por){
    const tot = totH(id), sobra = tot - Math.max(0, bal[id] || 0); if (sobra <= 0) return;
    for (const [k, v] of H(id)) { if (!v) continue; const q = Math.round(sobra * v / tot); H(id).set(k, v - q);
      if (destino) { const h = H(destino); h.set(k, (h.get(k) || 0) + q); if (q && por && m.has(k)) movio(por, k, q, id, destino); } else if (m.has(k)) { m.get(k).usado += q; if (q && por) m.get(k).usos.push({ id:por.id, v:q, r:q, d:por.date, ts:por.ts || 0, nota:por.note || '', acc:id }); } }
  }
  /* cuadre final con lo que dice Personas: nunca se pierde ni se inventa plata de otros */
  for (const [k, p] of m) {
    p.suya = suyaDe.get(k) || 0;
    p.fuera = Math.min(p.suya, items.filter(it => it.k === 'cobrar' && it.t.de && normP(it.t.de) === k).reduce((s, it) => s + it.falta, 0) - p.mio); if (p.fuera < 0) p.fuera = 0;
    for (const id in held) { const v = held[id].get(k) || 0; if (v > 0) p.acc[id] = v; }
    let enCuentas = Object.values(p.acc).reduce((s, v) => s + v, 0), dif = enCuentas + p.fuera + p.usado - p.suya;
    if (dif > 0) { /* si aún sobrara algo, sale de lo que tienes suyo, no de lo que le debes */
      for (const id of Object.keys(p.acc).sort((a, b) => p.acc[a] - p.acc[b])) { if (dif <= 0) break; const q = Math.min(dif, p.acc[id]); p.acc[id] -= q; dif -= q; if (!p.acc[id]) delete p.acc[id]; }
      const f = Math.min(dif, p.fuera); p.fuera -= f; dif -= f; p.usado = Math.max(0, p.usado - dif); }
    else if (dif < 0) p.usado += -dif;
    if (!p.suya && !p.fuera) m.delete(k);
  }
  /* en ninguna cuenta puede haber más plata de otros que saldo (pasa si entró a una cuenta en negativo): lo que no cabe queda por reponer */
  const b = balances(), en = {}; for (const p of m.values()) for (const id in p.acc) en[id] = (en[id] || 0) + p.acc[id];
  for (const id in en) { let x = en[id] - Math.max(0, b[id] || 0); for (const p of m.values()) { if (x <= 0) break; const q = Math.min(x, p.acc[id] || 0); if (!q) continue; p.acc[id] -= q; p.usado += q; x -= q; if (!p.acc[id]) delete p.acc[id]; } }
  for (const [k, p] of m) { let r = p.usado; p.usos = p.usos.filter(u => u.v > 0); p.movs = p.movs.filter(x => x.v > 0);
    for (let i = p.usos.length - 1; i >= 0; i--) { const u = p.usos[i], falta = Math.min(r, u.r); r -= falta; p.deuda.push({ ...u, falta }); }
    if (r > 0) { const g = items.find(it => it.guardo && it.falta && (normP(it.t.persona) || '_') === k); p.deuda.push({ id:null, v:r, falta:r, d:g ? g.t.date : iso(new Date()), ts:g ? (g.t.ts || 0) + 1 : 0, nota:'' }); } }
  if (DCACHE) DCACHE.aj = m;
  return m;
}
/* lo prestado con plata de otros y aún sin cobrar: no es tuyo, así que no sale de tu disponible */
const prestadoAjeno = () => { let s = 0; for (const x of ajenaPersonas().values()) s += x.fuera; return s; };
/* su plata que gastaste: está en Le debes */
const gastadoAjeno = () => { let s = 0; for (const x of ajenaPersonas().values()) s += x.usado; return s; };
/* plata de otras personas que está dentro de cada cuenta: { id: { v, quien:[nombres] } } */
function ajenaPorCuenta(){
  const m = {};
  for (const p of ajenaPersonas().values()) for (const id in p.acc) { if (!p.acc[id]) continue;
    const x = m[id] = m[id] || { v:0, quien:[] }; x.v += p.acc[id]; if (p.nombre && !x.quien.some(q => normP(q) === normP(p.nombre))) x.quien.push(p.nombre); }
  return m;
}
/* totales de la plata de otros que tienes: suya = cuentas + prestada (lo mismo que suma Personas). Lo usado va aparte: está en Le debes */
function ajenaTotales(){
  const r = { suya:0, cuentas:0, fuera:0, usado:0 };
  for (const p of ajenaPersonas().values()) { r.suya += p.suya - p.usado; r.fuera += p.fuera; r.usado += p.usado; for (const id in p.acc) r.cuentas += p.acc[id]; }
  return r;
}
/* cuánto de la plata de una persona puedes prestar (lo suyo que está en tus cuentas), y en qué cuenta está más */
function ajenaLibre(nombre){
  const x = ajenaPersonas().get(normP(nombre)); if (!x) return { v:0, acc:null };
  const ids = Object.keys(x.acc).filter(id => x.acc[id] > 0).sort((a, b) => x.acc[b] - x.acc[a]);
  return { v:ids.reduce((s, id) => s + x.acc[id], 0), acc:ids[0] || null };
}
const deudaConcepto = t => t.note || (t.type === 'gasto' ? catPath(t.categoryId) : t.type === 'ajuste' ? 'Deuda' : 'Préstamo');
/* el comentario que Caudal pone solo ya nombra a la persona: no se repite */
const deudaAuto = t => !!(t.persona && t.note && normP(t.note).includes(normP(t.persona)));
const deudaNombre = t => t.persona ? t.persona + (t.note && !deudaAuto(t) ? ' · ' + t.note : '') : deudaConcepto(t);
/* comentario sugerido para cada movimiento con personas: uno por tipo, con el nombre, para reconocer de un vistazo qué fue.
   Solo se sugiere (botón bajo el campo): el comentario lo escribe o elige la persona y se guarda tal cual. */
const NOTA_TIPO = { debes:'Pago a', suya:'Devolución a', teDebe:'Pago de', apartar:'Apartado para', debo:'Deuda con', presto:'Préstamo de', guardo:'Plata de', preste:'Préstamo a' };
const notaPersona = (k, n, de) => (NOTA_TIPO[k] || 'Pago a') + ' ' + (n || '').trim() + (k === 'preste' && de ? ' (plata de ' + de + ')' : '');
function deudaPagoNota(it){
  const n = (it.t.persona || '').trim(), c = deudaAuto(it.t) ? '' : it.t.note || '';
  return n ? notaPersona(deudaClase(it), n) : 'Pago ' + (c || (it.k === 'cobrar' ? 'préstamo' : it.guardo ? 'devolución' : 'deuda'));
}
/* comentario sugerido de una deuda nueva */
const deudaNuevaNota = (tipo, n, de) => notaPersona(tipo, n, de);
/* mantenimiento de los movimientos con personas guardados antes, sin cambiar ningún valor ni ningún comentario
   (los comentarios los decide la persona; Caudal ya no los reescribe):
   un pago por persona que quedó partido en varios movimientos (mismo momento, persona, cuentas y tipo) → un solo movimiento
      con la suma; Caudal lo reparte igual que antes, de la deuda más vieja a la más nueva. */
function deudaNotasViejas(){
  let cambio = false;
  const por = new Map(deudasTodas().map(it => [it.t.id, it]));
  const grupos = new Map();
  for (const x of S.transactions) {
    const it = x.type === 'transferencia' && x.src === 'deuda' && x.persona && x.auto && x.auto[0] !== '*' ? por.get(x.auto) : null; if (!it) continue;
    const g = [normP(x.persona), x.date, x.accountId, x.toAccountId, deudaClase(it)].join('|');
    (grupos.get(g) || grupos.set(g, []).get(g)).push(x);
  }
  for (const [g, l] of grupos) {
    if (l.length < 2) continue;
    l.sort((a, b) => (a.ts || 0) - (b.ts || 0));
    /* solo los creados juntos por el botón de pago por persona (milisegundos seguidos) */
    const bloques = []; for (const x of l) { const u = bloques[bloques.length - 1]; if (u && (x.ts || 0) - (u[u.length - 1].ts || 0) <= 50) u.push(x); else bloques.push([x]); }
    for (const b of bloques) { if (b.length < 2) continue;
      const [primero, ...resto] = b, clase = g.split('|')[4], quitar = new Set(resto.map(x => x.id));
      primero.amount = b.reduce((s, x) => s + x.amount, 0); primero.auto = '*' + clase; /* el comentario se queda como estaba */
      S.transactions = S.transactions.filter(x => !quitar.has(x.id)); cambio = true; }
  }
  return cambio;
}
/* qué dice cada fila según el caso */
const deudaVerbo = it => it.k === 'cobrar' ? 'Te debe' : it.guardo ? 'Es suya, la tienes tú' : it.entro ? 'Le debes · te prestó' : it.usada ? 'Le debes · usaste su plata' : it.k === 'pausa' ? 'Le debes · en pausa' : 'Le debes';
const deudaBoton = it => it.k === 'cobrar' ? 'Me pagó' : it.guardo ? 'Devolver' : 'Pagar';

/* ----- un préstamo descuenta del presupuesto del rubro de donde salió (su categoryId apunta al rubro).
   Si te pagan dentro del mismo periodo, el rubro recupera lo que te devolvieron. ----- */
const esPrestamo = t => t.type === 'transferencia' && t.src !== 'deuda' && esDeuda(accById(t.toAccountId)) && accById(t.toAccountId).debt === 'cobrar';
function prestamoEnPeriodo(t, p){
  if (!t.categoryId || !esPrestamo(t) || !inP(t, p)) return 0;
  const it = deudaItem(t.id), devuelto = it ? it.abonos.filter(x => inP(x, p)).reduce((a, x) => a + x.amount, 0) : 0;
  return Math.max(0, t.amount - devuelto);
}
/* cuánto cuenta un movimiento en el rubro que le corresponde: gastos (salvo los pagados con Excedentes) y préstamos */
function enRubro(t, pl, p){
  if (t.type === 'gasto') return pagaExc(t, pl, p) ? 0 : t.amount;
  return prestamoEnPeriodo(t, p);
}

/* filas de deudas abiertas con su botón de pago (Cuentas e Inicio) */
const deudaFilas = ab => '<div>' + ab.map(it => { const { t, falta, pagado, monto } = it;
  return '<div class="set deuda"><button class="t" data-dver="' + esc(t.id) + '"><b>' + esc(deudaNombre(t)) + '</b><span>' + deudaVerbo(it) + ' · ' + fmtShort(parseISO(t.date)) + (pagado ? ' · abonado ' + money(pagado) + ' de ' + money(monto) : '') + '</span></button>' +
  '<span class="num">' + money(falta) + '</span><button class="pill solid" data-dpay="' + esc(t.id) + '">' + deudaBoton(it) + '</button></div>'; }).join('') + '</div>';

/* personas ya usadas, de la más reciente a la más vieja, para elegirlas con un toque */
const personasUsadas = () => { const v = new Map(); for (const t of S.transactions.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0))) if (t.persona) { const k = t.persona.trim().toLowerCase(); if (!v.has(k)) v.set(k, t.persona.trim()); } return [...v.values()].slice(0, 8); };

/* ----- tarjeta en Inicio, encima del saldo: revisar deudas antes del cierre del periodo.
   Sale siempre que haya deudas abiertas; sin deudas, solo en los últimos 5 días como confirmación. ----- */
/* cuántas cuentas pendientes con personas: una por persona y por tipo (le debes, tienes suyo, te debe), no una por cada movimiento */
function deudasConteo(){
  const l = personasLista().filter(p => p.key !== '_'), n = l.reduce((a, p) => a + (p.debes > 0) + (p.suya > 0) + (p.teDebe > 0), 0), g = l.filter(personaAbierta).length;
  return n + (n === 1 ? ' pendiente' : ' pendientes') + ' · ' + g + (g === 1 ? ' persona' : ' personas');
}
/* aviso en Personas en los últimos días del periodo: paga o cobra antes del cierre */
function deudasCierre(){
  const p = period(0), ab = deudasAbiertas(), today = iso(new Date());
  const faltan = Math.round((parseISO(p.e) - parseISO(today)) / 864e5) + 1;
  if (!ab.length || faltan > 5) return '';
  return '<div class="banner"><span><b>' + (faltan === 1 ? 'Hoy cierra el periodo' : 'Faltan ' + faltan + ' días para el cierre') + '.</b> Paga o cobra lo pendiente para que el sobrante del periodo sea real.</span></div>';
}

/* ----- hoja de Por pagar o Por cobrar: cada concepto por separado, con su propio pago ----- */
function deudaCuentaSheet(k){
  const pagar = k !== 'cobrar', todas = deudasTodas().filter(x => x.k === k), ab = todas.filter(x => x.falta), sal = todas.filter(x => !x.falta).reverse();
  const h = '<div class="sheet-h"><b id="sheet-title">' + DEUDA[k].name + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + (pagar ? 'Debes en total' : 'Te deben en total') + '</span><div class="tile-v num">' + money(ab.reduce((a, x) => a + x.falta, 0)) + '</div>' +
    '<span class="tile-s">' + (ab.length ? ab.length + (ab.length === 1 ? ' concepto abierto' : ' conceptos abiertos') + '. Cada uno se ' + (pagar ? 'paga' : 'cobra') + ' por separado, completo o por abonos.' : 'No hay conceptos abiertos.') + '</span></section>' +
    (ab.length ? deudaFilas(ab) : '') +
    (sal.length ? '<div class="pgroup">Saldadas<span class="num">' + sal.length + '</span></div><div>' + sal.slice(0, 10).map(({ t }) => '<div class="set deuda"><button class="t" data-dver="' + esc(t.id) + '"><b>' + esc(deudaNombre(t)) + '</b><span>' + money(Math.abs(t.amount)) + ' · ' + fmtShort(parseISO(t.date)) + '</span></button><span class="pos">✓</span></div>').join('') + '</div>' : '') +
    '<button class="btn ghost block" data-dnueva="' + k + '">+ Nueva deuda</button></div>';
  if ($('#sheet').hidden) openSheet(h, 'personas'); else hojaTono('personas').innerHTML = '<div class="grab"></div>' + h;
}

/* ----- detalle de una deuda: concepto, abonos con fecha y cuenta, y lo que falta ----- */
function deudaVerSheet(id){
  const it = deudasTodas().find(x => x.t.id === id); if (!it) return;
  const { t, k, abonos, pagado, falta, monto } = it, pagar = k !== 'cobrar';
  const h = '<div class="sheet-h"><b id="sheet-title">' + esc(deudaNombre(t)) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + (falta ? (pagar ? 'Te falta pagar' : 'Te falta recibir') : 'Saldada ✓') + '</span><div class="tile-v num">' + money(falta || monto) + '</div>' +
    '<span class="tile-s">' + (it.guardo ? 'Plata de otra persona' : it.entro ? 'Te prestó y llegó a ' + esc(accShort(t.toAccountId)) + ', deuda' : pagar ? 'Deuda' : 'Préstamo' + (t.de ? ' con plata de ' + esc(t.de) + ',' : '')) + ' de ' + money(monto) + ' del ' + fmtShort(parseISO(t.date)) + (pagado ? ' · abonado ' + money(pagado) : '') + '</span></section>' +
    '<div><span class="label">Abonos</span>' + (abonos.length ? abonos.map(x => esGastada(x) ? '<div class="set"><div class="t"><b class="num">' + money(x.amount) + '</b><span>' + fmtShort(parseISO(x.date)) + ' · la usaste y quedó en Le debes</span></div></div>' : '<div class="set"><div class="t"><b class="num">' + money(x.amount) + '</b><span>' + fmtShort(parseISO(x.date)) + ' · ' + (pagar ? 'desde ' : 'a ') + esc(accShort(pagar ? x.accountId : x.toAccountId)) + '</span></div><button class="pill" data-tx="' + esc(x.id) + '">Editar</button></div>').join('') : '<p class="note" style="padding:0">Aún no hay abonos.</p>') + '</div>' +
    (falta ? '<button class="btn accent block" data-dpay="' + esc(t.id) + '">' + (it.guardo ? 'Registrar que se la devolviste' : pagar ? 'Registrar un pago' : 'Registrar lo que te pagaron') + '</button>' : '') +
    '<p class="note" style="padding:0">Puedes pagar el total o abonar por partes; cada abono queda aquí con su fecha.</p></div>';
  if ($('#sheet').hidden) openSheet(h, 'personas'); else hojaTono('personas').innerHTML = '<div class="grab"></div>' + h;
}

/* ----- pagar una deuda o registrar que te pagaron (también pagos parciales) ----- */
let DP = null;
function deudaPagarSheet(id){
  const it = deudasAbiertas().find(x => x.t.id === id); if (!it) return toast('Esa deuda ya está saldada');
  const pl = planFor(period(0)), pref = (pl && pl.from) || lastAccount();
  DP = { it, acc:accById(pref) && !esDeuda(accById(pref)) ? pref : null };
  deudaPagarDraw();
}
function deudaPagarDraw(){
  const { it, acc } = DP, pagar = it.k !== 'cobrar';
  const b = balances(), aj = ajenaPorCuenta(b), opts = cuentasElegibles(b, acc).filter(a => !isCard(a));
  const h = '<div class="sheet-h"><b id="sheet-title">' + (it.guardo ? 'Devolver su plata' : pagar ? 'Pagar deuda' : 'Te pagaron') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form dpay">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + esc(deudaNombre(it.t)) + '</span><div class="tile-v num">' + money(it.falta) + '</div><span class="tile-s">' + (it.guardo ? 'Te falta devolver' : pagar ? 'Te falta pagar' : 'Te falta recibir') + (it.pagado ? ' · ya van ' + money(it.pagado) + ' de ' + money(it.monto) : '') + '</span></section>' + (it.t.de ? '<p class="note" style="padding:0;margin:0">Era plata de ' + esc(it.t.de) + ': lo que te pague vuelve a quedar como suya en la cuenta donde llegue.</p>' : '') +
    '<div class="field"><label class="label" for="dp-amt">Valor</label><div class="amount" style="padding:10px 16px"><span>$</span><input id="dp-amt" inputmode="numeric" class="num" value="' + nf.format(it.falta) + '" style="font-size:28px"></div></div>' +
    '<div class="field"><span class="label">' + (pagar ? 'Sale de' : 'Llega a') + '</span><div class="cgrid">' + opts.map(a => cuentaTile(a, 'data-dpacc="' + esc(a.id) + '"', acc === a.id, b, aj)).join('') + '</div></div>' +
    (it.t.persona ? notaPersonaCampo('dp-note', deudaClase(it), it.t.persona, DP.note) : '<div class="field"><label class="label" for="dp-note">Comentario</label><input class="inp" id="dp-note" value="' + esc(DP.note || '') + '" placeholder="Ej. ' + esc(deudaPagoNota(it)) + '" autocomplete="off"></div>') +
    '<div class="err" id="dp-err"></div><button class="btn accent block" type="button" data-dpgo>Registrar</button></div>';
  if ($('#sheet').hidden) openSheet(h, 'personas'); else hojaTono('personas').innerHTML = '<div class="grab"></div>' + h;
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.dpay) { e.stopPropagation(); return deudaPagarSheet(d.dpay); }
  if (d.dver) { e.stopPropagation(); return deudaVerSheet(d.dver); }
  if (d.dsal !== undefined) { e.stopPropagation(); ui.dsal = !ui.dsal; return render(); }
  if (!DP || !el.closest('.dpay')) return;
  if (d.dpacc) { e.stopPropagation(); const v = $('#dp-amt').value; DP.note = ($('#dp-note') || {}).value || ''; DP.acc = d.dpacc; deudaPagarDraw(); $('#dp-amt').value = v; return; }
  if (d.dpgo !== undefined) { e.stopPropagation();
    const v = leerPesos($('#dp-amt').value), { it } = DP, err = m => { $('#dp-err').textContent = m; };
    if (!v) return err('Escribe el valor.'); if (v > it.falta) return err('Es más de lo que falta (' + money(it.falta) + ').'); if (!DP.acc) return err('Elige la cuenta.');
    const nota = notaPersonaLeer('dp-note'); if (!nota) return err('Escribe el comentario.');
    const D = deudaAcc(it.k), pagar = it.k !== 'cobrar', cuenta = DP.acc;
    const e2 = conReglas(() => { S.transactions.push({ id:uid(), type:'transferencia', amount:v, date:iso(new Date()), ts:Date.now(), accountId:pagar ? cuenta : D.id, toAccountId:pagar ? D.id : cuenta,
        note:nota, src:'deuda', auto:it.t.id, ...(it.t.persona ? { persona:it.t.persona } : {}) }); },
      () => { sortTx(S); save(); DP = null; closeSheet(); render(); dpVolver();
        toast(v === it.falta ? (it.guardo ? 'Plata devuelta' : pagar ? 'Deuda pagada' : 'Préstamo saldado') : 'Abono registrado · faltan ' + money(it.falta - v), 0, TONO_CLASE[deudaClase(it)]); },
      { libres:it.guardo ? [normP(it.t.persona)] : [] });
    if (e2) err(e2); return; }
}, true);
document.addEventListener('input', e => { if (e.target.id === 'dp-amt') pesosCampo(e.target); });

/* en el formulario de préstamo: de qué presupuesto sale (se guarda como la categoría del rubro) */
function deudaRubro(){
  const pl = planFor(periodFor(F.date || iso(new Date()))); if (!pl) return '';
  const its = pl.items.filter(i => isGastoItem(i) && !isFijo(i)); if (!its.length) return '';
  const sel = F.parent ? itemOfCat(pl, F.sub || F.parent) : null;
  return '<div class="field"><span class="label">¿De qué presupuesto sale?</span><div class="chips">' +
    its.map(i => '<button type="button" class="chip" data-frub="' + esc(i.id) + '" aria-pressed="' + (sel === i) + '">' + esc(i.name) + '</button>').join('') +
    '<button type="button" class="chip" data-frub="" aria-pressed="' + (!!F.rubNo) + '">Ninguno</button></div>' +
    '<span class="tile-s">Mientras esté prestado, lo descuenta de ese presupuesto. Si te pagan en este mismo periodo, lo recupera.</span></div>';
}
/* último rubro usado en un préstamo, para proponerlo de una vez */
const ultimoRubroPrestamo = () => { const t = S.transactions.find(x => esPrestamo(x) && x.categoryId); return t ? t.categoryId : null; };
document.addEventListener('click', e => {
  const el = e.target.closest('[data-frub]'); if (!el || !F) return; e.stopPropagation(); syncForm();
  const pl = planFor(periodFor(F.date || iso(new Date()))), it = pl && pl.items.find(i => i.id === el.dataset.frub);
  F.parent = it ? it.cats[0] : null; F.sub = null; F.rubNo = !it; drawForm();
}, true);

/* ----- en el formulario: "Lo pagó otra persona" (gasto) y "Es un préstamo" (transferencia) ----- */
function deudaToggle(){
  if (F.type === 'gasto') { const on = esDeuda(accById(F.accountId));
    return '<button type="button" class="pill pendt" data-fdeuda aria-pressed="' + on + '">' + (on ? '🤝 Lo pagó otra persona: queda en Por pagar' : '🤝 ¿Lo pagó otra persona? Regístralo como deuda') + '</button>'; }
  if (F.type === 'transferencia') { const on = esDeuda(accById(F.toAccountId));
    return '<button type="button" class="pill pendt" data-fdeuda aria-pressed="' + on + '">' + (on ? '🤝 Es un préstamo: queda en Por cobrar' : '🤝 ¿Es un préstamo? Regístralo para que te paguen') + '</button>'; }
  return '';
}
const deudaNota = () => '<p class="note" style="padding:0;margin:0">' + (F.type === 'gasto'
  ? 'Cuenta en tu presupuesto desde hoy y resta de tu disponible. Cuando le pases la plata, págala en Personas.'
  : 'Sale de tu cuenta y no cuenta en tu disponible. Cuando te devuelvan, márcalo en Personas.') + '</p>' + deudaPersonaField();
document.addEventListener('click', e => {
  const el = e.target.closest('[data-fdeuda]'); if (!el || !F) return; e.stopPropagation(); syncForm();
  if (F.type === 'gasto') {
    if (esDeuda(accById(F.accountId))) F.accountId = F.prevAcc || lastAccount();
    else { F.prevAcc = F.accountId; F.accountId = deudaCrear('pagar').id; F.fund = null; F.excPct = 0; }
  } else if (F.type === 'transferencia') {
    const on = !esDeuda(accById(F.toAccountId));
    F.toAccountId = on ? deudaCrear('cobrar').id : null; F.parent = on ? ultimoRubroPrestamo() : null; F.sub = null; F.rubNo = false;
  }
  drawForm();
}, true);

/* ----- parte de otra persona: pagaste el total, pero una parte era de alguien más ----- 
   El gasto queda solo con tu parte. La parte ajena sale de la misma cuenta hacia Por cobrar, sin categoría,
   así nunca toca tu presupuesto; si ya te la devolvieron, el cobro se registra de una vez y queda saldada.
   Se reconoce por src 'ajena' y el mismo grp del gasto. F.ajena = { on, monto, devuelto, acc, id, pagoId, abonos } */
const ajenaMonto = () => F && F.ajena && F.ajena.on ? F.ajena.monto || 0 : 0;
/* dónde suele llegar lo que te devuelven: al bolsillo que paga la tarjeta, o a la misma cuenta del gasto */
const ajenaCuentaPago = accId => { const c = cardOf(accId); return c ? cardPocket(c) : esDeuda(accById(accId)) ? null : accId; };
function ponTx(x){ const j = S.transactions.findIndex(y => y.id === x.id); if (j >= 0) S.transactions[j] = x; else S.transactions.push(x); }
/* guarda la parte ajena de un gasto ya armado (t trae su grp). Con a.on falso borra la que hubiera. */
function ajenaGuardar(t, a, keep){
  const pagosDe = id => S.transactions.filter(y => y.type === 'transferencia' && y.src === 'deuda' && y.auto === id);
  if (!a || !a.on || !a.monto) { if (a && a.id) { const quitar = new Set(pagosDe(a.id).map(y => y.id)); S.transactions = S.transactions.filter(y => !quitar.has(y.id)); } return; }
  const x = { id:a.id || uid(), type:'transferencia', amount:a.monto, date:t.date, ts:t.ts, accountId:t.accountId, toAccountId:deudaCrear('cobrar').id,
    note:'Parte de otra persona' + (t.note ? ': ' + t.note : ''), src:'ajena', grp:t.grp };
  ponTx(x); if (keep) keep.add(x.id);
  if (a.abonos) return; /* con abonos parciales el cobro se maneja en Personas */
  if (a.devuelto && a.acc) ponTx({ id:a.pagoId || uid(), type:'transferencia', amount:a.monto, date:t.date, ts:t.ts + 1, accountId:x.toAccountId, toAccountId:a.acc, note:'Te pagaron: ' + x.note, src:'deuda', auto:x.id });
  else if (a.pagoId) S.transactions = S.transactions.filter(y => y.id !== a.pagoId);
}
/* al abrir un gasto guardado: suma la parte ajena al total y recupera si ya te la devolvieron */
function ajenaCargar(t){
  const x = t.grp && S.transactions.find(y => y.grp === t.grp && y.src === 'ajena'); if (!x) return;
  const pagos = S.transactions.filter(y => y.type === 'transferencia' && y.src === 'deuda' && y.auto === x.id), uno = pagos.length === 1 && pagos[0].amount === x.amount ? pagos[0] : null;
  F.ajena = { on:true, monto:x.amount, id:x.id, devuelto:!!uno, acc:uno ? uno.toAccountId : null, pagoId:uno ? uno.id : null, abonos:uno ? 0 : pagos.reduce((s, y) => s + y.amount, 0) };
  F.amount += x.amount;
}
function ajenaNota(total){
  const a = F.ajena, mio = total - (a.monto || 0);
  if (!a.monto) return 'Escribe cuánto era de la otra persona.';
  if (mio <= 0) return '<b class="neg">La parte de la otra persona no puede ser todo el gasto.</b> Si todo era suyo, regístralo como transferencia con "¿Es un préstamo?".';
  return 'Tu gasto: <b>' + money(mio) + '</b>. ' + (a.devuelto ? 'Los ' + money(a.monto) + ' quedan cobrados de una vez.' : 'Los ' + money(a.monto) + ' quedan en Por cobrar hasta que te los devuelva.') + ' No tocan tu presupuesto.';
}
function ajenaField(){
  const a = F.ajena;
  if (!a || !a.on) return '<button type="button" class="pill pendt" data-faj="on" aria-pressed="false">🤝 ¿Una parte es de otra persona?</button>';
  const opts = S.accounts.filter(x => !x.hidden && !esDeuda(x) && !isCard(x));
  return '<div class="field"><button type="button" class="pill pendt" data-faj="on" aria-pressed="true">🤝 Una parte es de otra persona</button>' +
    '<label class="label" for="f-aj">Parte de la otra persona</label><input id="f-aj" class="inp num" inputmode="numeric" autocomplete="off" placeholder="$ 0" value="' + (a.monto ? nf.format(a.monto) : '') + '">' +
    '<p class="note" id="f-ajn" style="padding:0;margin:0">' + ajenaNota(Math.abs(F.amount)) + '</p>' +
    (a.abonos ? '<p class="note" style="padding:0;margin:0">Ya te abonó ' + money(a.abonos) + '; lo que falta se cobra en Personas.</p>'
      : '<button type="button" class="pill pendt" data-faj="dev" aria-pressed="' + !!a.devuelto + '">' + (a.devuelto ? '✓ Ya te lo devolvió' : '¿Ya te lo devolvió?') + '</button>' +
        (a.devuelto ? '<span class="label">Te llegó a</span><div class="cgrid">' + opts.map(x => '<button type="button" class="ctile sm" data-faja="' + esc(x.id) + '" aria-pressed="' + (a.acc === x.id) + '"><span class="nm">' + esc(accShort(x.id)) + '</span></button>').join('') + '</div>' : '')) + '</div>';
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-faj],[data-faja]'); if (!el || !F) return; e.stopPropagation(); syncForm();
  const a = F.ajena = F.ajena || { on:false, monto:0 };
  if (el.dataset.faja) a.acc = el.dataset.faja;
  else if (el.dataset.faj === 'on') a.on = !a.on;
  else { a.devuelto = !a.devuelto; if (a.devuelto && !a.acc) a.acc = ajenaCuentaPago(F.accountId); }
  drawForm(); if (a.on && !a.monto) setTimeout(() => { const i = $('#f-aj'); if (i) i.focus(); }, 50);
}, true);
document.addEventListener('input', e => {
  if (e.target.id !== 'f-aj' && e.target.id !== 'f-amt') return; const box = $('#f-ajn'); if (!box) return;
  if (e.target.id === 'f-aj') pesosCampo(e.target);
  F.ajena.monto = leerPesos($('#f-aj').value); box.innerHTML = ajenaNota(leerPesos($('#f-amt').value)); fbudRefrescar();
});

/* ----- nueva deuda con persona: los tres casos de Personas › + Nuevo -----
   debo:   le debes a alguien y esa plata no está en tus cuentas: queda en pausa (no resta del disponible).
   presto: le debes a alguien porque te prestó y la plata sí entró a una de tus cuentas. Es la otra respuesta de "Le debo":
           en la hoja es una pregunta más (DN_ENTRO), no un cuarto caso.
   guardo: tienes plata de otra persona en una de tus cuentas: está ahí, pero no es tuya (resta del disponible).
   preste: le prestaste a alguien: sale de tu cuenta y queda por cobrar. */
const DN_TIPOS = [
  ['guardo', 'Me dejó plata', 'Está en una de tus cuentas, pero es suya: no cuenta como tuya hasta que se la devuelvas.'],
  ['debo', 'Le debo a alguien', ''],
  ['preste', 'Le presté a alguien', 'Sale de tu cuenta y queda por cobrar. No suma a tu disponible hasta que te pague.']
];
const DN_ENTRO = [
  ['debo', 'No, queda pendiente', 'La deuda queda en pausa: no cambia tus cuentas ni resta de tu disponible hasta que la pagues.'],
  ['presto', 'Sí, me la prestó', 'Entra a tu cuenta y puedes usarla, y queda registrado que se la debes. No cuenta como ingreso.']
];
let DN = null;
/* lo que ya registraste con personas, para repetirlo con un toque (el valor queda listo para cambiarlo): lo más reciente de cada tipo y persona */
function deudaRepetir(){
  const P = deudaAcc('pagar'), C = deudaAcc('cobrar'), Z = deudaAcc('pausa'), vistos = new Set(), r = [];
  for (const t of S.transactions.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0))) {
    if (!t.persona || t.src === 'deuda' || t.lig) continue;
    const tipo = Z && t.type === 'ajuste' && t.accountId === Z.id && t.amount < 0 ? 'debo' : Z && t.type === 'transferencia' && t.accountId === Z.id ? 'presto' : P && t.type === 'transferencia' && t.accountId === P.id ? 'guardo' : C && t.type === 'transferencia' && t.toAccountId === C.id ? 'preste' : null;
    if (!tipo) continue; const k = tipo + '|' + normP(t.persona); if (vistos.has(k)) continue; vistos.add(k);
    r.push({ tipo, persona:t.persona.trim(), amt:Math.abs(t.amount), acc:tipo === 'guardo' || tipo === 'presto' ? t.toAccountId : tipo === 'preste' ? t.accountId : null, de:t.de || '' });
  }
  return r.slice(0, 3);
}
const DN_CORTO = { debo:'le debo', presto:'me prestó', guardo:'plata suya', preste:'le presté' };
function deudaNuevaSheet(k){
  DN = { tipo:k === 'cobrar' ? 'preste' : k === 'pausa' ? 'debo' : k === 'pagar' ? 'guardo' : 'debo', persona:'', note:'', acc:lastAccount(), de:'', rep:deudaRepetir() };
  deudaNuevaDraw();
}
function deudaNuevaDraw(){
  const debe = DN.tipo === 'debo' || DN.tipo === 'presto', [, , ayuda] = (debe ? DN_ENTRO : DN_TIPOS).find(x => x[0] === DN.tipo), cuenta = DN.tipo !== 'debo';
  const chips = l => '<div class="chips">' + l.map(([id, t]) => '<button type="button" class="chip" data-dntipo="' + id + '" aria-pressed="' + (DN.tipo === id || (l === DN_TIPOS && debe && id === 'debo')) + '">' + t + '</button>').join('') + '</div>', pie = '<span class="tile-s">' + ayuda + '</span>';
  const b = balances(), aj = ajenaPorCuenta(b), opts = cuentasElegibles(b, DN.acc).filter(a => !isCard(a)), gente = personasUsadas();
  const h = '<div class="sheet-h"><b id="sheet-title">Plata con otra persona</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form dnueva">' +
    (DN.rep.length ? '<div class="field"><span class="label">Rápidos</span><div class="pills">' + DN.rep.map((q, i) => '<button type="button" class="pill" data-dnrep="' + i + '">' + esc(q.persona) + ' · ' + DN_CORTO[q.tipo] + '</button>').join('') + '</div></div>' : '') +
    '<div class="field"><span class="label">¿Qué pasó?</span>' + chips(DN_TIPOS) + (debe ? '' : pie) + '</div>' +
    (debe ? '<div class="field"><span class="label">¿Esa plata entró a tus cuentas?</span>' + chips(DN_ENTRO) + pie + '</div>' : '') +
    '<div class="field"><label class="label" for="dn-persona">¿Con quién?</label><input class="inp" id="dn-persona" value="' + esc(DN.persona) + '" placeholder="Nombre de la persona" autocomplete="off" autocapitalize="words"><span class="tile-s" id="dn-sum">' + dnSuma() + '</span>' +
      (gente.length ? '<div class="chips" style="margin-top:8px">' + gente.map(g => '<button type="button" class="chip" data-dnper="' + esc(g) + '" aria-pressed="' + (DN.persona.toLowerCase() === g.toLowerCase()) + '">' + esc(g) + '</button>').join('') + '</div>' : '') + '</div>' +
    '<div class="field"><label class="label" for="dn-amt">Valor</label><div class="amount" style="padding:10px 16px"><span>$</span><input id="dn-amt" inputmode="numeric" class="num" value="' + (DN.amt ? nf.format(DN.amt) : '') + '" placeholder="0" style="font-size:28px"></div></div>' +
    dnDeField() +
    (cuenta ? '<div class="field"><span class="label">' + (DN.tipo === 'guardo' ? '¿En qué cuenta está?' : DN.tipo === 'presto' ? '¿A qué cuenta entró?' : '¿De qué cuenta salió?') + '</span><div class="cgrid">' + opts.map(a => cuentaTile(a, 'data-dnacc="' + esc(a.id) + '"', DN.acc === a.id, b, aj)).join('') + '</div></div>' : '') +
    notaPersonaCampo('dn-note', DN.tipo, DN.persona, DN.note, DN.tipo === 'preste' && DN.de) +
    '<div class="err" id="dn-err"></div><button class="btn accent block" type="button" data-dngo>Guardar</button></div>';
  if ($('#sheet').hidden) openSheet(h, 'personas'); else hojaTono('personas').innerHTML = '<div class="grab"></div>' + h;
}
/* lo escrito en los campos sobrevive a redibujar la hoja al elegir otra opción */
const dnLeer = () => { const p = $('#dn-persona'), n = $('#dn-note'), a = $('#dn-amt'); if (p) DN.persona = p.value.trim(); if (n) DN.note = n.value.trim(); if (a) DN.amt = leerPesos(a.value); };
/* crea el movimiento de una deuda nueva (lo usan la hoja de Personas y el registro por voz): devuelve { err } o { msg } y no guarda ni dibuja */
function deudaNuevaAplicar(o){
  if (!o.persona) return { err:'Escribe con quién es la deuda.' };
  if (!o.amt) return { err:'Escribe el valor.' };
  if (o.tipo !== 'debo' && !accById(o.acc)) return { err:'Elige la cuenta.' };
  const persona = personaCanon(o.persona); /* misma persona, mismo nombre: así todo se suma en una sola fila */
  const de = o.tipo === 'preste' && o.de ? personaCanon(o.de) : '';
  if (de) { const l = ajenaLibre(de).v;
    if (normP(de) === normP(persona)) return { err:'Si es plata de ' + de + ', usa Devolverle su plata en su hoja.' };
    if (o.amt > l) return { err:'De ' + de + ' solo tienes ' + money(l) + ' sin prestar. Presta eso de su plata y el resto como tuyo, en otro registro.' }; }
  const base = { id:uid(), amount:o.amt, date:o.date || iso(new Date()), ts:Date.now(), note:o.note || deudaNuevaNota(o.tipo, persona, de), persona, ...(de ? { de } : {}) };
  if (o.tipo === 'debo') S.transactions.push({ ...base, type:'ajuste', amount:-o.amt, accountId:deudaCrear('pausa').id, src:'deuda-nueva' });
  else if (o.tipo === 'presto') S.transactions.push({ ...base, type:'transferencia', accountId:deudaCrear('pausa').id, toAccountId:o.acc });
  else if (o.tipo === 'guardo') S.transactions.push({ ...base, type:'transferencia', accountId:deudaCrear('pagar').id, toAccountId:o.acc });
  else S.transactions.push({ ...base, type:'transferencia', accountId:o.acc, toAccountId:deudaCrear('cobrar').id });
  return { msg:o.tipo === 'debo' ? 'Deuda en pausa con ' + persona : o.tipo === 'presto' ? 'Entró a ' + accShort(o.acc) + ' y se la debes a ' + persona : o.tipo === 'guardo' ? 'Plata de ' + persona + ' apartada' : 'Préstamo a ' + persona + (de ? ' con plata de ' + de : '') + ' registrado' };
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.dnueva !== undefined) { e.stopPropagation(); return deudaNuevaSheet(d.dnueva); }
  if (!DN || !el.closest('.dnueva')) return;
  e.stopPropagation(); dnLeer();
  if (d.dntipo) { DN.tipo = d.dntipo; return deudaNuevaDraw(); }
  if (d.dnrep !== undefined) { const q = DN.rep[+d.dnrep]; if (!q) return; DN.tipo = q.tipo; DN.persona = q.persona; DN.de = q.tipo === 'preste' ? q.de : ''; if (q.acc && accById(q.acc)) DN.acc = q.acc; deudaNuevaDraw(); return setTimeout(() => { const i = $('#dn-amt'); if (i) { i.focus(); try { i.select(); } catch (_) {} } }, 60); }
  if (d.dnper) { DN.persona = d.dnper; return deudaNuevaDraw(); }
  if (d.dnacc) { DN.acc = d.dnacc; return deudaNuevaDraw(); }
  if (d.dnde !== undefined) { DN.de = d.dnde; if (DN.de) { const l = ajenaLibre(DN.de); if (l.acc) DN.acc = l.acc; } return deudaNuevaDraw(); }
  if (d.dngo !== undefined) {
    const nota = notaPersonaLeer('dn-note');
    if (DN.persona && DN.amt && !nota) { $('#dn-err').textContent = 'Escribe el comentario.'; return; }
    const o = { ...DN, note:nota };
    const e2 = conReglas(() => deudaNuevaAplicar(o), r => { sortTx(S); save(); DN = null; closeSheet(); render(); toast(r.msg, 0, TONO_CLASE[o.tipo]); }, { libres:o.tipo === 'preste' && o.de ? [normP(o.de)] : [] });
    if (e2) $('#dn-err').textContent = e2; return;
  }
}, true);
document.addEventListener('input', e => { if (e.target.id === 'dn-amt') pesosCampo(e.target);
  if ((e.target.id === 'dn-amt' || e.target.id === 'dn-persona') && DN) { dnLeer(); const x = $('#dn-sum'); if (x) x.innerHTML = dnSuma(); } });
/* al prestar: ¿la plata es tuya o de alguien de quien tienes plata? Solo sale si tienes plata de alguien sin prestar */
function dnDeField(){
  if (DN.tipo !== 'preste') return '';
  const libre = x => Object.values(x.acc).reduce((s, v) => s + v, 0);
  const gente = [...ajenaPersonas().values()].filter(x => x.nombre && libre(x) > 0 && normP(x.nombre) !== normP(DN.persona));
  if (!gente.length) { DN.de = ''; return ''; }
  if (DN.de && !gente.some(x => normP(x.nombre) === normP(DN.de))) DN.de = '';
  return '<div class="field"><span class="label">¿De quién es la plata que prestas?</span><div class="chips">' +
    '<button type="button" class="chip" data-dnde="" aria-pressed="' + !DN.de + '">Mía</button>' +
    gente.map(x => '<button type="button" class="chip" data-dnde="' + esc(x.nombre) + '" aria-pressed="' + (normP(DN.de) === normP(x.nombre)) + '">De ' + esc(x.nombre) + ' · ' + money(libre(x)) + '</button>').join('') + '</div>' +
    '<span class="tile-s">' + (DN.de ? 'Sale de la plata de ' + esc(DN.de) + ' y no de la tuya: tu disponible no cambia. Le sigues debiendo a ' + esc(DN.de) + ' y, cuando te paguen, esa plata vuelve a ser suya.' : 'Sale de tu plata: no suma a tu disponible hasta que te paguen.') + '</span></div>';
}
/* lo que ya hay con esa persona y cómo queda al sumar esta deuda */
function dnSuma(){
  const p = DN.persona && personasLista().find(x => x.key === normP(DN.persona)); if (!p || !personaAbierta(p)) return '';
  const k = DN.tipo === 'preste' ? 'teDebe' : DN.tipo === 'guardo' ? 'suya' : 'debes', antes = p[k], v = DN.amt || 0;
  const fin = v ? { teDebe:'te deberá <b>' + money(antes + v) + '</b>', suya:'tendrás <b>' + money(antes + v) + '</b> suyos', debes:'le deberás <b>' + money(antes + v) + '</b>' }[k] : '';
  return 'Ya tienes cuentas con <b>' + esc(p.nombre) + '</b>: ' + personaResumen(p) + '.' + (v ? ' Con esto, en total ' + fin + '.' : ' Lo nuevo se suma a su total.');
}

/* ----- persona en el formulario de registro, cuando el gasto lo pagó otra persona o la transferencia es un préstamo ----- */
const deudaPersonaField = () => '<input class="inp" id="f-persona" value="' + esc(F.persona || '') + '" placeholder="¿Con quién? (opcional)" autocomplete="off" style="margin-top:8px">';
document.addEventListener('input', e => { if (e.target.id === 'f-persona' && F) F.persona = e.target.value; });
