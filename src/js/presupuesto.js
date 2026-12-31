/* ---------- Tu presupuesto: la carpeta de Plan donde se decide, que se abre ahí mismo (pedido de Yeferson, 30 dic) ----------
   En orden: 1) cuánto esperas que entre en el periodo, 2) qué parte es para gastar, 3) cuánto de eso va para cada categoría.
   - El ingreso y lo que es para gastar viven en settings.avisos.mes = { i, g }, junto a plan (planOn): se sincronizan sin una columna nueva.
     Los de cada categoría siguen donde estaban (presPoner, en plan.js). Son los mismos para todos los periodos hasta que se cambien.
   - Control: una categoría nunca sube más de lo que queda por repartir (presTope). Lo que ya estaba por encima no se recorta solo: se avisa y se
     puede bajar, no subir. Sin ingreso no hay límite, para no estorbarle a quien ya tenía presupuestos.
   - Cada valor se escribe o se pone tocando su barra (o arrastrando de lado). Se guarda al momento; lo de alrededor se repinta al terminar. */
const mesPlan = () => { const m = (S.settings.avisos || {}).mes || {}; return { i:+m.i || 0, g:Math.min(+m.g || 0, +m.i || 0) }; };
const mesPoner = (i, g) => { S.settings.avisos = { ...(S.settings.avisos || {}), mes:{ i:Math.round(i), g:Math.round(Math.min(g, i)) } }; };
/* saltos redondos: el primero de la lista que sea al menos el 1 % del total de la barra */
const presSalto = tot => [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].find(s => s >= tot / 100) || 1e6;
const alMil = v => v >= 1000 ? Math.round(v / 1000) * 1000 : v;
const pctTxt = (v, t) => { const x = t ? v / t * 100 : 0; return x > 0 && x < 1 ? '< 1 %' : Math.round(x) + ' %'; };
/* lo que queda disponible para una categoría: lo de gastar menos lo de las demás */
const presTope = k => { const { i, g } = mesPlan(); return i ? Math.max(0, g - (presTotal() - presValor(k))) : Infinity; };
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
  return h + '<div class="prs-f" data-prsf="_g"><div class="prs-h"><span class="t"><b>Para gastar</b><small></small></span>' + prsInput('_g', mesPlan().g, 'Cuánto es para gastar') + '</div>' + prsBarra('_g', 'Parte del ingreso para gastar') + '</div>' +
    '<div class="prs-f prs-tot"><div class="prs-h"><span class="t"><b id="prs-q"></b><small id="prs-r"></small></span></div><div class="prs-s" id="prs-s" aria-hidden="true"></div>' + (fijos ? '<small>Tus pagos fijos suman ≈ ' + aprox(fijos) + ' al mes.</small>' : '') + '</div>' +
    '<div class="prs-l">' + presFilas().map(x => '<div class="prs-f" data-prsf="' + esc(x.k) + '" data-cats="' + esc(x.c.join(' ')) + '"><div class="prs-h"><span class="t"><b>' + esc((x.e || '•') + ' ' + x.n) + '</b>' + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</span>' + prsInput(x.k, presValor(x.k), 'Presupuesto de ' + x.n) + '</div>' + prsBarra(x.k, 'Presupuesto de ' + x.n) + '</div>').join('') + '</div>' +
    (presTotal() ? '<button type="button" class="btn ghost block" data-presdel>Quitar todos los presupuestos</button>' : '');
}
function presCarpeta(){
  const { i, g } = mesPlan(), t = presTotal(), falta = g - t;
  return pilaCarpeta('data-prsver', 'p', 'blanco', 'Tu presupuesto', g || t ? money(g || t) : 'Sin definir',
    !i ? (t ? 'Falta tu ingreso esperado' : 'Cuánto entra y cuánto va a cada cosa') : falta < 0 ? 'Repartiste ' + money(-falta) + ' de más' : falta ? 'Te falta repartir ' + money(falta) : pctTxt(g, i) + ' del ingreso, todo repartido', !!ui.prs, presVer);
}
const presSeccion = () => '<div id="presu">' + presCarpeta() + '</div>';

/* pone al día barras, porcentajes y totales sin rehacer los campos: así no se pierde lo que se está escribiendo */
function presPinta(){
  const el = $('#presu'); if (!el) return; const { i, g } = mesPlan(), t = presTotal(), cab = el.querySelector('.tb-pc-h');
  if (cab) { const n = document.createElement('div'); n.innerHTML = presCarpeta(); const c = n.querySelector('.tb-pc-h'); if (c) cab.innerHTML = c.innerHTML; }
  if (!$('#prs-s')) return;
  const seg = [];
  for (const f of el.querySelectorAll('[data-prsf]')) {
    const k = f.dataset.prsf, tot = k === '_g' ? i : g, v = k === '_g' ? g : presValor(k), lim = k === '_g' ? i : Math.max(v, Math.min(tot, presTope(k))), w = x => (tot ? Math.min(100, x / tot * 100) : 0).toFixed(2) + '%', b = f.querySelector('.prs-b');
    b.style.setProperty('--v', w(v)); b.style.setProperty('--l', w(lim)); b.classList.toggle('cero', !v);
    b.setAttribute('aria-valuemax', lim); b.setAttribute('aria-valuenow', v); b.setAttribute('aria-valuetext', money(v) + ', ' + pctTxt(v, tot));
    const p = f.querySelector('.prs-pc'); p.textContent = pctTxt(v, tot); const inp = f.querySelector('input'); if (inp !== document.activeElement) inp.value = v ? nf.format(v) : '';
    if (k === '_g') f.querySelector('small').textContent = i > g ? 'Quedan ' + money(i - g) : 'Todo el ingreso'; else if (v) seg.push(v);
  }
  const falta = g - t, q = $('#prs-q'), base = Math.max(g, t, 1); q.textContent = falta < 0 ? 'Te pasaste por ' + money(-falta) : falta ? 'Te falta repartir ' + money(falta) : g ? 'Todo repartido' : 'Di cuánto es para gastar'; q.classList.toggle('neg', falta < 0);
  $('#prs-r').textContent = falta < 0 ? 'Baja alguna categoría o sube lo que es para gastar' : 'Repartido ' + money(t) + ' de ' + money(g);
  $('#prs-s').innerHTML = seg.sort((a, b) => b - a).map(v => '<i style="width:' + (v / base * 100).toFixed(2) + '%"></i>').join('');
}
/* lo que rodea la carpeta (cifras, gráfica, lista) se vuelve a dibujar sin tocarla y sin que la pantalla salte */
function presAlrededor(){
  const el = $('#presu'), v = el && el.closest('.view'); if (!v || ui.view !== 'plan') return render();
  const y = el.getBoundingClientRect().top, n = document.createElement('div'), p = period(ui.offset); n.innerHTML = isDesk() ? tbPlan(p) : vPlan(p);
  const nuevo = n.querySelector('#presu'); if (!nuevo || nuevo.parentNode !== n || el.parentNode !== v) return render();
  while (el.previousSibling) el.previousSibling.remove(); while (el.nextSibling) el.nextSibling.remove();
  while (nuevo.previousSibling) v.prepend(nuevo.previousSibling); while (nuevo.nextSibling) v.append(nuevo.nextSibling);
  if (isDesk()) tbAjustar(); const d = el.getBoundingClientRect().top - y; if (Math.abs(d) > 1) window.scrollBy(0, d);
}
const presRehacer = () => { const el = $('#presu'); if (el) { el.innerHTML = presCarpeta(); presPinta(); } };

/* un solo camino para todos los valores: ingreso (_i), para gastar (_g) o una categoría. antes = cómo estaba al empezar a editar */
let PRSE = null;
const presFoto = k => ({ k, v:k === '_i' ? mesPlan().i : k === '_g' ? mesPlan().g : presValor(k), r:mesPlan().i ? mesPlan().g / mesPlan().i : 0 });
function presCambia(k, v){
  if (!PRSE || PRSE.k !== k) PRSE = presFoto(k); let tope = Infinity;
  if (k === '_i') { const t = presTotal(); mesPoner(v, PRSE.r ? alMil(v * PRSE.r) : Math.max(alMil(v * .8), t)); } /* al cambiar el ingreso se conserva la parte para gastar; la primera vez propone el 80 % */
  else if (k === '_g') { tope = mesPlan().i; mesPoner(tope, Math.min(v, tope)); }
  else { tope = Math.max(presTope(k), mesPlan().i ? PRSE.v : 0); presPoner(k, Math.min(v, tope)); }
  presPinta(); return v > tope ? tope : -1; /* si se quedó corto, dice hasta dónde se podía */
}
const presAviso = (k, tope) => { if (tope >= 0) toast(k === '_g' ? 'No puede pasar del ingreso esperado' : tope ? 'Hasta ahí alcanza: solo quedaban ' + money(tope) : 'Ya repartiste todo. Baja otra categoría o sube lo que es para gastar', 0, 'gasto'); };
function presFin(rehacer){ PRSE = null; save(); if (rehacer) presRehacer(); presAlrededor(); }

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
  const tot = k === '_g' ? mesPlan().i : mesPlan().g; if (!tot) return; PRSE = null; presCambia(k, Math.max(0, presFoto(k).v + s * presSalto(tot))); presFin();
});
/* la barra: tocar un punto la llena o la vacía hasta ahí; de lado se arrastra. Con el dedo, bajar por la pantalla nunca cambia un valor */
let PRSB = null;
const presPunto = x => { const { k, b } = PRSB, r = b.getBoundingClientRect(), tot = k === '_g' ? mesPlan().i : mesPlan().g, s = presSalto(tot), f = (x - r.left) / r.width; return f < .02 ? 0 : f > .985 ? tot : Math.min(tot, Math.round(f * tot / s) * s); };
document.addEventListener('pointerdown', e => {
  const c = e.target.closest('[data-pbar]'); if (!c || e.button) return;
  if (document.activeElement && document.activeElement.dataset.presup !== undefined) document.activeElement.blur();
  PRSB = { k:c.dataset.pbar, b:c.querySelector('.prs-t'), c, id:e.pointerId, x:e.clientX, y:e.clientY, va:false, tope:-1 }; PRSE = null;
});
document.addEventListener('pointermove', e => {
  if (!PRSB || e.pointerId !== PRSB.id || (PRSB.k !== '_g' && !mesPlan().g)) return;
  if (!PRSB.va) { if (Math.abs(e.clientX - PRSB.x) < 6) return; PRSB.va = true; PRSB.c.classList.add('va'); try { PRSB.c.setPointerCapture(e.pointerId); } catch (_) {} }
  PRSB.tope = presCambia(PRSB.k, presPunto(e.clientX));
});
document.addEventListener('pointerup', e => {
  if (!PRSB || e.pointerId !== PRSB.id) return; const { k, c, va, y } = PRSB; if (!va && Math.abs(e.clientY - y) > 10) { PRSB = null; return; }
  if (k !== '_g' && !mesPlan().g) { PRSB = null; c.classList.remove('va'); return toast('Primero di cuánto es para gastar', 0, 'gasto'); } /* sin total, la barra no tiene medida: no puede borrar lo que ya había */
  const tope = presCambia(k, presPunto(e.clientX)); PRSB = null; c.classList.remove('va'); presFin(); presAviso(k, tope);
});
document.addEventListener('pointercancel', e => { if (!PRSB || e.pointerId !== PRSB.id) return; const { va, c } = PRSB; PRSB = null; c.classList.remove('va'); if (va) presFin(); });

/* abre la carpeta desde cualquier parte y, si se pidió una categoría, la deja a la vista */
function presAbrir(foco){
  if (!$('#sheet').hidden) closeSheet(); if (ui.view !== 'plan') go('plan'); ui.prs = true; presRehacer(); const el = $('#presu'); if (!el) return;
  const f = foco && [...el.querySelectorAll('[data-cats]')].find(x => x.dataset.cats.split(' ').includes(foco) || x.dataset.prsf === foco);
  setTimeout(() => { (f || el).scrollIntoView({ block:f ? 'center' : 'start', behavior:'smooth' }); if (f) { f.classList.add('foco'); setTimeout(() => f.classList.remove('foco'), 1600); } }, 60);
}
let PRES_DEL = false;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-prsver],[data-prsug],[data-pedit],[data-presdel]'); if (!b) return; const d = b.dataset; e.stopPropagation(); if (d.presdel === undefined) PRES_DEL = false;
  if (d.prsver) { ui.prs = !ui.prs; presRehacer(); const f = $('[data-prsver]'); if (f) f.focus({ preventScroll:true }); return; }
  if (d.pedit !== undefined) return presAbrir(d.pedit);
  if (d.prsug) { PRSE = null; presCambia('_i', +d.prsug); return presFin(true); }
  if (!PRES_DEL) { PRES_DEL = true; b.textContent = 'Toca otra vez para quitarlos'; b.className = 'btn danger block'; return; }
  PRES_DEL = false; const g = planGuardado(period(0)); if (g) g.items.forEach(i => { if (conValor(i)) i.amount = 0; }); presLimpiar(); presFin(true); toast('Presupuestos quitados. Tus movimientos no cambian', 0, 'plan');
}, true);
