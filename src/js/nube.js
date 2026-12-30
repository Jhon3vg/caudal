/* ---------- nube: Supabase (cuenta, sincronización, IA y atajos) ---------- */
/* conexión al proyecto de Supabase de esta instalación: URL y publishable key (la publishable sí puede ir en el código) */
const CLOUD = { url:'https://nsjhlribblnlasdqywgt.supabase.co', key:'sb_publishable_MDEzoyM1UcL-AmiqIcoppg_Lc_GqESl' };
/* una petición de datos nunca se queda esperando para siempre: colgada, dejaba la sincronización detenida hasta cerrar la app.
   Subir tiene más tiempo, por si la señal es mala; repetir una subida no duplica nada */
function fetchTope(url, op){
  if (!String(url && url.url || url).includes('/rest/v1/') || !window.AbortController) return fetch(url, op);
  const c = new AbortController(), s = op && op.signal, corta = () => c.abort(), t = setTimeout(corta, op && op.method && op.method !== 'GET' ? 90000 : 45000);
  if (s) { if (s.aborted) c.abort(); else s.addEventListener('abort', corta); }
  return fetch(url, { ...op, signal:c.signal }).finally(() => clearTimeout(t));
}
const PEND = 'caudal.pending';
let cerrandoSesion = false;
let sb = null, session = null, lastSnap = null, syncT = null, syncing = false, syncState = 'local', syncedAt = 0, CTOKEN = null;
try { if (window.supabase && window.supabase.createClient) sb = window.supabase.createClient(CLOUD.url, CLOUD.key, { auth:{ persistSession:true, autoRefreshToken:true, storageKey:'caudal.auth' }, global:{ fetch:fetchTope } }); } catch (_) { sb = null; }
function cloudAI(){ return !!(sb && session); }

/* filas ↔ estado */
/* lo propio de un pago fijo (automático, segundo día, desde cuándo) y de un ingreso fijo (ingresos.js) va dentro de cycles._: así no hizo falta cambiar la base */
function cyclesFila(b){ const x = {}; if (b.auto) x.auto = true; if (b.day2) x.day2 = Math.round(b.day2); if (b.desde) x.desde = b.desde; if (b.tipo) for (const k of ['tipo', 'on', 'clase', 'hasta', 'tasa', 'per', 'creado']) if (b[k] !== undefined && b[k] !== null) x[k] = b[k]; return Object.keys(x).length ? { _:x, ...(b.cycles || {}) } : b.cycles || {}; }
function cyclesLee(c){ const { _:x, ...cycles } = c || {}; return { cycles, ...(x || {}) }; }
function snapshot(st){
  const m = {}, put = (t, k, row) => { (m[t] = m[t] || new Map()).set(k, JSON.stringify(row)); };
  ['settings','accounts','categories','transactions','budgets','bills','recurring','inbox','plans'].forEach(t => m[t] = new Map());
  put('settings', 'me', { name:st.settings.name || null, start_day:st.settings.startDay || 1, period_mode:st.settings.periodMode || null, pay_last:st.settings.payLast || null, rate:st.settings.rate || 0, last_account:st.lastAccount || null, card_map:st.cardMap || {}, perfil:st.settings.perfil || null, ia_saldo:st.settings.iaSaldo || null, metas:(st.settings.metas || []).length ? st.settings.metas : null, ...(st.settings.exc ? { exc:st.settings.exc } : {}), ...(st.settings.cierres ? { cierres:st.settings.cierres } : {}), pin:st.settings.pin || null, avisos:st.settings.avisos || null });
  for (const a of st.accounts) put('accounts', a.id, { id:a.id, name:a.name, grp:a.group || 'Otros', sort:Math.round(a.order || 0), hidden:!!a.hidden, card:a.card || null, apart:!!a.apart, debt:a.debt || null, parent_id:a.parentAcc || null });
  for (const c of st.categories) put('categories', c.id, { id:c.id, name:c.name, emoji:c.emoji || null, type:c.type, parent_id:c.parentId || null, sort:Math.round(c.order || 0), hidden:!!c.hidden });
  for (const t of st.transactions) put('transactions', t.id, { id:t.id, type:t.type, amount:Math.round(t.amount), date:t.date, ts:t.ts ? Math.round(t.ts) : null, account_id:t.accountId || null, to_account_id:t.toAccountId || null, category_id:t.categoryId || null, note:t.note || null, persona:t.persona || null, de:t.de || null, lig:t.lig || null, src:t.src || null, auto:t.auto || null, pending:!!t.pending, fund:t.fund || null, grp:t.grp || null });
  for (const [k, v] of Object.entries(st.budgets || {})) put('budgets', k, { category_id:k, amount:Math.round(v) });
  for (const b of st.bills || []) put('bills', b.id, { id:b.id, name:b.name, category_id:b.categoryId || null, account_id:b.accountId || null, due_day:Math.round(b.dueDay) || 1, lead:Math.round(b.lead || 0), estimate:Math.round(b.estimate || 0), active:b.active !== false, cycles:cyclesFila(b), every:Math.round(b.every || 1), anchor:b.anchor || null, url:b.url || null, ref:b.ref || null });
  for (const r of st.recurring || []) put('recurring', r.id, { id:r.id, name:r.name, amount:Math.round(r.amount || 0), type:r.type || 'gasto', day:Math.round(r.day) || 1, category_id:r.categoryId || null, account_id:r.accountId || null, active:r.active !== false, next:r.next });
  for (const pl of st.plans || []) put('plans', pl.id, { id:pl.id, name:pl.name || null, income:Math.round(pl.income || 0), start:pl.start, from_account:pl.from || null, surplus_account:pl.surplus || null, items:(pl.items || []).map(i => ({ id:i.id, name:i.name, amount:Math.round(i.amount || 0), cls:i.cls, cats:i.cats || [], acc:i.acc || null, ...(i.every > 1 ? { every:i.every } : {}), ...(typeof i.fijo === 'boolean' ? { fijo:i.fijo } : {}) })) });
  const seen = new Set(); for (const x of st.inbox || []) { const rid = x.rowId || x.id; if (seen.has(rid)) continue; seen.add(rid); put('inbox', rid, { id:rid, raw:x.raw || null, item:x.src || x.item }); }
  return m;
}
/* la fila de ajustes como se usa en la app, y qué campos de S.settings vienen de ahí */
const AJUSTES_NUBE = ['startDay','periodMode','payLast','name','rate','perfil','iaSaldo','metas','backupAt','exc','cierres','pin','avisos'];
function ajustesDe(s){
  return { settings:{ startDay:s.start_day || 1, ...(s.period_mode ? { periodMode:s.period_mode } : {}), ...(s.pay_last ? { payLast:s.pay_last } : {}), name:s.name || undefined, rate:+s.rate || 0, ...(s.perfil ? { perfil:s.perfil } : {}), ...(s.ia_saldo ? { iaSaldo:s.ia_saldo } : {}), ...(Array.isArray(s.metas) ? { metas:s.metas } : {}), ...(s.backup_at ? { backupAt:s.backup_at } : {}), ...(s.exc ? { exc:s.exc } : {}), ...(s.cierres ? { cierres:s.cierres } : {}), ...(s.pin ? { pin:s.pin } : {}), ...(s.avisos ? { avisos:s.avisos } : {}) }, lastAccount:s.last_account || undefined, cardMap:s.card_map || {} };
}
function fromRows(R){
  const st = { version:1, source:'cloud', settings:{ startDay:1 }, accounts:[], categories:[], transactions:[], budgets:{}, bills:[], recurring:[], inbox:[], cardMap:{}, plans:[] };
  const s = R.settings[0];
  if (s) Object.assign(st, ajustesDe(s));
  st.accounts = R.accounts.map(r => ({ id:r.id, name:r.name, group:r.grp, order:r.sort, hidden:r.hidden, ...(r.card ? { card:r.card } : {}), ...(r.apart ? { apart:true } : {}), ...(r.debt ? { debt:r.debt } : {}), ...(r.parent_id ? { parentAcc:r.parent_id } : {}) })).sort((a, b) => a.order - b.order);
  st.categories = R.categories.map(r => ({ id:r.id, name:r.name, emoji:r.emoji || '', type:r.type, parentId:r.parent_id || null, order:r.sort, hidden:r.hidden })).sort((a, b) => a.order - b.order);
  st.transactions = R.transactions.map(r => { const t = { id:r.id, type:r.type, amount:+r.amount, date:r.date, ts:+r.ts || 0, accountId:r.account_id, note:r.note || '' };
    if (r.to_account_id) t.toAccountId = r.to_account_id; if (r.category_id) t.categoryId = r.category_id; if (r.src) t.src = r.src; if (r.auto) t.auto = r.auto; if (r.pending) t.pending = true; if (r.fund) t.fund = r.fund; if (r.grp) t.grp = r.grp; if (r.persona) t.persona = r.persona; if (r.de) t.de = r.de; if (r.lig) t.lig = r.lig; return t; });
  for (const b of R.budgets) st.budgets[b.category_id] = +b.amount;
  st.bills = R.bills.map(r => ({ id:r.id, name:r.name, categoryId:r.category_id, accountId:r.account_id, dueDay:r.due_day, lead:r.lead, estimate:+r.estimate, active:r.active, ...cyclesLee(r.cycles), every:+r.every || 1, anchor:r.anchor || null, url:r.url || '', ref:r.ref || '' }));
  st.recurring = R.recurring.map(r => ({ id:r.id, name:r.name, amount:+r.amount, type:r.type, day:r.day, categoryId:r.category_id, accountId:r.account_id, active:r.active, next:r.next }));
  st.plans = (R.plans || []).map(r => ({ id:r.id, name:r.name || 'Plan', income:+r.income || 0, start:r.start, from:r.from_account || null, surplus:r.surplus_account || null, items:Array.isArray(r.items) ? r.items : [] }));
  sortTx(st);
  const prev = S; S = st;
  for (const r of R.inbox) { const src = r.item || {}; if (!src.date && r.created_at) src.date = iso(new Date(r.created_at)); inboxAdd(r.id, r.raw, src, Date.parse(r.created_at) || Date.now()); }
  S = prev; return st;
}
async function fetchAll(table){
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select('*').range(from, from + 999);
    if (error) throw error; out.push(...data); if (data.length < 1000) break;
  }
  return out;
}
/* Sin internet la app trabaja sobre lo guardado en el celular. Al volver la conexión se MEZCLA con la nube, nunca se reemplaza a ciegas (mezcla.js) */
let pulling = false, offlineHubo = false;
const leerPend = () => { try { return localStorage.getItem(PEND) === '1'; } catch (_) { return false; } };
async function pull(){
  if (!sb || !session) return;
  if (pulling) return; pulling = true;
  const primera = S.demo;
  try {
    const R = {}, res = await Promise.all(TABLAS.map(fetchAll)); TABLAS.forEach((t, i) => R[t] = res[i]);
    const empty = !R.settings.length && !R.accounts.length && !R.transactions.length;
    const remote = empty ? null : fromRows(R), rsnap = remote ? snapshot(remote) : emptySnap();
    const pending = leerPend();
    let rescatados = 0;
    /* equipo nuevo: los datos de la nube toman el lugar de los de ejemplo y quedan guardados aquí de una vez, para abrir sin internet */
    if (remote && S.demo) { S = remote; if (!$('#sheet').hidden) closeSheet(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} }
    else if (remote) {
      const antes = JSON.stringify(S), m = mezclar(S, remote, baseLeer(session.user.id), pending);
      if (!pending) rescatados = m.n;
      if (JSON.stringify(m.st) !== antes) copiaPrevia(); /* lo de antes queda en Ajustes › Cuenta y respaldo › Copias en este celular */
      S = m.st; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {}
    }
    lastSnap = rsnap;
    completarEstado(S); try { deudaNotasViejas(); } catch (_) {}
    runRecurring();
    try { if (S.demo && !remote) localStorage.setItem('caudal.vacia', '1'); else localStorage.removeItem('caudal.vacia'); } catch (_) {}
    if (S.demo && !remote) setSync('vacio');
    else if (!remote || !snapIgual(snapshot(S), rsnap)) { try { localStorage.setItem(PEND, '1'); } catch (_) {} if (rescatados) offlineHubo = true; await pushNow(true); }
    else { try { localStorage.removeItem(PEND); } catch (_) {} baseGuardar(rsnap); syncedAt = Date.now(); setSync('ok'); }
    if (billsAutoMatch()) save();
    render(); if (primera) cargaQuitar();
    setTimeout(autoInbox, 350);
  } finally { pulling = false; }
}
function emptySnap(){ const m = {}; TABLAS.forEach(t => m[t] = new Map()); return m; }
const PK = { settings:null, budgets:'category_id' };
async function pushNow(desdePull){
  if (sb && session && S.demo && !lastSnap && document.getElementById('carga')) return void traer(); /* equipo nuevo: la primera descarga falló, se intenta otra vez */
  if (!sb || S.demo) return;
  if (pulling && !desdePull) return scheduleSync(800); /* está llegando una descarga: ella mezcla y sube lo pendiente. Subir a la vez hacía que lo recién anotado desapareciera hasta la siguiente */
  if (!session) { reintentarSesion(); return; }
  if (navigator.onLine === false) { setSync('offline'); return; }
  /* si la primera descarga falló (abrió sin internet), primero se trae y se mezcla; pull sube lo que falte */
  if (!lastSnap) { if (!desdePull) { try { await pull(); } catch (e) { setSync(navigator.onLine === false ? 'offline' : 'error', e && e.message); scheduleSync(30000); } } return; }
  if (syncing) { scheduleSync(1500); return; }
  syncing = true; setSync('subiendo');
  try { const { data } = await sb.auth.getSession(); if (data && data.session) session = data.session; } catch (_) {}
  const snap = snapshot(S), uidv = session.user.id;
  try {
    /* cada tabla se sube por separado: si una falla, las demás igual quedan en la nube (antes una cuenta mala frenaba los movimientos).
       Si un bloque falla, se reintenta fila por fila para que solo quede pendiente la fila con problema. */
    const hecho = { ...lastSnap }, fallas = [];
    for (const t of Object.keys(snap)) {
      const cur = snap[t], old = lastSnap[t] || new Map(), up = [], del = [];
      for (const [k, v] of cur) if (old.get(k) !== v) up.push({ ...(t === 'settings' ? ajustesCambiados(old.get(k), v) : JSON.parse(v)), user_id:uidv });
      for (const k of old.keys()) if (!cur.has(k)) del.push(k);
      const conflict = t === 'settings' ? 'user_id' : t === 'budgets' ? 'user_id,category_id' : 'user_id,id';
      let ok = true; anotarPropios(t, up, del);
      for (let i = 0; i < up.length; i += 500) {
        const lote = up.slice(i, i + 500), { error } = await sb.from(t).upsert(lote, { onConflict:conflict });
        if (!error) continue;
        if (navigator.onLine === false || lote.length === 1) { ok = false; fallas.push(error); continue; }
        for (const fila of lote) { const r = await sb.from(t).upsert([fila], { onConflict:conflict }); if (r.error) { ok = false; fallas.push(r.error); } }
      }
      const col = PK[t] || 'id';
      for (let i = 0; i < del.length; i += 200) { if (t === 'settings') break; const { error } = await sb.from(t).delete().eq('user_id', uidv).in(col, del.slice(i, i + 200)); if (error) { ok = false; fallas.push(error); } }
      if (ok) hecho[t] = cur;
    }
    lastSnap = hecho; baseGuardar(hecho);
    if (fallas.length) throw fallas[0];
    if (snapIgual(snapshot(S), snap)) { try { localStorage.removeItem(PEND); } catch (_) {} } else scheduleSync(300); /* se registró algo mientras subía */
    syncedAt = Date.now(); setSync('ok');
    if (offlineHubo) { offlineHubo = false; toast('Listo: lo que anotaste sin internet ya quedó en tu nube', 3500); }
  } catch (e) { setSync(navigator.onLine === false ? 'offline' : 'error', e && e.message); scheduleSync(30000); }
  finally { syncing = false; }
}
/* de los ajustes solo se suben los campos que cambiaron aquí: así registrar un gasto (cambia la última cuenta) no pisa el nombre o los avisos que cambió otro equipo */
function ajustesCambiados(antes, ahora){
  const a = antes ? JSON.parse(antes) : null, b = JSON.parse(ahora); if (!a) return b;
  return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].filter(c => canon(a[c] === undefined ? null : a[c]) !== canon(b[c] === undefined ? null : b[c])).map(c => [c, b[c] === undefined ? null : b[c]]));
}
/* tiempo real: cuando otro dispositivo cambia algo, Supabase avisa y se traen los datos.
   Lo que subió este mismo equipo se reconoce por su contenido (antes se ignoraba todo lo que llegara durante 4 segundos, también lo del
   otro equipo), y se espera si hay un formulario abierto. */
const RT_TABLES = ['transactions','accounts','categories','budgets','bills','recurring','plans','settings','inbox'];
let RT = null, rtT = null, rtCorte = false;
const PROPIOS = new Map(); /* tabla|llave → lo último que subió este equipo (null = lo borró), con la hora */
const llaveNube = (t, r) => t + '|' + (t === 'settings' ? 'me' : t === 'budgets' ? r.category_id : r.id);
function anotarPropios(t, up, del){
  const ya = Date.now(), pon = (k, f) => { const l = (PROPIOS.get(k) || []).filter(x => ya - x.ts < 60000); l.push({ ts:ya, f }); PROPIOS.set(k, l.slice(-6)); };
  for (const [k, l] of PROPIOS) if (!l.some(x => ya - x.ts < 60000)) PROPIOS.delete(k);
  for (const f of up) pon(llaveNube(t, f), f); for (const k of del) pon(t + '|' + k, null);
}
function esEco(m){
  if (!m || !m.table) return false; const borrado = m.eventType === 'DELETE', r = borrado ? m.old : m.new; if (!r) return false;
  const igual = (a, b) => canon(a === undefined ? null : a) === canon(b === undefined ? null : b) || (a !== null && b !== null && typeof a !== 'object' && String(a) === String(b));
  return (PROPIOS.get(llaveNube(m.table, r)) || []).some(x => Date.now() - x.ts < 60000 && (borrado ? !x.f : x.f && Object.keys(x.f).every(c => igual(x.f[c], r[c]))));
}
function rtStart(){
  if (RT || !sb || !session) return;
  const uidv = session.user.id; RT = sb.channel('caudal-' + uidv);
  for (const t of RT_TABLES) RT.on('postgres_changes', { event:'*', schema:'public', table:t, filter:'user_id=eq.' + uidv }, rtHit);
  RT.subscribe(st => { if (st === 'SUBSCRIBED' && rtCorte) { rtCorte = false; traer(); } /* lo que pasó mientras estuvo cortado no lo avisa */
    if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') { try { sb.removeChannel(RT); } catch (_) {} RT = null; rtCorte = true; setTimeout(rtStart, 15000); } });
}
function rtStop(){ if (RT) { try { sb.removeChannel(RT); } catch (_) {} RT = null; } }
function rtHit(m){ if (esEco(m)) return; clearTimeout(rtT); rtT = setTimeout(rtPull, 1200); }
async function rtPull(){
  if (syncing || pulling || leerPend() || formAbierto()) { clearTimeout(rtT); rtT = setTimeout(rtPull, 3000); return; }
  const y = window.scrollY; try { await pull(); window.scrollTo(0, y); } catch (_) {}
}
const formAbierto = () => !!(SM || F || BF || IG || PF || IF);
/* trae y mezcla lo de la nube, y sube lo pendiente. Con un formulario abierto solo sube, para no mover lo que se está escribiendo */
async function traer(){
  if (!sb || !session || syncing || pulling || navigator.onLine === false) { if (leerPend()) scheduleSync(1500); return; }
  if (formAbierto()) { if (leerPend()) scheduleSync(300); else { clearTimeout(rtT); rtT = setTimeout(rtPull, 3000); } return; }
  const y = window.scrollY;
  try { await pull(); window.scrollTo(0, y); } catch (e) { if (S.demo || leerPend()) { setSync(navigator.onLine === false ? 'offline' : 'error', e && e.message); scheduleSync(30000); } }
}
function scheduleSync(ms){ clearTimeout(syncT); syncT = setTimeout(pushNow, ms || 900); }
/* todo lo que se guarda queda marcado como pendiente, haya o no sesión: así nunca se pisa al sincronizar */
function afterSave(){
  if (!sb || S.demo) return;
  try { localStorage.setItem(PEND, '1'); } catch (_) {}
  if (!session || navigator.onLine === false) { offlineHubo = true; setSync(session || cuentaGuardada() ? 'offline' : 'local'); if (!session) reintentarSesion(); return; }
  setSync('pendiente'); scheduleSync();
}
/* hay una cuenta guardada en el celular aunque la sesión no se haya podido renovar (sin internet) */
function cuentaGuardada(){ try { return !!localStorage.getItem('caudal.auth'); } catch (_) { return false; } }
let reintT = null;
function reintentarSesion(){
  if (!sb || session || !cuentaGuardada()) return;
  clearTimeout(reintT);
  sb.auth.getSession().then(({ data }) => { if (data && data.session) entrar(data.session); else if (!cuentaGuardada()) authScreen('Tu sesión venció. Entra de nuevo: lo que anotaste está guardado en este celular y se sube al entrar.'); else reintT = setTimeout(reintentarSesion, 30000); })
    .catch(() => { reintT = setTimeout(reintentarSesion, 30000); });
}
function entrar(s){
  const had = !!session; session = s;
  try { localStorage.setItem('caudal.cuenta', s.user.email || '1'); } catch (_) {}
  const a = document.getElementById('auth'); if (a) a.remove();
  if (S.demo) cargaMostrar();
  if (!had) pull().then(() => { rtStart(); iaNotesLoad(); }).catch(e => { setSync(navigator.onLine === false ? 'offline' : 'error', e && e.message); if (S.demo) cargaMostrar(true); scheduleSync(30000); render(); });
}
let syncMsg = '';
function setSync(st, msg){
  syncState = st; syncMsg = msg || '';
  cloudIcon();
  const el = document.getElementById('syncline'); if (el) el.textContent = syncText();
  const ss = document.getElementById('sidesync'); if (ss) { ss.textContent = ss.title = syncText(); ss.dataset.st = st; }
}
/* el logo de la cabecera muestra el estado (los movimientos y colores están en .logost, styles.css). SENAS: la seña sobre
   su punto cuando algo pide atención; la de ok solo se asoma un momento al terminar de subir */
const SENAS = { ok:'<path d="M5 12.5l4.5 4.5L19 7.5"/>', offline:'<path d="M5 5l14 14M19 5L5 19"/>', error:'<path d="M12 4v9M12 19v.1"/>', vacio:'<path d="M12 4v9M12 19v.1"/>',
  local:'<rect x="7" y="3" width="10" height="18" rx="2.5"/>' };
let senaT = 0;
function cloudIcon(){
  const b = document.getElementById('cloudst'); if (!b) return;
  const st = syncState || 'local', antes = b.dataset.st;
  b.title = syncText(); b.setAttribute('aria-label', 'Caudal. ' + b.title);
  if (antes === st) return;
  b.dataset.st = st; clearTimeout(senaT);
  const listo = st === 'ok' && antes === 'subiendo';
  if (SENAS[st]) b.querySelector('.logost-s').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">' + SENAS[st] + '</svg>';
  b.classList.toggle('sena', listo || (st !== 'ok' && !!SENAS[st]));
  if (listo) senaT = setTimeout(() => b.classList.remove('sena'), 1600);
}
document.addEventListener('click', e => {
  if (!e.target.closest('#cloudst')) return;
  if (syncState === 'error' || syncState === 'offline' || syncState === 'pendiente') { reintentarSesion(); scheduleSync(200); }
  if (syncState === 'local' || syncState === 'vacio') { go('ajustes', 'datos'); return toast(syncText(), 3000); }
  toast(syncText(), 2600);
});
function syncText(){
  return { ok:'Sincronizado' + (syncedAt ? ' · ' + new Date(syncedAt).toLocaleTimeString('es-CO', { hour:'numeric', minute:'2-digit' }) : ''), subiendo:'Guardando en tu nube…', pendiente:'Cambios por guardar…', offline:'Sin internet: todo queda guardado en ' + (isDesk() ? 'este computador' : 'el celular') + ' y se sube solo al volver', error:'No se pudo guardar. Reintentando…', vacio:'Tu nube está vacía: importa tu respaldo', local:'Solo en este dispositivo' }[syncState] || '';
}
window.addEventListener('online', () => { if (session) setTimeout(traer, 500); else reintentarSesion(); });
window.addEventListener('offline', () => { if (session || cuentaGuardada()) setSync('offline'); });
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !sb) return;
  if (!session) { reintentarSesion(); return; }
  await traer();
  rtStart();
});
/* volver a la ventana sin haberla ocultado (dos ventanas a la vista): se trae si pasó más de un minuto */
let traidoEn = Date.now();
window.addEventListener('focus', () => { if (Date.now() - Math.max(traidoEn, syncedAt) < 60000) return; traidoEn = Date.now(); traer(); });
/* al salir de la app se sube de una vez lo pendiente, sin esperar el segundo de siempre */
const subirAlSalir = () => { if (session && lastSnap && leerPend() && !syncing && !pulling && navigator.onLine !== false) { clearTimeout(syncT); pushNow(); } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') subirAlSalir(); });
window.addEventListener('pagehide', subirAlSalir);

/* IA en el servidor (Gemini) */
async function blobToB64(b){ const buf = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return { mime:b.type || 'image/jpeg', data:btoa(s) }; }
async function iaCall(prompt, json, images, task, extra){
  const imgs = images && images.length ? await Promise.all(images.map(blobToB64)) : [];
  const body = { prompt, json:!!json, images:imgs, task:task || 'registro', ...(extra || {}) };
  let { data, error } = await sb.functions.invoke('ia', { body });
  /* la petición no salió del celular (iPhone suele fallar el primer envío al volver de otra app): se reintenta una vez */
  if (error && error.name === 'FunctionsFetchError') { await new Promise(r => setTimeout(r, 900)); ({ data, error } = await sb.functions.invoke('ia', { body })); }
  if (error && error.name === 'FunctionsFetchError') throw { code:'network' };
  if (error) { let b = null; try { b = await error.context.json(); } catch (_) {}
    throw { code:(b && b.code) || 'upstream_error', message:(b && b.error) || error.message, text:b && b.code !== 'rate_limited' && b.code !== 'not_granted' ? b.error : '' }; }
  if (data && data.error) throw { code:data.code || 'upstream_error', message:data.error, text:data.error };
  if (!json) { if (!String(data.text || '').trim()) throw { code:'upstream_error', text:'La IA no alcanzó a responder. Intenta de nuevo.' }; return data.text; }
  try { return JSON.parse(data.text); } catch (_) { const m = String(data.text || '').match(/\{[\s\S]*\}|\[[\s\S]*\]/); if (m) return JSON.parse(m[0]); throw { code:'invalid_json', text:data.text }; }
}

/* llave de atajos */
let TOKEN_YA = false; /* una sola petición a la vez: la piden dos secciones de Ajustes */
async function loadToken(){
  if (!sb || !session || CTOKEN || TOKEN_YA) return; TOKEN_YA = true;
  try { await leerToken(); } catch (_) {} TOKEN_YA = false;
}
async function leerToken(){
  let { data } = await sb.from('shortcut_tokens').select('token').maybeSingle();
  if (!data) { const r = await sb.from('shortcut_tokens').insert({ user_id:session.user.id }).select('token').single(); data = r.data; }
  CTOKEN = data && data.token; if (CTOKEN && ui.view === 'ajustes') render();
}

/* con la cuenta iniciada y sin datos en este equipo: se espera a que lleguen los de la nube, sin mostrar los de ejemplo ni dejar anotar
   sobre ellos (eso se perdía al llegar los reales). Si la nube está vacía (caudal.vacia) no hay nada que esperar */
let cargaT = null;
function cargaMostrar(fallo){
  try { if (localStorage.getItem('caudal.vacia')) return; } catch (_) {}
  let el = document.getElementById('carga'); if (!el) { el = document.createElement('div'); el.id = 'carga'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  const red = navigator.onLine !== false, aviso = fallo || !red; clearTimeout(cargaT);
  el.innerHTML = '<div class="auth-in"><div class="brand" style="justify-content:center;gap:10px">' + LOGO + 'Caudal</div><h1 style="margin:20px 0 4px;font-weight:600;font-size:26px;text-align:center">' + (aviso ? (red ? 'Está tardando' : 'Sin internet') : 'Trayendo tus datos') + '</h1>' +
    '<p class="insight" style="text-align:center;margin-bottom:18px">' + (aviso ? 'Tus datos están a salvo en tu nube. ' + (red ? 'Se sigue intentando.' : 'Aparecen aquí apenas vuelva la conexión.') : 'Un momento.') + '</p>' + (aviso ? '<button class="btn block" type="button" id="carga-re">Reintentar</button>' : '') + '</div>';
  if (!aviso) cargaT = setTimeout(() => { if (document.getElementById('carga')) cargaMostrar(true); }, 8000);
}
function cargaQuitar(){ clearTimeout(cargaT); const el = document.getElementById('carga'); if (el) el.remove(); }
document.addEventListener('click', e => { if (!e.target.closest('#carga-re')) return; cargaMostrar(); if (session) traer(); else reintentarSesion(); });

/* pantalla de acceso */
function authScreen(msg){
  cargaQuitar();
  let el = document.getElementById('auth');
  if (!el) { el = document.createElement('div'); el.id = 'auth'; document.body.appendChild(el); }
  el.innerHTML = '<div class="auth-in"><div class="brand" style="justify-content:center;gap:10px">' + LOGO + 'Caudal</div>' +
    '<h1 style="margin:20px 0 4px;font-weight:600;font-size:26px;text-align:center">Entra a tu cuenta</h1><p class="insight" style="text-align:center;margin-bottom:18px">Tus datos viven en tu propia base y solo tú puedes verlos.</p>' +
    '<form class="form" id="authf" novalidate><input class="inp" id="au-mail" type="email" autocomplete="username" placeholder="Correo" aria-label="Correo">' +
    '<input class="inp" id="au-pass" type="password" autocomplete="current-password" placeholder="Contraseña" aria-label="Contraseña"><div class="err" id="au-err" style="margin:0">' + esc(msg || '') + '</div>' +
    '<button class="btn block" type="submit" id="au-in">Entrar</button>' +
    (navigator.onLine === false ? '<p class="insight" style="text-align:center;margin:4px 0 0">No hay internet. Puedes seguir usando Caudal: lo que anotes queda en este celular y se sube cuando entres.</p>' : '') +
    '<button class="tool" type="button" id="au-skip" style="align-self:center;border:0">' + (navigator.onLine === false ? 'Seguir sin internet' : 'Usar sin cuenta en este dispositivo') + '</button></form></div>';
}
async function authDo(kind){
  const mail = $('#au-mail').value.trim(), pass = $('#au-pass').value, err = $('#au-err');
  if (!mail || pass.length < 8) { err.textContent = 'Escribe tu correo y una contraseña de al menos 8 caracteres.'; return; }
  err.textContent = kind === 'up' ? 'Creando tu cuenta…' : 'Entrando…';
  const r = kind === 'up' ? await sb.auth.signUp({ email:mail, password:pass }) : await sb.auth.signInWithPassword({ email:mail, password:pass });
  if (r.error) { err.textContent = /invalid/i.test(r.error.message) ? 'Correo o contraseña incorrectos.' : /signups? not allowed|disabled/i.test(r.error.message) ? 'La creación de cuentas está cerrada. Entra con tu cuenta.' : r.error.message; return; }
  if (!r.data.session) { err.textContent = 'Revisa tu correo para confirmar la cuenta y luego entra.'; return; }
}
document.addEventListener('submit', e => { if (e.target.id === 'authf') { e.preventDefault(); authDo('in'); } }, true);
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return;
  if (el.id === 'au-up') return authDo('up');
  if (el.id === 'au-skip') { const a = document.getElementById('auth'); if (a) a.remove(); setSync('local'); return; }
  if (el.id === 'cl-sync') return pushNow();
  if (el.id === 'cl-out') {
    if (leerPend() && el.dataset.arm !== '1') { el.dataset.arm = '1'; el.textContent = '¿Cerrar igual?'; return toast('Hay cambios sin subir. Si cierras sesión quedan en este celular y se suben al volver a entrar.', 4000); }
    cerrandoSesion = true; sb.auth.signOut(); return; }
  if (el.id === 'cl-in') return authScreen();
  if (el.dataset.copy) { const v = el.dataset.copy; navigator.clipboard.writeText(v).then(() => toast('Copiado'), () => toast('No se pudo copiar')); }
});

function cloudCard(){
  if (!sb) return '';
  if (!session) return '<section class="card glow"><div class="card-h"><h2>Tu nube</h2></div><p class="insight">Estás usando Caudal solo en este dispositivo. Entra para guardar todo en tu base y usar la IA y los atajos.</p><button class="btn" id="cl-in">Entrar</button></section>';
  return '<section class="card glow"><div class="card-h"><h2>Tu nube</h2><span class="aside">' + esc(session.user.email || '') + '</span></div><p class="insight" id="syncline">' + syncText() + '</p>' +
    '<div class="two"><button class="btn ghost" id="cl-sync">Sincronizar</button><button class="btn ghost" id="cl-out">Cerrar sesión</button></div></section>';
}
function shortcutsCard(){
  if (!sb || !session) return '<section class="card"><div class="card-h"><h2>Registro automático</h2>' + SPARK + '</div><p class="insight">Entra a tu cuenta para que tu celular anote solo los movimientos del banco.</p></section>';
  loadToken();
  const ep = CLOUD.url + '/functions/v1/atajo';
  const step = (t, d) => '<details class="howto"><summary>' + t + '</summary><div>' + d + '</div></details>';
  const body = k => '<code>{"n": "' + k + '"}</code>';
  return '<section class="card"><div class="card-h"><h2>Registro automático</h2>' + SPARK + '</div>' +
    '<p class="insight">En Android, la app gratuita <b>MacroDroid</b> lee las notificaciones y los SMS del banco y los manda a <b>Por revisar</b> sin abrir Caudal. La IA descarta lo que no es un movimiento.</p>' +
    (CTOKEN ? '<div class="set" style="border-top:0"><div class="t"><b>Dirección con tu llave</b><span>La que pegas en MacroDroid.</span></div><button class="btn sm" data-copy="' + esc(ep + '?k=' + CTOKEN) + '">Copiar</button></div>' : '') +
    '<div class="set"' + (CTOKEN ? '' : ' style="border-top:0"') + '><div class="t"><b>Tu llave personal</b><span>' + (CTOKEN ? 'No la compartas: con ella se puede anotar en tu cuenta.' : 'Cargando…') + '</span></div>' + (CTOKEN ? '<button class="btn sm ghost" data-copy="' + esc(CTOKEN) + '">Copiar</button>' : '') + '</div>' +
    step('Con las notificaciones del banco', '1. Instala <b>MacroDroid</b> desde Play Store y dale el permiso de <b>acceso a notificaciones</b>.<br>2. <b>Agregar macro</b> → Disparador <b>Notificación</b> → <b>Notificación recibida</b> → elige las apps de tus bancos (Nequi, Bancolombia, Daviplata, Nu…).<br>3. Acción <b>Solicitud HTTP</b>: método <b>POST</b>, pega la <b>Dirección con tu llave</b>, contenido <b>JSON</b> con este cuerpo, poniendo el texto de la notificación con el botón de texto mágico:' + body('[título y texto de la notificación]') + '4. Guarda la macro y quita la optimización de batería de MacroDroid para que no se duerma.') +
    step('Con el SMS del banco', 'Igual que el anterior, con el disparador <b>SMS recibido</b> filtrado por el número o nombre de tu banco, y el texto del mensaje en "n".') +
    step('Compartir a Caudal', 'Con la app instalada, en cualquier notificación, SMS o correo: <b>Compartir</b> → <b>Caudal</b>. El texto llega a Por revisar.') +
    step('Ícono de gasto rápido', 'Mantén presionado el ícono de Caudal: salen <b>Anotar gasto</b> y <b>Anotar con IA</b>. Arrástralos a la pantalla de inicio para tenerlos a un toque.') +
    '<button class="btn ghost block" data-smart="banco">Probar el lector con una notificación</button></section>';
}

if (sb) {
  sb.auth.onAuthStateChange((ev, s) => {
    if (s) { if (!session) setTimeout(() => entrar(s)); else session = s; return; } /* setTimeout: no llamar a Supabase dentro de su propio aviso */
    if (ev !== 'SIGNED_OUT') return;
    const had = !!session; session = null; rtStop(); lastSnap = null; CTOKEN = null;
    if (had && cerrandoSesion) { cerrandoSesion = false; setSync('local'); authScreen('Cerraste sesión.'); }
    else if (!cuentaGuardada()) { setSync('local'); authScreen('Tu sesión venció. Entra de nuevo: lo que anotaste está guardado en este celular y se sube al entrar.'); }
  });
  try { if (cuentaGuardada() && S.demo) cargaMostrar(); } catch (_) {}
  if (cuentaGuardada()) setSync('offline'); /* mientras se renueva la sesión, se trabaja con lo del celular */
  sb.auth.getSession().then(({ data }) => {
    if (data.session) return;
    /* sin internet la sesión no se puede renovar, pero sigue guardada: se abre la app normal y se reintenta sola */
    if (cuentaGuardada()) { setSync('offline'); reintentarSesion(); }
    else authScreen();
  }).catch(() => { if (cuentaGuardada()) { setSync('offline'); reintentarSesion(); } else authScreen(); });
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache:'none' }).then(r => r.update()).catch(() => {});
/* versión nueva publicada: se recarga sola al abrir o volver a la app */
async function checkVersion(){
  if (location.protocol !== 'https:' || (SM || F || BF || IG || PF || IF)) return;
  try { const v = (await (await fetch('version.json?t=' + Date.now(), { cache:'no-store' })).json()).v;
    if (v && v !== BUILD) { let last = 0; try { last = +sessionStorage.getItem('caudal.reloaded') || 0; } catch (_) {}
      if (Date.now() - last > 60000) { try { sessionStorage.setItem('caudal.reloaded', String(Date.now())); if (PIN.abierto) sessionStorage.setItem('caudal.pinpase', String(Date.now())); } catch (_) {} location.reload(); } } } catch (_) {}
}
setTimeout(checkVersion); /* al terminar de cargar el script: antes, los formularios (F, PF...) aún no existen */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(); });

