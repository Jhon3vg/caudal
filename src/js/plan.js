/* ---------- Plan: cuánto quieres gastar al mes en cada categoría ----------
   Simplificado por pedido de Yeferson (30 dic): sin reparto del sueldo, clasificaciones, ahorro ni rubros. Solo lo que queda por gastar, una gráfica
   breve, los presupuestos por categoría, lo que quedó fuera del plan y los ingresos y pagos fijos (ingresos.js, recibos.js).
   - Se apaga y se enciende sin perder nada (planOn). Apagado, planFor devuelve null y toda la app funciona como si no hubiera plan.
   - De dónde salen los presupuestos: de S.budgets (categoría: valor). Si hay un plan de los de antes (S.plans) con valores de gasto, manda ese y se
     edita ahí mismo (presPoner): no se convierte nada, y lo que tenía de ahorro, cuentas e ingreso se conserva sin usarse.
   - planFor(p) da siempre la misma forma: { id, start, items:[{ id, name, amount, cats, every, fijo }] }, para no preguntar de dónde vino. */
S.plans = S.plans || [];
const planOn = () => (S.settings.avisos || {}).plan !== false; /* va dentro de avisos, que ya se sincroniza: no hace falta una columna nueva */
/* pago fijo: se paga de una vez (cadenas, recibos), no se reparte día a día en el mes */
const billCats = () => new Set(pagosFijos().filter(b => { const c = cat(b.categoryId); return b.active !== false && !b.auto && c && (c === servicios() || pagoPalabras(b).includes(norm(c.name))); }).map(b => b.categoryId)); /* solo categorías que son de recibos: un pago fijo en una general no la vuelve fija */
const isFijo = i => i.fijo === true || (i.fijo !== false && ((i.every || 1) > 1 || i.cats.some(c => billCats().has(c))));
function varBudget(pl, p){ return pl.items.filter(i => !isFijo(i)).reduce((a, i) => a + itemBudget(pl, i, p), 0); }
/* un pago fijo (servicio, cadena) cuenta como pagado en cuanto se registra un pago que cubra al menos la mitad:
   los servicios cambian de valor cada mes y casi nunca coinciden con lo presupuestado */
const fijoPaid = (s, b) => s > 0 && s >= b * 0.5;
function fijoState(s, b){ return fijoPaid(s, b) ? ['pos', 'Pagado ✓'] : s > 0 ? ['', 'Faltan ' + money(b - s)] : ['', 'Por pagar ' + money(b)]; }

/* el plan de antes que rige en un periodo, si tiene valores de gasto */
const conValor = i => (i.cats || []).length > 0 && i.amount > 0;
function planGuardado(p){ const v = (S.plans || []).filter(x => x.start <= p.e).sort((a, b) => b.start.localeCompare(a.start))[0]; return v && (v.items || []).some(conValor) ? v : null; }
function planFor(p){
  if (!planOn()) return null;
  const v = planGuardado(p), items = v ? v.items.filter(conValor)
    : Object.entries(S.budgets || {}).map(([id, amount]) => ({ c:cat(id), amount })).filter(x => x.c && x.c.type === 'gasto' && !x.c.parentId && x.amount > 0).map(({ c, amount }) => ({ id:c.id, name:c.name, amount, cats:[c.id] }));
  return items.length ? { id:v ? v.id : 'presupuestos', start:v ? v.start : '', items } : null;
}
/* cambia (o quita, con 0) el presupuesto de una categoría, donde esté guardado. k = la categoría o el id de lo que ya había */
function presPoner(k, v){
  const p0 = period(0), u = (S.plans || []).filter(x => x.start <= p0.e).sort((a, b) => b.start.localeCompare(a.start))[0], g = planGuardado(p0) || (u && (u.items || []).some(i => i.id === k) ? u : null), c = cat(k);
  if (!g) { if (c && v) S.budgets[k] = v; else delete S.budgets[k]; return; }
  const it = g.items.find(i => i.id === k) || g.items.find(i => (i.cats || []).includes(k));
  if (it) it.amount = v; else if (c && v) g.items.push({ id:uid(), name:c.name, amount:v, cls:'Esenciales', cats:[k], acc:null });
  if (!g.items.some(conValor)) presLimpiar(); /* quitó el último: que no reaparezcan los de antes de ese plan */
}
const presLimpiar = () => { for (const id of Object.keys(S.budgets || {})) if ((cat(id) || {}).type !== 'ingreso') delete S.budgets[id]; };
function itemOfCat(pl, catId){
  if (!pl || !catId) return null;
  const exact = pl.items.find(i => i.cats.includes(catId)); if (exact) return exact;
  const c = cat(catId); if (!c || !c.parentId) return null;
  return pl.items.find(i => i.cats.includes(c.parentId)) || null;
}
/* lo que se paga cada N meses (ej. agua bimensual): se aparta cada mes y el tope del periodo
   suma lo apartado y no usado en los N-1 periodos anteriores */
const prevPeriod = p => periodFor(iso(new Date(parseISO(p.s).getTime() - 864e5)));
function itemSpentIn(pl, i, p){ let s = 0; for (const t of S.transactions) if (inP(t, p) && (t.type === 'gasto' || t.type === 'transferencia') && itemOfCat(pl, t.categoryId) === i) s += enRubro(t, p); return s; }
function itemBudget(pl, i, p){
  const n = Math.max(1, Math.min(12, i.every || 1)); let b = i.amount || 0;
  if (n === 1) return b;
  let q = p;
  for (let k = 1; k < n; k++) { q = prevPeriod(q); if (q.e < pl.start) break; const s = itemSpentIn(pl, i, q); if (s >= (i.amount || 0) * 0.5 && s > 0) break; b += Math.max(0, (i.amount || 0) - s); }
  return b;
}
/* lo que se paga cada 2 o más meses (como el agua): el recibo nunca se marca como exceso */
const quietItem = i => !!i && (i.every || 1) > 1;
const everyTxt = n => n === 2 ? 'cada 2 meses' : n === 3 ? 'cada 3 meses' : n > 1 ? 'cada ' + n + ' meses' : 'mensual';

/* lo real del periodo contra el plan: lo gastado en cada presupuesto (r) y lo que ninguno cubre (out, outCats) */
function planReal(pl, p){
  const r = {}, outCats = {}; pl.items.forEach(i => r[i.id] = 0); let out = 0;
  for (const t of S.transactions) {
    if (!inP(t, p) || (t.type !== 'gasto' && t.type !== 'transferencia')) continue;
    const it = itemOfCat(pl, t.categoryId);
    if (it) r[it.id] += enRubro(t, p); /* un préstamo cuenta en el presupuesto de donde salió */
    else if (t.type === 'gasto') { out += t.amount; const c = parentOf(cat(t.categoryId)), k = c ? c.id : '_'; outCats[k] = (outCats[k] || 0) + t.amount; }
  }
  return { r, out, outCats };
}
/* lo que queda por gastar del plan en el periodo. Lo que te pasas en una categoría se descuenta del total, salvo en los recibos
   de cada 2 o más meses, que nunca cuentan como exceso. Inicio y Plan muestran este mismo número. */
function planQueda(pl, p, R){
  return pl.items.reduce((a, i) => { const b = itemBudget(pl, i, p), s = R.r[i.id] || 0; return a + b - (quietItem(i) ? Math.min(s, b) : s); }, 0);
}
const accShort = id => { const a = accById(id); if (!a) return 'Sin cuenta'; const m = a.name.match(/^\(([^)]+)\)/), n = m ? m[1].replace(/[^\p{L}\p{N} ]/gu, '').trim() : a.name;
  const ma = a.parentAcc && accById(a.parentAcc); return ma ? ma.name + ' · ' + n : n; }; /* una subcuenta lleva el nombre de su cuenta */

const EMOJI = /\p{Extended_Pictographic}️?/gu;
const partirEmoji = t => ({ name: t.replace(EMOJI, '').replace(/\s+/g, ' ').trim() || t, emoji: (t.match(EMOJI) || ['•'])[0] });

/* cómo va un presupuesto: lo usan la lista del Plan y las filas del tablero */
function rubroEstado(pl, i, p, R){
  const hoy = iso(new Date()), cur = hoy >= p.s && hoy <= p.e, s = R.r[i.id] || 0, b = itemBudget(pl, i, p), ideal = b * (cur ? (todayIdx(p) + 1) / daysIn(p) : 1), c0 = cat(i.cats[0]);
  let cls = '', msg;
  if (isFijo(i)) { [cls, msg] = fijoState(s, b); }
  else if (s > b) { cls = 'neg'; msg = 'Te pasaste ' + money(s - b); }
  else if (cur && s > ideal * 1.1 && s > 0) { cls = 'warn'; msg = 'Vas rápido · quedan ' + money(b - s); }
  else msg = 'Quedan ' + money(b - s);
  return { s, b, ideal, cls, msg, ico:(c0 && c0.emoji) || '•', nombre:partirEmoji(i.name).name };
}

/* ----- cómo va el plan: todo lo de la gráfica y su frase sale de aquí -----
   Lo esperado para hoy es la parte que toca de los gastos de todos los días más los pagos fijos que ya hiciste: pagar el arriendo el día 1 no es ir mal */
function planCurva(pl, p, R){
  const N = daysIn(p), ti = todayIdx(p), B = pl.items.reduce((a, i) => a + itemBudget(pl, i, p), 0), V = varBudget(pl, p), dia = new Array(N).fill(0), fijo = new Map();
  const toca = pl.items.map(i => ({ i, f:isFijo(i), b:itemBudget(pl, i, p) }));
  for (const t of S.transactions) { if (!inP(t, p) || (t.type !== 'gasto' && t.type !== 'transferencia')) continue; const it = itemOfCat(pl, t.categoryId), x = it && toca.find(y => y.i === it); if (!x) continue;
    let v = enRubro(t, p); const d = dayIdx(p, t.date); if (quietItem(it)) { v = Math.min(v, Math.max(0, x.b - (x.s || 0))); x.s = (x.s || 0) + v; } /* un recibo de cada 2 meses nunca cuenta como exceso, igual que en planQueda */
    dia[d] += v; if (x.f) { const l = fijo.get(x) || fijo.set(x, new Array(N).fill(0)).get(x); l[d] += v; } }
  const lleva = cum(dia).slice(0, Math.max(0, ti + 1)), fj = [...fijo].map(([x, l]) => cum(l).map(v => Math.min(v, x.b)));
  const espera = lleva.map((_, d) => V * (d + 1) / N + fj.reduce((a, l) => a + l[d], 0));
  return { N, ti, B, lleva, espera, usado:lleva[lleva.length - 1] || 0, hoy:espera[espera.length - 1] || 0 };
}
function planGrafica(pl, p, R){
  const C = planCurva(pl, p, R), { N, ti, B, lleva, espera } = C, vivo = iso(new Date()) <= p.e; if (ti < 0) return '<div class="empty">Este periodo aún no empieza.</div>';
  const desk = isDesk(), W = desk ? 640 : 340, H = desk ? 190 : 150, L = 6, Rg = 6, T = 20, Bm = 20, mx = Math.max(B, C.usado, 1) * 1.06, X = d => L + (N <= 1 ? 0 : d * (W - L - Rg) / (N - 1)), Y = v => T + (H - T - Bm) * (1 - v / mx);
  const linea = l => l.map((v, d) => (d ? 'L' : 'M') + X(d).toFixed(1) + ',' + Y(v).toFixed(1)).join(''), x = X(ti), y = Y(C.usado), f = d => { const q = new Date(p.start); q.setDate(q.getDate() + d); return fmtShort(q); };
  return '<div class="legend">' + lgLinea(PAL.rojo, 'grueso', 'Lo que llevas') + lgLinea(PAL.gris, 'dash', 'Lo esperado') + lgLinea(PAL.velo(.55), '', 'Tu plan') + '</div>' +
    '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Llevas ' + money(C.usado) + ' de ' + money(B) + ' del plan">' +
    '<line x1="' + L + '" x2="' + (W - Rg) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="' + PAL.velo(.12) + '"/>' +
    '<line x1="' + L + '" x2="' + (W - Rg) + '" y1="' + Y(B).toFixed(1) + '" y2="' + Y(B).toFixed(1) + '" stroke="' + PAL.tinta + '" stroke-opacity=".55" stroke-width="1.4"/><text x="' + L + '" y="' + (Y(B) - 5).toFixed(1) + '" style="fill:' + PAL.tinta + '">' + short(B) + '</text>' +
    '<path d="' + linea(espera) + (ti < N - 1 ? 'L' + X(N - 1).toFixed(1) + ',' + Y(B).toFixed(1) : '') + '" stroke="' + PAL.gris + '" stroke-width="1.5" stroke-dasharray="3 4" fill="none"/>' +
    '<path d="' + linea(lleva) + '" stroke="' + PAL.rojo + '" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4.5" fill="' + PAL.tinta + '" stroke="' + PAL.rojo + '" stroke-width="2.5"/>' +
    '<text x="' + L + '" y="' + (H - 4) + '">' + f(0) + '</text>' + (vivo && ti > N * .18 && ti < N * .82 ? '<text x="' + x.toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle" style="fill:' + PAL.tinta + '">Hoy</text>' : '') + '<text x="' + (W - Rg) + '" y="' + (H - 4) + '" text-anchor="end">' + f(N - 1) + '</text></svg></div>';
}
/* una o dos frases: cómo va el total y la categoría que más pide atención */
function planFrase(pl, p, R){
  const C = planCurva(pl, p, R), vivo = iso(new Date()) <= p.e, dif = C.usado - (vivo ? C.hoy : C.B), l = pl.items.filter(i => !isFijo(i)).map(i => rubroEstado(pl, i, p, R));
  const peor = l.filter(e => e.s > e.b).sort((a, b) => (b.s - b.b) - (a.s - a.b))[0] || (vivo && l.filter(e => e.cls === 'warn').sort((a, b) => b.s / b.b - a.s / a.b)[0]);
  const t = C.usado > C.B ? 'Ya pasaste el plan por <b>' + money(C.usado - C.B) + '</b>.' : !vivo ? 'Cerraste dentro del plan.' : Math.abs(dif) < C.B * .02 ? 'Vas justo en lo esperado para hoy.' : 'Vas <b>' + aprox(Math.abs(dif)) + '</b> por ' + (dif > 0 ? 'encima' : 'debajo') + ' de lo esperado para hoy.';
  return '<p class="insight">' + t + (peor ? ' ' + (peor.s > peor.b ? 'Lo que más se pasó: <b>' : 'Ojo con <b>') + esc(peor.nombre) + '</b>.' : '') + '</p>';
}

/* ----- tarjetas ----- */
const planBtn = () => '<button type="button" class="pill planon" data-planon role="switch" aria-checked="' + planOn() + '" aria-pressed="' + planOn() + '">' + (planOn() ? 'Activo' : 'Apagado') + '</button>';
const planEdit = t => '<button type="button" class="pill" data-pedit>' + (t || 'Editar') + '</button>';
const hayPresupuestos = () => !!planGuardado(period(0)) || Object.entries(S.budgets || {}).some(([id, v]) => v > 0 && (cat(id) || {}).type === 'gasto');
/* sin plan a la vista: apagado, o todavía sin presupuestos */
function planVacio(){
  if (!hayPresupuestos()) return '<section class="card glow"><div class="card-h"><h2>Tu plan</h2></div><p class="insight">Di cuánto quieres gastar al mes en cada categoría y Caudal te muestra cuánto te queda.</p><button type="button" class="btn block" data-pedit>Poner presupuestos</button></section>';
  if (planOn()) return '<section class="card"><div class="card-h"><h2>Tu plan</h2><div class="pills">' + planEdit() + planBtn() + '</div></div><p class="insight">En este periodo no había presupuestos.</p></section>';
  return '<section class="card"><div class="card-h"><h2>Tu plan</h2><div class="pills">' + planEdit() + planBtn() + '</div></div><p class="insight">Está apagado: no se compara nada ni te avisa si te pasas. Tus presupuestos siguen guardados.</p></section>';
}
/* las filas de cada presupuesto; en el computador van en columnas */
const presOrden = (pl, p, R) => pl.items.map(i => ({ i, e:rubroEstado(pl, i, p, R) })).sort((a, b) => b.e.s / (b.e.b || 1) - a.e.s / (a.e.b || 1));
function presupuestosCard(pl, p, R){
  const l = presOrden(pl, p, R), desk = isDesk(), n = l.length;
  const fila = ({ i, e }) => { const mx = Math.max(e.b, e.s, 1);
    return '<button type="button" class="bullet pitem" data-pbud="' + esc(i.id) + '"><span class="catline"><span class="em">' + esc(e.ico) + '</span><span class="nm">' + esc(e.nombre) + '</span><span class="am num ' + e.cls + '">' + e.msg.replace('Vas rápido · q', 'Q') + '</span></span>' +
      '<span class="btrack"><span class="fill ' + (e.cls === 'pos' ? '' : e.cls) + '" style="width:' + (e.s / mx * 100).toFixed(1) + '%"></span></span><span class="meta num"><span>' + money(e.s) + ' de ' + money(e.b) + '</span><span>' + (quietItem(i) ? 'se paga ' + everyTxt(i.every) : isFijo(i) ? 'pago fijo' : e.cls === 'warn' ? 'vas rápido' : '') + '</span></span></button>'; };
  return '<section class="card"><div class="card-h"><h2>Presupuestos</h2>' + (desk ? '' : planEdit()) + '</div>' +
    (desk ? '<div class="tb-rs" style="--n:' + (n < 4 ? n : n % 3 === 1 ? 2 : 3) + '">' + l.map(({ i, e }) => tbRubro(e, 'data-pbud="' + esc(i.id) + '"')).join('') + '</div>' : '<div>' + l.map(fila).join('') + '</div>') + '</section>';
}
/* gastos de categorías sin presupuesto; tocar una deja ponérselo */
function planFuera(R){
  const l = Object.entries(R.outCats).sort((a, b) => b[1] - a[1]); if (!l.length) return '';
  return '<section class="card"><div class="card-h"><h2>Fuera del plan</h2><span class="aside num">' + money(R.out) + '</span></div><p class="insight">Gastos en categorías sin presupuesto. Toca una para ponérselo.</p><div>' +
    l.map(([id, v]) => { const c = cat(id); return '<button type="button" class="brow"' + (c ? ' data-pedit="' + esc(id) + '"' : ' disabled') + '><span class="ico">' + esc((c && c.emoji) || '•') + '</span><span class="t"><b>' + esc(c ? c.name : 'Sin categoría') + '</b></span><span class="r"><span class="num">' + money(v) + '</span></span></button>'; }).join('') + '</div></section>';
}
const planCifras = (pl, p, R) => { const hoy = iso(new Date()), cur = hoy >= p.s && hoy <= p.e, left = planQueda(pl, p, R), B = pl.items.reduce((a, i) => a + itemBudget(pl, i, p), 0), usado = B - left, dias = daysIn(p) - todayIdx(p);
  return { cur, left, B, usado, dias, porDia:cur && left > 0 ? left / Math.max(1, dias) : 0 }; };
function vPlan(p){
  const pl = planFor(p), cab = '<div class="hello"><h1>Plan</h1><p>' + (pl ? 'Lo que planeaste contra lo que pasó' : 'Presupuestos, ingresos y pagos fijos') + '</p></div>';
  if (!pl) return cab + planVacio() + ingresosCard() + pagosCard(p);
  const R = planReal(pl, p), c = planCifras(pl, p, R);
  return cab + '<section class="card glow"><div class="card-h"><span class="label">' + (c.left < 0 ? 'Te pasaste del plan' : c.cur ? 'Te queda por gastar' : 'Quedó sin gastar') + '</span>' + planBtn() + '</div>' +
    '<div class="big num ' + (c.left < 0 ? 'neg' : '') + '"><small>$</small>' + nf.format(Math.abs(c.left)) + '</div>' +
    '<div class="stats3 pl-r' + (c.porDia ? '' : ' two-col') + '"><div><span>' + (c.cur ? 'Llevas' : 'Gastaste') + '</span><b class="num">' + money(c.usado) + '</b></div><div><span>Tu plan</span><b class="num">' + money(c.B) + '</b></div>' + (c.porDia ? '<div><span>Por día</span><b class="num">' + aprox(c.porDia) + '</b></div>' : '') + '</div>' +
    planGrafica(pl, p, R) + planFrase(pl, p, R) + '</section>' + presupuestosCard(pl, p, R) + planFuera(R) + ingresosCard() + pagosCard(p);
}

/* ----- editar: todas las categorías con su valor, en una sola hoja. Se guarda al escribir ----- */
const presCampo = (k, v, n) => '<input inputmode="numeric" class="num" data-presup="' + esc(k) + '" value="' + (v ? nf.format(v) : '') + '" placeholder="Sin límite" aria-label="Presupuesto de ' + esc(n) + '">';
const presTotal = () => { const g = planGuardado(period(0)); return g ? g.items.filter(conValor).reduce((a, i) => a + i.amount, 0) : Object.entries(S.budgets || {}).reduce((a, [id, v]) => a + ((cat(id) || {}).type === 'gasto' ? v : 0), 0); };
let PRES_DEL = false;
function presupuestosSheet(foco){
  PRES_DEL = false;
  const g = planGuardado(period(0)), cs = S.categories.filter(c => !c.parentId && c.type === 'gasto'), con = [], ya = new Set();
  if (g) for (const i of g.items.filter(conValor)) { const l = i.cats.map(cat).filter(Boolean); l.forEach(c => ya.add(c.id)); con.push({ k:i.id, e:(l[0] || {}).emoji, n:partirEmoji(i.name).name, s:l.length > 1 ? l.map(c => c.name).join(', ') : quietItem(i) ? 'Se paga ' + everyTxt(i.every) + ': es lo que apartas al mes' : '', v:i.amount, c:l.map(c => c.id) }); }
  else for (const c of cs) if (S.budgets[c.id] > 0) { ya.add(c.id); con.push({ k:c.id, e:c.emoji, n:c.name, v:S.budgets[c.id], c:[c.id] }); }
  const sin = cs.filter(c => !c.hidden && !ya.has(c.id)).map(c => ({ k:c.id, e:c.emoji, n:c.name, c:[c.id] })); if (foco) sin.sort((a, b) => b.c.includes(foco) - a.c.includes(foco));
  const fila = x => '<div class="set"><div class="t"><b>' + esc((x.e || '•') + ' ' + x.n) + '</b>' + (x.s ? '<span>' + esc(x.s) + '</span>' : '') + '</div>' + presCampo(x.k, x.v, x.n) + '</div>', fijos = pagosMes();
  openSheet('<div class="sheet-h"><b id="sheet-title">Tus presupuestos</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form" id="presups"><section class="card glow" style="padding:16px"><span class="label">En total al mes</span><div class="tile-v num" id="budtot">' + money(presTotal()) + '</div>' + (fijos ? '<span class="tile-s">Tus pagos fijos suman ≈ ' + aprox(fijos) + ' al mes</span>' : '') + '</section>' +
    (con.length ? '<div>' + con.map(fila).join('') + '</div>' : '') + (sin.length ? '<div class="field"><span class="label">' + (con.length ? 'Sin presupuesto' : 'Escribe cuánto quieres gastar al mes') + '</span><div>' + sin.map(fila).join('') + '</div></div>' : '') +
    '<button type="button" class="btn block" data-close>Listo</button>' + (con.length ? '<button type="button" class="btn ghost block" data-presdel>Quitar todos los presupuestos</button>' : '') + '</div>', 'plan');
  const el = foco && [...document.querySelectorAll('#presups [data-presup]')].find(x => x.dataset.presup === foco || (con.find(y => y.k === x.dataset.presup) || { c:[] }).c.includes(foco)); if (el) setTimeout(() => el.focus(), 320);
}
document.addEventListener('input', e => { const t = e.target; if (t.dataset.presup === undefined) return; const v = pesosCampo(t); presPoner(t.dataset.presup, v); save(); const x = $('#budtot'); if (x) x.textContent = money(presTotal()); });
document.addEventListener('change', e => { if (e.target.dataset.presup !== undefined) render(); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-planon],[data-pedit],[data-presdel],[data-pbud]'); if (!b) return; const d = b.dataset; e.stopPropagation();
  if (d.pbud) return budSheet(d.pbud);
  if (d.pedit !== undefined) return presupuestosSheet(d.pedit);
  if (d.planon !== undefined) { const on = !planOn(); avGuardar(c => { c.plan = on; }); return toast(on ? 'Plan activo' : 'Plan apagado. Tus presupuestos siguen guardados', 0, 'plan'); }
  if (!PRES_DEL) { PRES_DEL = true; b.textContent = 'Toca otra vez para quitarlos'; b.className = 'btn danger block'; return; }
  const g = planGuardado(period(0)); if (g) g.items.forEach(i => { if (conValor(i)) i.amount = 0; }); presLimpiar(); save(); closeSheet(); render(); toast('Presupuestos quitados. Tus movimientos no cambian', 0, 'plan');
}, true);

/* un presupuesto: cuánto queda, su valor para cambiarlo ahí mismo y sus gastos */
function budSheet(id){
  const p = period(ui.offset), pl = planFor(p), it = pl && pl.items.find(i => i.id === id); if (!it) return;
  const list = S.transactions.filter(t => (t.type === 'gasto' || t.type === 'transferencia') && inP(t, p) && itemOfCat(pl, t.categoryId) === it && enRubro(t, p) > 0);
  const s = list.reduce((a, t) => a + enRubro(t, p), 0), b = itemBudget(pl, it, p), q = quietItem(it);
  openSheet('<div class="sheet-h"><b id="sheet-title">' + esc(it.name) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + (q ? 'Se paga ' + everyTxt(it.every) + ' con lo apartado' : s > b ? 'Te pasaste' : 'Te queda') + '</span><div class="tile-v num ' + (s > b && !q ? 'neg' : '') + '">' + (q ? (s > 0 ? 'Pagado ✓' : 'Apartas ' + money(it.amount) + ' al mes') : money(Math.abs(b - s))) + '</div><span class="tile-s">Llevas ' + money(s) + ' de ' + money(b) + ' en ' + plural(list.length, 'gasto', 'gastos') + '</span></section>' +
    '<div class="set" style="border-top:0"><div class="t"><b>Presupuesto al mes</b></div>' + presCampo(it.id, it.amount, it.name) + '</div>' +
    (list.length ? '<div>' + list.map(txRow).join('') + '</div>' : '<div class="empty">Sin gastos en este presupuesto.</div>') + '</div>', 'plan');
}

/* ----- al registrar: cuánto queda en ese presupuesto antes de guardar ----- */
/* lo que de verdad cuenta en el presupuesto: el total sin las otras partes ni la parte de otra persona */
const tuParte = () => Math.max(0, Math.abs(F.amount || 0) - partsSum() - ajenaMonto());
function formBud(){
  if (!F || F.type !== 'gasto' || !(F.sub || F.parent)) return '';
  const cid = F.sub || F.parent, p = periodFor(F.date || iso(new Date())), pl = planFor(p);
  let name, b, s = 0;
  const it = pl && itemOfCat(pl, cid);
  if (it && quietItem(it)) return '<div class="fbud" id="f-bud" data-left=""><span>' + esc(it.name) + ': se paga ' + everyTxt(it.every) + ' con lo que apartas, no cuenta como exceso</span></div>';
  if (it) { name = it.name; b = itemBudget(pl, it, p); for (const t of S.transactions) if (t.id !== F.id && (t.type === 'gasto' || t.type === 'transferencia') && inP(t, p) && itemOfCat(pl, t.categoryId) === it) s += enRubro(t, pl, p); }
  else return pl ? '<div class="fbud" id="f-bud" data-left=""><span>Fuera del plan</span></div>' : '';
  return '<div class="fbud" id="f-bud" data-left="' + (b - s) + '" data-name="' + esc(name) + '">' + fbudTxt(name, b - s, tuParte()) + '</div>';
}
function fbudTxt(name, left, amt){
  if (!amt) return left >= 0 ? '<span>' + esc(name) + ': te quedan <b>' + money(left) + '</b></span>' : '<span>' + esc(name) + ': ya te pasaste <b class="neg">' + money(-left) + '</b></span>';
  const after = left - amt;
  return after >= 0 ? '<span>' + esc(name) + ': después de este gasto te quedan <b>' + money(after) + '</b></span>' : '<span>' + esc(name) + ': con este gasto te pasas <b class="neg">' + money(-after) + '</b></span>';
}
/* el aviso se actualiza al escribir el valor en el listener de eventos.js, con tuParte() */
const fbudRefrescar = () => { const fb = $('#f-bud'); if (fb && fb.dataset.left !== '') fb.innerHTML = fbudTxt(fb.dataset.name, +fb.dataset.left, tuParte()); };
