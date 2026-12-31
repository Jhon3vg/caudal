/* ---------- Tu presupuesto: la tarjeta de Plan donde se decide (pedido de Yeferson, 30 dic). Siempre a la vista, como las demás tarjetas (31 dic) ----------
   Solo va plegado lo que se usa poco: las categorías sin presupuesto y qué hacer si entra más de lo esperado.
   En orden: 1) cuánto esperas que entre en el periodo, 2) qué parte es para gastar, 3) lo que no se gasta: ahorro por cuenta y excedente,
   4) cuánto de lo de gastar va para cada categoría.
   - Viven en settings.avisos.mes, junto a plan (planOn), y se sincronizan sin una columna nueva: i ingreso, g para gastar, a { cuenta: ahorro },
     e la cuenta del excedente y r qué hacer si entra más de lo esperado ('e' va al excedente, 'a' al ahorro, 'p' a todo por igual).
   - Siempre se cumple ingreso = gasto + ahorro + excedente: el excedente no se escribe, es lo que sobra.
   - Lo extra de un periodo se calcula (mesReal), no se guarda: solo cambia ese periodo y el presupuesto de base queda igual.
     Los de cada categoría siguen donde estaban (presPoner, en plan.js). Son los mismos para todos los periodos hasta que se cambien.
   - Control: una categoría nunca sube más de lo que queda por repartir (presTope). Lo que ya estaba por encima no se recorta solo: se avisa y se
     puede bajar, no subir. Sin ingreso no hay límite, para no estorbarle a quien ya tenía presupuestos.
   - Cada valor se escribe o se pone tocando su barra (o arrastrando de lado). Se guarda al momento; lo de alrededor se repinta al terminar. */
const mesPlan = () => { const m = (S.settings.avisos || {}).mes || {}, i = +m.i || 0, a = {}; for (const [k, v] of Object.entries(m.a || {})) if (accById(k)) a[k] = +v || 0;
  return { i, g:Math.min(+m.g || 0, i), a, e:accById(m.e) ? m.e : '', r:m.r || 'e' }; };
const mesGuarda = x => { S.settings.avisos = { ...(S.settings.avisos || {}), mes:{ ...((S.settings.avisos || {}).mes || {}), ...x } }; };
const mesPoner = (i, g) => mesGuarda({ i:Math.round(i), g:Math.round(Math.min(g, i)) });
const ahorroDe = m => Object.values(m.a).reduce((x, v) => x + v, 0);
/* al mil hacia abajo: así las partes nunca suman más que lo que entró */
const conExtra = (v, f) => f > 1 ? Math.max(v, Math.floor(v * f / 1000 + 1e-9) * 1000) : v;
/* el presupuesto de un periodo con lo que de verdad entró: lo que pase del ingreso esperado se reparte según la regla */
function mesReal(p){
  const m = mesPlan(), ah = ahorroDe(m), entro = m.i ? totalsTuyo(p).inc : 0, x = m.i ? Math.max(0, entro - m.i) : 0, f = m.r === 'p' && x ? 1 + x / m.i : 1, a = {};
  for (const [k, v] of Object.entries(m.a)) a[k] = m.r === 'p' ? conExtra(v, f) : m.r === 'a' && ah ? v + Math.floor(x * v / ah) : v;
  if (m.r === 'a' && ah && x) { const k = Object.keys(a).sort((q, w) => a[w] - a[q])[0]; a[k] += x - (Object.values(a).reduce((q, v) => q + v, 0) - ah); } /* los pesos del redondeo */
  const g = conExtra(m.g, f), ahorro = Object.values(a).reduce((q, v) => q + v, 0);
  return { entro, x, f, i:m.i + x, g, a, ahorro, e:m.i + x - g - ahorro };
}
/* lo que ha llegado a una cuenta este periodo desde otras cuentas propias, menos lo que volvió a salir */
const pasadoA = (id, p) => S.transactions.reduce((s, t) => t.type !== 'transferencia' || t.pending || !inP(t, p) || t.accountId === t.toAccountId || !esPropia(accById(t.accountId)) || !esPropia(accById(t.toAccountId)) ? s : s + (t.toAccountId === id ? t.amount : t.accountId === id ? -t.amount : 0), 0);
/* saltos redondos: el primero de la lista que sea al menos el 1 % del total de la barra */
const presSalto = tot => [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].find(s => s >= tot / 100) || 1e6;
const alMil = v => v >= 1000 ? Math.round(v / 1000) * 1000 : v;
const pctTxt = (v, t) => { const x = t ? v / t * 100 : 0; return x > 0 && x < 1 ? '< 1 %' : Math.round(x) + ' %'; };
/* lo que queda disponible para una categoría: lo de gastar menos lo de las demás */
const presTope = k => { const m = mesPlan(), { i, g } = m;
  if (k === '_g') return Math.max(0, i - ahorroDe(m)); if (k.startsWith('a:')) return Math.max(0, i - g - ahorroDe(m) + (m.a[k.slice(2)] || 0));
  return i ? Math.max(0, g - (presTotal() - presValor(k))) : Infinity; };
/* el valor de un campo y el total de su barra */
const presVal = k => { const m = mesPlan(); return k === '_i' ? m.i : k === '_g' ? m.g : k.startsWith('a:') ? m.a[k.slice(2)] || 0 : presValor(k); };
const presBase = k => { const m = mesPlan(); return k === '_g' ? m.i : k.startsWith('a:') ? m.i - m.g : m.g; };
/* lo que suele entrar: la mitad de los últimos 3 periodos con ingresos o, sin historia, los ingresos fijos */
function ingSugerido(){
  const l = [-1, -2, -3].map(n => totalsTuyo(period(n)).inc).filter(v => v > 0), f = ingresosTodos().filter(g => g.on !== false && g.clase !== 'rend').reduce((a, g) => a + (+g.estimate || 0) * (g.day2 ? 2 : 1) / (+g.every || 1), 0);
  return Math.round((l.length ? medianaDe(l) : f) / 10000) * 10000;
}
/* las categorías en su orden de siempre, para que ninguna salte de lugar mientras se edita */
function presFilas(){
  const g = planGuardado(period(0)), ya = new Set(), l = [];
  if (g) for (const i of g.items.filter(x => conValor(x) || (x.cats || []).length > 1)) { const c = i.cats.map(cat).filter(Boolean); if (!c.length) continue; c.forEach(x => ya.add(x.id)); l.push({ k:i.id, e:c[0].emoji, n:partirEmoji(i.name).name, s:c.length > 1 ? c.map(x => x.name).join(', ') : quietItem(i) ? 'Se paga ' + everyTxt(i.every) + ': es lo que apartas al mes' : '', c:c.map(x => x.id) }); }
  for (const c of S.categories) if (!c.parentId && c.type === 'gasto' && !ya.has(c.id) && (!c.hidden || presValor(c.id) > 0)) l.push({ k:c.id, e:c.emoji, n:c.name, s:'', c:[c.id] });
  return l;
}

const prsInput = (k, v, n, ph) => '<span class="prs-in"><i>$</i><input inputmode="numeric" class="num" autocomplete="off" data-presup="' + esc(k) + '" value="' + (v ? nf.format(v) : '') + '" placeholder="' + (ph || '0') + '" aria-label="' + esc(n) + '"></span>';
const prsBarra = (k, n) => '<div class="prs-b" data-pbar="' + esc(k) + '" role="slider" tabindex="0" aria-label="' + esc(n) + '" aria-valuemin="0"><span class="prs-c"><span class="prs-t"><i class="lib"></i><i class="val"></i></span><i class="prs-p"></i></span><b class="prs-pc num"></b></div>';
function presVer(){
  const { i } = mesPlan(), sug = i ? 0 : ingSugerido(), fijos = pagosMes();
  const h = '<div class="prs-f"><div class="prs-h"><span class="t"><b>Ingreso esperado</b><small>En cada periodo</small></span>' + prsInput('_i', i, 'Ingreso esperado del periodo') + '</div>' + (sug ? '<button type="button" class="pill solid" data-prsug="' + sug + '">Usar ' + money(sug) + ', lo que suele entrar</button>' : '') + '</div>';
  if (!i) return h + '<p class="insight">Con ese valor defines cuánto es para gastar y lo repartes entre tus categorías.</p>';
  const m = mesPlan(), fila = (k, n, s, quita) => '<div class="prs-f' + (k.startsWith('a:') ? ' ah' : '') + '" data-prsf="' + esc(k) + '"><div class="prs-h"><span class="t"><b>' + n + '</b><small>' + (s || '') + '</small></span>' + prsInput(k, presVal(k), n) + (quita || '') + '</div>' + prsBarra(k, n) + '</div>';
  const libres = cuentasOrden().filter(a => esPropia(a) && !(a.id in m.a)), elige = (id, t, l, v) => '<select class="inp" id="' + id + '" aria-label="' + t + '"><option value="">' + t + '</option>' + l.map(a => '<option value="' + esc(a.id) + '"' + (a.id === v ? ' selected' : '') + '>' + esc(accShort(a.id)) + '</option>').join('') + '</select>';
  const parte = (k, t, c) => '<div class="prs-p2" data-prsh="' + k + '"><div class="prs-tt"><span class="t"><b>' + t + '</b><small></small></span><b class="num"></b></div>' + c + '</div>';
  const pliega = (k, t, s, c) => '<details class="prs-d" data-prsd="' + k + '"' + ((ui.prsd || {})[k] ? ' open' : '') + '><summary><span class="t"><b>' + t + '</b><small' + (k === 'regla' ? ' id="prs-ex"' : '') + '>' + s + '</small></span>' + CHEV + '</summary>' + c + '</details>';
  const regla = [['e', 'Al excedente'], ['a', 'Al ahorro'], ['p', 'A todo']], cats = presFilas(), con = cats.filter(x => presValor(x.k) > 0), sin = con.length ? cats.filter(x => !(presValor(x.k) > 0)) : [];
  const filas = l => '<div class="prs-l cat">' + l.map(x => fila(x.k, esc((x.e || '•') + ' ' + x.n), esc(x.s)).replace('data-prsf', 'data-cats="' + esc(x.c.join(' ')) + '" data-s="' + esc(x.s) + '" data-prsf')).join('') + '</div>';
  return '<div class="prs-cols"><div class="prs-col">' + h + fila('_g', 'Para gastar') +
    '<div class="prs-tot"><div class="prs-s" id="prs-s" aria-hidden="true"></div><div class="prs-lg" id="prs-lg"></div></div>' +
    parte('no', 'Ahorro y excedente', '<div class="prs-l">' + Object.keys(m.a).map(id => fila('a:' + id, esc(accShort(id)), '', '<button type="button" class="prs-x" data-prsx="' + esc(id) + '" aria-label="Quitar ' + esc(accShort(id)) + ' del ahorro">✕</button>')).join('') +
      (libres.length ? elige('prs-a', '+ Ahorrar en una cuenta', libres) : '') +
      '<div class="prs-f"><div class="prs-h"><span class="t"><b>Excedente disponible</b><small id="prs-e2"></small></span><b class="num" id="prs-e"></b></div>' + elige('prs-ec', 'Elige en qué cuenta queda', cuentasOrden().filter(esPropia), m.e) + '</div></div>') +
    pliega('regla', 'Si entra más de lo esperado', '', '<div class="pills">' + regla.map(([k, t]) => '<button type="button" class="pill" data-prsr="' + k + '" aria-pressed="' + (m.r === k) + '">' + t + '</button>').join('') + '</div>') + '</div><div class="prs-col">' +
    parte('cat', 'Gasto por categoría', (fijos ? '<small class="prs-fj">Tus pagos fijos suman ≈ ' + aprox(fijos) + ' al mes.</small>' : '') + filas(con.length ? con : cats)) +
      (sin.length ? pliega('sin', 'Sin presupuesto', plural(sin.length, 'categoría', 'categorías'), filas(sin)) : '') +
      (presTotal() ? '<button type="button" class="btn ghost block" data-presdel>Quitar todos los presupuestos</button>' : '') + '</div></div>';
}
function presCab(){
  const { i, g } = mesPlan(), t = presTotal(), falta = g - t;
  return '<div class="card-h"><h2>Tu presupuesto</h2><b class="num">' + (g || t ? money(g || t) : 'Sin definir') + '</b></div><p class="insight">' +
    (!i ? (t ? 'Falta tu ingreso esperado' : 'Cuánto entra y cuánto va a cada cosa') : falta < 0 ? 'Repartiste ' + money(-falta) + ' de más' : falta ? 'Te falta repartir ' + money(falta) : pctTxt(g, i) + ' del ingreso, todo repartido') + '</p>';
}
const presCuerpo = () => '<div id="prs-cab">' + presCab() + '</div>' + presVer();
const presSeccion = () => '<div id="presu"><section class="card">' + presCuerpo() + '</section></div>';

/* pone al día barras, porcentajes y totales sin rehacer los campos: así no se pierde lo que se está escribiendo */
function presPinta(){
  const el = $('#presu'); if (!el) return; const { i, g } = mesPlan(), t = presTotal(); $('#prs-cab').innerHTML = presCab();
  if (!$('#prs-s')) return;
  const m = mesPlan(), R = mesReal(period(0)), ah = ahorroDe(m), sobra = i - g - ah, p0 = period(0), extra = v => 'Este periodo: ' + money(v);
  for (const f of el.querySelectorAll('[data-prsf]')) {
    const k = f.dataset.prsf, tot = presBase(k), v = presVal(k), lim = Math.max(v, Math.min(tot, presTope(k))), w = x => (tot > 0 ? Math.min(100, x / tot * 100) : 0).toFixed(2) + '%', b = f.querySelector('.prs-b');
    b.style.setProperty('--v', w(v)); b.style.setProperty('--l', w(lim)); b.classList.toggle('cero', !v);
    b.setAttribute('aria-valuemax', lim); b.setAttribute('aria-valuenow', v); b.setAttribute('aria-valuetext', money(v) + ', ' + pctTxt(v, tot));
    f.querySelector('.prs-pc').textContent = pctTxt(v, tot); const inp = f.querySelector('input'); if (inp !== document.activeElement) inp.value = v ? nf.format(v) : '';
    f.querySelector('small').textContent = k === '_g' ? (R.g > g ? extra(R.g) : i > g ? 'Quedan ' + money(i - g) : 'Todo el ingreso')
      : k.startsWith('a:') ? 'Van ' + money(Math.max(0, pasadoA(k.slice(2), p0))) + ' de ' + money(R.a[k.slice(2)] || 0)
      : R.f > 1 && v ? extra(conExtra(v, R.f)) : f.dataset.s || '';
  }
  const falta = g - t, base = Math.max(i, g + ah, 1), seg = [['g', 'Gasto', g], ['a', 'Ahorro', ah], ['e', 'Excedente', Math.max(0, sobra)]], pone = (k, s, v, mal) => { const d = el.querySelector('[data-prsh="' + k + '"] .prs-tt'); d.querySelector('small').textContent = s; d.querySelector('small').classList.toggle('neg', !!mal); d.querySelector('.num').textContent = v; };
  $('#prs-s').innerHTML = seg.filter(x => x[2] > 0).map(([k, , v]) => '<i class="' + k + '" style="flex:' + (v / base).toFixed(5) + ' 0 0"></i>').join('');
  const pg = Math.round(g / base * 100), pa = Math.round(ah / base * 100), pcs = { g:pg, a:pa, e:Math.max(0, 100 - pg - pa) }; /* suman 100 */
  $('#prs-lg').innerHTML = seg.map(([k, n]) => '<span><i class="' + k + '"></i>' + n + ' <b class="num">' + pcs[k] + ' %</b></span>').join('');
  pone('cat', falta < 0 ? 'Repartiste ' + money(-falta) + ' de más: baja alguna' : falta ? 'Te falta repartir ' + money(falta) : g ? 'Todo repartido' : 'Primero di cuánto es para gastar', money(t), falta < 0);
  pone('no', sobra < 0 ? 'El ahorro se pasa por ' + money(-sobra) + ': baja alguno' : ah ? money(ah) + ' de ahorro y ' + money(sobra) + ' libre' : sobra ? 'Di cuánto ahorras y en qué cuenta' : 'Todo es para gastar', money(i - g), sobra < 0);
  $('#prs-e').textContent = (sobra < 0 ? '−' : '') + money(Math.abs(sobra)); $('#prs-e').classList.toggle('neg', sobra < 0);
  $('#prs-e2').textContent = R.x && R.e > sobra ? extra(R.e) : 'Lo que sobra tras gastar y ahorrar';
  $('#prs-ex').textContent = R.x ? 'Entraron ' + money(R.x) + ' de más este periodo' + (m.r === 'a' && !ah ? '. Sin ahorro definido, van al excedente' : '') : 'Este periodo han entrado ' + money(R.entro) + ' de ' + money(i);
}
/* lo que rodea la tarjeta (cifras, gráfica, lista) se vuelve a dibujar sin tocarla y sin que la pantalla salte */
function presAlrededor(){
  const el = $('#presu'), v = el && el.closest('.view'); if (!v || ui.view !== 'plan') return render();
  const enl = lineaGuarda(), y = el.getBoundingClientRect().top, n = document.createElement('div'), p = period(ui.offset); n.innerHTML = isDesk() ? tbPlan(p) : vPlan(p);
  const nuevo = n.querySelector('#presu'); if (!nuevo || nuevo.parentNode !== n || el.parentNode !== v) { render(); return lineaRepone(enl); }
  while (el.previousSibling) el.previousSibling.remove(); while (el.nextSibling) el.nextSibling.remove();
  while (nuevo.previousSibling) v.prepend(nuevo.previousSibling); while (nuevo.nextSibling) v.append(nuevo.nextSibling);
  if (isDesk()) tbAjustar(); const d = el.getBoundingClientRect().top - y; if (Math.abs(d) > 1 && !enl) window.scrollBy(0, d); lineaRepone(enl);
}
const presRehacer = () => { const el = $('#presu'); if (el) { const ds = el.querySelectorAll('[data-prsd]'); if (ds.length) ui.prsd = Object.fromEntries([...ds].map(x => [x.dataset.prsd, x.open])); el.firstChild.innerHTML = presCuerpo(); presPinta(); } };

/* un solo camino para todos los valores: ingreso (_i), para gastar (_g) o una categoría. antes = cómo estaba al empezar a editar */
let PRSE = null;
const presFoto = k => ({ k, v:presVal(k), r:mesPlan().i ? mesPlan().g / mesPlan().i : 0 });
function presCambia(k, v){
  if (!PRSE || PRSE.k !== k) PRSE = presFoto(k); let tope = Infinity;
  if (k === '_i') { const t = presTotal(); mesPoner(v, PRSE.r ? alMil(v * PRSE.r) : Math.max(alMil(v * .8), t)); } /* al cambiar el ingreso se conserva la parte para gastar; la primera vez propone el 80 % */
  else if (k === '_g') { tope = Math.max(presTope(k), PRSE.v); mesPoner(mesPlan().i, Math.min(v, tope)); }
  else if (k.startsWith('a:')) { tope = Math.max(presTope(k), PRSE.v); mesGuarda({ a:{ ...mesPlan().a, [k.slice(2)]:Math.round(Math.min(v, tope)) } }); }
  else { tope = Math.max(presTope(k), mesPlan().i ? PRSE.v : 0); presPoner(k, Math.min(v, tope)); }
  presPinta(); return v > tope ? tope : -1; /* si se quedó corto, dice hasta dónde se podía */
}
const presAviso = (k, tope) => { if (tope >= 0) toast(k === '_g' ? (ahorroDe(mesPlan()) ? 'Hasta ahí alcanza: el resto es tu ahorro' : 'No puede pasar del ingreso esperado') : k.startsWith('a:') ? (tope ? 'Hasta ahí alcanza: solo quedaban ' + money(tope) : 'No queda nada por ahorrar. Baja lo que es para gastar') : tope ? 'Hasta ahí alcanza: solo quedaban ' + money(tope) : 'Ya repartiste todo. Baja otra categoría o sube lo que es para gastar', 0, 'gasto'); };
function presFin(rehacer){ PRSE = null; save(); if (rehacer) presRehacer(); if (LINEA) return setTimeout(presAlrededor, 260); /* que termine el toque que sacó el foco del campo */ presAlrededor(); }

/* escribir */
document.addEventListener('focusin', e => { const k = e.target.dataset && e.target.dataset.presup; if (k !== undefined) PRSE = presFoto(k); });
document.addEventListener('input', e => { const k = e.target.dataset.presup; if (k === undefined) return; presCambia(k, pesosCampo(e.target)); save(); });
document.addEventListener('change', e => {
  const t = e.target, k = t.dataset.presup; if (k === undefined) return;
  const antes = !!$('#prs-s'), tope = presCambia(k, alMil(leerPesos(t.value))), v = presFoto(k).v; t.value = v ? nf.format(v) : ''; presAviso(k, tope);
  presFin(antes !== !!mesPlan().i && k === '_i');
});
document.addEventListener('keydown', e => {
  const t = e.target; if (e.key === 'Enter' && t.dataset.presup !== undefined) return t.blur();
  const k = t.dataset.pbar, s = { ArrowRight:1, ArrowUp:1, ArrowLeft:-1, ArrowDown:-1 }[e.key]; if (k === undefined || !s) return; e.preventDefault();
  const tot = presBase(k); if (!tot) return; PRSE = null; presCambia(k, Math.max(0, presFoto(k).v + s * presSalto(tot))); presFin();
});
/* la barra: tocar un punto la llena o la vacía hasta ahí; de lado se arrastra. Con el dedo, bajar por la pantalla nunca cambia un valor */
let PRSB = null;
const presPunto = x => { const { k, b } = PRSB, r = b.getBoundingClientRect(), tot = presBase(k), s = presSalto(tot), f = (x - r.left) / r.width; return f < .02 ? 0 : f > .985 ? tot : Math.min(tot, Math.round(f * tot / s) * s); };
document.addEventListener('pointerdown', e => {
  const c = e.target.closest('[data-pbar]'); if (!c || e.button) return;
  if (document.activeElement && document.activeElement.dataset.presup !== undefined) document.activeElement.blur();
  PRSB = { k:c.dataset.pbar, b:c.querySelector('.prs-t'), c, id:e.pointerId, x:e.clientX, y:e.clientY, va:false, tope:-1 }; PRSE = null;
});
document.addEventListener('pointermove', e => {
  if (!PRSB || e.pointerId !== PRSB.id || !(presBase(PRSB.k) > 0)) return;
  if (!PRSB.va) { if (Math.abs(e.clientX - PRSB.x) < 6) return; PRSB.va = true; PRSB.c.classList.add('va'); try { PRSB.c.setPointerCapture(e.pointerId); } catch (_) {} }
  PRSB.tope = presCambia(PRSB.k, presPunto(e.clientX));
});
document.addEventListener('pointerup', e => {
  if (!PRSB || e.pointerId !== PRSB.id) return; const { k, c, va, y } = PRSB; if (!va && Math.abs(e.clientY - y) > 10) { PRSB = null; return; }
  if (!(presBase(k) > 0)) { PRSB = null; c.classList.remove('va'); return toast(k.startsWith('a:') ? 'No queda nada por ahorrar. Baja lo que es para gastar' : 'Primero di cuánto es para gastar', 0, 'gasto'); } /* sin total, la barra no tiene medida: no puede borrar lo que ya había */
  const tope = presCambia(k, presPunto(e.clientX)); PRSB = null; c.classList.remove('va'); presFin(); presAviso(k, tope);
});
document.addEventListener('pointercancel', e => { if (!PRSB || e.pointerId !== PRSB.id) return; const { va, c } = PRSB; PRSB = null; c.classList.remove('va'); if (va) presFin(); });

/* lleva a la tarjeta desde cualquier parte y, si se pidió una categoría, la deja a la vista */
function presAbrir(foco){
  if (!$('#sheet').hidden) closeSheet(); if (ui.view !== 'plan') go('plan'); presRehacer(); const el = $('#presu'); if (!el) return;
  const f = foco && [...el.querySelectorAll('[data-cats]')].find(x => x.dataset.cats.split(' ').includes(foco) || x.dataset.prsf === foco); if (f && f.closest('details')) f.closest('details').open = true;
  setTimeout(() => { (f || el).scrollIntoView({ block:f ? 'center' : 'start', behavior:'smooth' }); if (f) { f.classList.add('foco'); setTimeout(() => f.classList.remove('foco'), 1600); } }, 60);
}
let PRES_DEL = false;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-prsug],[data-pedit],[data-presdel],[data-prsr],[data-prsx]'); if (!b) return; const d = b.dataset; e.stopPropagation(); if (d.presdel === undefined) PRES_DEL = false;
  if (d.prsr) { mesGuarda({ r:d.prsr }); return presFin(true); }
  if (d.prsx) { const a = { ...mesPlan().a }; delete a[d.prsx]; mesGuarda({ a }); return presFin(true); }
  if (d.pedit !== undefined) return presAbrir(d.pedit);
  if (d.prsug) { PRSE = null; presCambia('_i', +d.prsug); return presFin(true); }
  if (!PRES_DEL) { PRES_DEL = true; b.textContent = 'Toca otra vez para quitarlos'; b.className = 'btn danger block'; return; }
  PRES_DEL = false; const g = planGuardado(period(0)); if (g) g.items.forEach(i => { if (conValor(i)) i.amount = 0; }); presLimpiar(); presFin(true); toast('Presupuestos quitados. Tus movimientos no cambian', 0, 'plan');
}, true);
document.addEventListener('change', e => { const id = e.target.id, v = e.target.value; if (id === 'prs-ec') mesGuarda({ e:v }); else if (id === 'prs-a' && v) mesGuarda({ a:{ ...mesPlan().a, [v]:0 } }); else return; presFin(true); });
/* lo plegado recuerda si estaban abiertas */
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.prsd; if (k) ui.prsd = { ...(ui.prsd || {}), [k]:e.target.open }; }, true);
