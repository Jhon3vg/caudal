/* ---------- Mezclar lo de este equipo con la nube, sin perder nada ----------
   Con dos equipos (celular y computador) hay que saber quién cambió cada cosa. Para eso se guarda la "base": cómo estaba cada fila en
   la última sincronización buena. No se guarda la fila, solo una huella corta de su contenido. Al mezclar, fila por fila:
   - igual a la base en este equipo y distinta en la nube: la cambió (o borró) el otro equipo, vale la nube;
   - distinta en este equipo e igual en la nube: vale la de este equipo;
   - borrada en uno y corregida en el otro: vale la corregida, es preferible que reaparezca a perderla;
   - cambiada en los dos: vale la de este equipo, que es la que falta por subir.
   Los movimientos enlazados (lig: un apartado, un gasto con su deuda o su cambio de dueño; grp: las partes de un gasto dividido) se deciden juntos cuando chocan: nunca
   queda la mitad. Los ajustes se comparan campo por campo, porque registrar un gasto también cambia uno (la última cuenta usada).
   La base va en dos llaves: caudal.base (solo qué filas había, como siempre: la entiende una versión anterior si toca volver) y
   caudal.base2 (las huellas). Llevan el mismo sello k; si no coincide o falta base2, se mezcla con la lista, como antes. */
const TABLAS = ['settings','accounts','categories','transactions','budgets','bills','recurring','inbox','plans'], BASE = 'caudal.base', BASE2 = 'caudal.base2';
/* la base de datos devuelve los campos compuestos (jsonb) en otro orden: se ordenan antes de comparar */
const ordenado = v => Array.isArray(v) ? v.map(ordenado) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenado(v[k])])) : v;
const canon = v => JSON.stringify(ordenado(v));
const huellaDe = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 ^ c) >>> 0; } return a.toString(36) + b.toString(36); };
const huella = fila => huellaDe(canon(JSON.parse(fila)));
const llaveFila = (t, x) => t === 'inbox' ? (x.rowId || x.id) : x.id;

function baseGuardar(snap){
  if (!session) return; const u = session.user.id, k = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ids = {}, h = {};
  for (const t of Object.keys(snap)) { ids[t] = [...snap[t].keys()]; h[t] = {}; for (const [id, v] of snap[t]) h[t][id] = huella(v); }
  const aj = {}, me = snap.settings && snap.settings.get('me'); if (me) for (const [c, v] of Object.entries(JSON.parse(me))) aj[c] = huellaDe(canon(v));
  try { localStorage.setItem(BASE, JSON.stringify({ u, k, t:ids })); } catch (_) {}
  try { localStorage.setItem(BASE2, JSON.stringify({ u, k, h, aj })); } catch (_) { try { localStorage.removeItem(BASE2); } catch (_) {} }
}
/* { ids: qué filas había, h: sus huellas, aj: las de los ajustes } o null si nunca se ha sincronizado con esta cuenta */
function baseLeer(uid){
  const lee = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } }, a = lee(BASE), b = lee(BASE2);
  if (!a || a.u !== uid || !a.t) return null;
  const buena = b && b.u === uid && b.k && b.k === a.k && b.h; return { ids:a.t, h:buena ? b.h : null, aj:buena ? b.aj || null : null };
}

/* filas de una tabla: llave → objeto del estado (en presupuestos, el valor) */
const filasDe = (st, t) => t === 'budgets' ? new Map(Object.entries(st.budgets || {})) : new Map((st[t] || []).map(x => [llaveFila(t, x), x]));
const ponerFilas = (st, t, m) => { if (t === 'budgets') st.budgets = Object.fromEntries(m); else st[t] = [...m.values()]; };

/* grupos de movimientos unidos por lig o que son partes de un mismo gasto dividido (grp), en cualquiera de los dos lados (los sueltos no salen) */
function gruposLig(L, R){
  const padre = new Map(), raiz = x => { while (padre.has(x) && padre.get(x) !== x) x = padre.get(x); return x; };
  for (const m of [L, R]) for (const t of m.values()) for (const con of [t.lig, t.grp && 'grp:' + t.grp]) if (con) { for (const x of [t.id, con]) if (!padre.has(x)) padre.set(x, x); const a = raiz(t.id), b = raiz(con); if (a !== b) padre.set(a, b); }
  const g = new Map(); for (const x of padre.keys()) { const r = raiz(x); if (!g.has(r)) g.set(r, []); g.get(r).push(x); }
  return [...g.values()];
}
/* con cambios sin subir en este equipo. L y R: filas de aquí y de la nube; ls y rs: su contenido; h: huellas de la base */
function mezclarTabla(t, L, R, ls, rs, h){
  const hl = new Map(), hr = new Map(), hue = (m, s, k) => { if (!s.has(k)) return ''; if (!m.has(k)) m.set(k, huella(s.get(k))); return m.get(k); };
  const deAqui = k => hue(hl, ls, k), deNube = k => hue(hr, rs, k), base = k => h[k] || '', cambioAqui = k => deAqui(k) !== base(k), cambioNube = k => deNube(k) !== base(k);
  const out = new Map(), elegir = (k, m) => { if (m.has(k)) out.set(k, m.get(k)); }, resto = new Set([...L.keys(), ...R.keys()]);
  if (t === 'transactions') for (const g of gruposLig(L, R)) {
    const choque = g.filter(k => base(k) && cambioAqui(k) && cambioNube(k) && deAqui(k) !== deNube(k)); if (!choque.length) continue;
    /* chocan: el grupo completo de un lado. El de aquí, salvo que aquí se haya borrado y en la nube no */
    const m = choque.some(k => L.has(k)) || !choque.some(k => R.has(k)) ? L : R; for (const k of g) { elegir(k, m); resto.delete(k); }
  }
  for (const k of resto) elegir(k, !cambioAqui(k) ? R : !cambioNube(k) ? L : L.has(k) ? L : R);
  return out;
}
/* campos de los ajustes que cambió el otro equipo y este no, ya como se guardan en la app */
function mezclarAjustes(st, ls, rs, aj){
  const l = JSON.parse(ls.get('me')), r = JSON.parse(rs.get('me')), hue = v => v === undefined ? '' : huellaDe(canon(v)); let n = 0;
  for (const c of new Set([...Object.keys(l), ...Object.keys(r)])) if (hue(l[c]) === (aj[c] || '') && hue(r[c]) !== (aj[c] || '')) { l[c] = r[c]; n++; }
  if (!n) return; const x = ajustesDe(l), propios = Object.fromEntries(Object.entries(st.settings).filter(([k]) => !AJUSTES_NUBE.includes(k)));
  st.settings = { ...x.settings, ...propios }; st.lastAccount = x.lastAccount; st.cardMap = x.cardMap;
}
/* un movimiento, pago o bolsillo que quedó y usa una cuenta o categoría borrada en el otro equipo: vuelve la cuenta o categoría */
function devolverUsadas(st, de){
  const falta = (t, id) => { if (!id || st[t].some(x => x.id === id)) return; for (const s of de) { const x = (s[t] || []).find(y => y.id === id); if (x) { st[t].push(x); return falta(t, x.parentAcc || x.parentId); } } };
  for (const x of st.transactions) { falta('accounts', x.accountId); falta('accounts', x.toAccountId); falta('categories', x.categoryId); }
  for (const x of st.bills.concat(st.recurring)) { falta('accounts', x.accountId); falta('categories', x.categoryId); }
  for (const x of st.accounts.slice()) falta('accounts', x.parentAcc);
}
/* sin cambios pendientes manda la nube y se suma lo que solo esté aquí y nunca se había subido. Si no hay base, se suma todo:
   es preferible que reaparezca algo borrado a perder un movimiento. n = movimientos rescatados */
function mezclar(local, remote, base, pending){
  const ls = snapshot(local), rs = snapshot(remote), dst = pending ? local : remote; let n = 0;
  const antes = { accounts:(local.accounts || []).slice(), categories:(local.categories || []).slice() };
  for (const t of TABLAS) { if (t === 'settings') continue;
    const L = filasDe(local, t), R = filasDe(remote, t), h = pending && base && base.h && base.h[t];
    if (h) { ponerFilas(dst, t, mezclarTabla(t, L, R, ls[t], rs[t], h)); continue; }
    const ids = new Set(base && base.ids && base.ids[t] || []), D = pending ? L : R, O = pending ? R : L; let sumo = 0;
    for (const [k, x] of O) if (!D.has(k) && !ids.has(k)) { D.set(k, x); sumo++; }
    if (sumo) { ponerFilas(dst, t, D); if (t === 'transactions') n += sumo; } }
  if (pending && base && base.aj) mezclarAjustes(dst, ls.settings, rs.settings, base.aj);
  if (pending) devolverUsadas(dst, [antes, remote]);
  dst.accounts.sort((a, b) => (a.order || 0) - (b.order || 0)); dst.categories.sort((a, b) => (a.order || 0) - (b.order || 0)); sortTx(dst);
  return { st:dst, n };
}
function snapIgual(a, b){ for (const t of TABLAS) { const x = a[t], y = b[t]; if (x.size !== y.size) return false; for (const [k, v] of x) if (y.get(k) !== v) return false; } return true; }
