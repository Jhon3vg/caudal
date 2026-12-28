/* El círculo del periodo (Análisis): dos anillos a la misma escala. Afuera lo que entró (verde); adentro lo que salió
   (rojo) y lo que queda (turquesa). Si salió más de lo que entró, al de afuera le falta un pedazo: lo que faltó (naranja).
   Interacción (pedido de Yeferson, 27 dic):
   1. Un toque en un anillo lo activa. Sin activarlo no se mueve nada, así no estorba al bajar por la pantalla.
   2. Activado es una rueda: gira con el dedo (o el mouse), con un marcador arriba. Empieza en el total, pasa por cada
      categoría de mayor a menor y la vuelta completa termina otra vez en el total. Vibra al cambiar y frena suave al soltar.
   3. Un segundo toque abre la lista de categorías (catsSheet), que antes era la tarjeta En qué se va.
   Lo que queda o faltó abre su detalle de siempre (mesSheet). Tocar fuera o bajar por la pantalla lo desactiva. Solo lee. */
const ARO = { ingreso:{ r:89, g:11, ga:18, de:77, a:104 }, gasto:{ r:65, g:20, ga:25, de:50, a:77 } }; /* radio, grosor (activo) y zona de toque */
const ARO_TOTAL = 30, ARO_MIN = 30, ARO_MAX = 6; /* grados del total, grados mínimos de una categoría, categorías antes de juntar en Otras */
let GIRO = null; /* { k, paradas, rot, sel } del anillo activo */

/* por categoría principal en un periodo, solo tu plata, de mayor a menor: [[id, valor]] */
function catsDe(p, tipo){
  const r = {}; for (const t of S.transactions) if (t.type === tipo && inP(t, p) && !esDeOtros(t)) { const c = parentOf(cat(t.categoryId)), id = c ? c.id : '_'; r[id] = (r[id] || 0) + t.amount; }
  return Object.entries(r).sort((a, b) => b[1] - a[1]);
}
/* la lista completa: %, cambio frente al periodo anterior y valor. Tocar una abre sus movimientos */
function catsSheet(tipo){
  const p = period(ui.offset), l = catsDe(p, tipo), antes = Object.fromEntries(catsDe(period(ui.offset - 1), tipo)), total = l.reduce((s, x) => s + x[1], 0), gasto = tipo === 'gasto';
  const cambio = (id, v) => { const a = antes[id]; if (!a) return gasto ? 'nuevo' : 'nueva'; const d = Math.round((v - a) / a * 100); return Math.abs(d) < 5 ? 'igual que antes' : Math.abs(d) + '% ' + (d > 0 ? 'más' : 'menos') + ' que antes'; };
  openSheet('<div class="sheet-h"><b id="sheet-title">' + (gasto ? 'En qué se va' : 'De dónde entra') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    (l.length ? '<div class="cats" data-kind="tree">' + l.map(([id, v]) => catFila(id, v, total, cambio(id, v), tipo)).join('') + '</div>' : '<div class="empty">' + (gasto ? 'Sin gastos' : 'Sin ingresos') + ' en este periodo.</div>') + '</div>', gasto ? 'sale' : 'entra');
}

/* ----- dibujo ----- */
const aroCirc = (r, g, c, x) => '<circle cx="100" cy="100" r="' + r + '" fill="none" stroke="' + c + '" stroke-width="' + g + '"' + (x || '') + '/>';
/* arco entre dos ángulos en grados desde arriba, en el sentido del reloj */
function aroArco(r, a, b){ const pt = x => { const t = (x - 90) * Math.PI / 180; return (100 + r * Math.cos(t)).toFixed(2) + ' ' + (100 + r * Math.sin(t)).toFixed(2); };
  return 'M' + pt(a) + 'A' + r + ' ' + r + ' 0 ' + (b - a > 180 ? 1 : 0) + ' 1 ' + pt(b); }
const aroTrazo = (d, g, c, x) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + g + '" stroke-linecap="round"' + (x || '') + '/>';
function mesCirculo(p){
  GIRO = null;
  const m = mesDatos(p), e = mesEstado(m), tope = Math.max(m.inc, m.exp), vs = vsAntes(m.exp, m.antes.exp, m.actual), sobra = m.queda >= 0;
  /* un anillo quieto: sus tramos, con puntas redondas y aire entre ellos sin cambiar la proporción a la vista */
  const anillo = (k, tramos) => { const { r, g, de, a:hasta } = ARO[k], l = tramos.filter(t => t.v > 0), cap = l.length > 1 ? (g / 2 + 2) / r * 180 / Math.PI : 0, zona = (de + hasta) / 2; let a = 0, hit = '';
    const h = l.map(t => { const w = t.v / tope * 360, i = a, f = a + w; a = f; const q = Math.min(cap, w / 2 - .05);
      if (t.k === 'queda') hit = '<path d="' + aroArco(zona, i + 2, Math.max(i + 2.1, Math.min(f, i + 359) - 2)) + '" fill="none" stroke="transparent" stroke-width="' + (hasta - de) + '" pointer-events="stroke" data-aro="queda"/>';
      return l.length > 1 ? aroTrazo(aroArco(r, i + q, f - q), g, t.c) : aroCirc(r, g, t.c); }).join('');
    return '<g data-arog="' + k + '">' + aroCirc(r, g, PAL.velo(.07)) + '<g class="aro-q">' + h + '</g></g>' + aroCirc(zona, hasta - de, 'transparent', ' pointer-events="stroke" data-aro="' + k + '"') + hit; };
  const dat = (k, cls, n, v, x) => '<button type="button" class="c-' + cls + '" data-circ="' + k + '"><span>' + n + '</span><b class="num">' + v + '</b><small>' + x + '</small></button>', pc = v => m.inc ? pctDe(v, m.inc) + '%' : '–';
  return '<section class="card circ"><div class="card-h"><h2>Cómo va el periodo</h2><em class="est ' + e.k + '">' + e.t + '</em></div>' +
    '<div class="circ-g"><svg viewBox="-4 -4 208 208" role="img" aria-label="' + (m.inc ? 'Salió el ' + m.pct + '% de lo que entró' : 'Sin ingresos en el periodo') + '">' +
    '<circle cx="100" cy="100" r="50" fill="transparent" data-aro="centro"/>' +
    anillo('ingreso', [{ v:m.inc, c:PAL.verde }, { v:sobra ? 0 : -m.queda, c:PAL.naranja, k:'queda' }]) + anillo('gasto', [{ v:m.exp, c:PAL.coral }, { v:sobra ? m.queda : 0, c:PAL.turquesa, k:'queda' }]) +
    '</svg><div class="circ-c" aria-live="polite">' + circCentro(m) + '</div></div>' +
    (m.inc || m.exp ? '<p class="circ-t">' + CIRC_T + '</p>' : '') +
    '<div class="circ-l">' + dat('ingreso', 'green', 'Entró', money(m.inc), m.inc ? '100%' : '–') + dat('gasto', 'coral', 'Salió', money(m.exp), pc(m.exp)) + dat('queda', sobra ? 'turquesa' : 'naranja', sobra ? 'Queda' : 'Faltó', money(Math.abs(m.queda)), pc(Math.abs(m.queda))) + '</div>' +
    '<p class="insight">' + e.d + (vs ? ' Gasto: ' + vs + '.' : '') + '</p></section>';
}
const CIRC_T = 'Toca un anillo para girarlo';
const circCentro = m => '<b class="cp">' + (m.inc ? m.pct + '%' : '–') + '</b>' + (m.inc ? '<small>gastado</small>' : '');

/* ----- la rueda ----- */
/* paradas del giro: el total arriba y las categorías hacia la izquierda, así al girar a la derecha sale primero la más grande.
   Cada una ocupa según su valor, con un mínimo para poder caer en ella; el % exacto va en el centro */
function aroParadas(k){
  let l = catsDe(period(ui.offset), k); const total = l.reduce((s, x) => s + x[1], 0);
  if (l.length > ARO_MAX) l = l.slice(0, ARO_MAX - 1).concat([['*', l.slice(ARO_MAX - 1).reduce((s, x) => s + x[1], 0)]]);
  const libre = 360 - ARO_TOTAL - ARO_MIN * l.length; let a = ARO_TOTAL / 2;
  return { total, l:l.map(([id, v]) => { const w = ARO_MIN + libre * v / total, i = a; a += w; const c = cat(id); return { id, v, i, w, c:i + w / 2, n:id === '*' ? 'Otras' : c ? c.name : 'Sin categoría' }; }) };
}
function giroActivar(k){
  giroSoltar(); const P = aroParadas(k), sv = $('.circ svg'); if (!P.total || !sv) return;
  const { r, ga } = ARO[k], color = k === 'gasto' ? PAL.coral : PAL.verde, cap = (ga / 2 + 1.4) / r * 180 / Math.PI, y = 100 - r + ga / 2;
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'aro-r');
  g.innerHTML = '<g class="aro-gira">' + aroCirc(r, ga, PAL.velo(.07)) + P.l.map((x, i) => { const q = Math.min(cap, x.w / 2 - .05); return aroTrazo(aroArco(r, 360 - x.i - x.w + q, 360 - x.i - q), ga, color, ' data-tr="' + i + '"'); }).join('') +
    '<circle cx="100" cy="' + (100 - r) + '" r="3.4" fill="' + PAL.tinta + '"/></g>' +
    '<path d="M100 ' + (y + 2.5) + 'l5.2 7.6h-10.4z" fill="' + PAL.tinta + '" stroke="' + PAL.tinta + '" stroke-width="2" stroke-linejoin="round"/>';
  const zona = sv.querySelector('[data-aro="' + k + '"]');
  /* con el dedo en el anillo activo la pantalla no se mueve; touch-action no basta en un trazo transparente. Se quita al soltarlo */
  const quieto = e => { if (e.cancelable) e.preventDefault(); }; zona.addEventListener('touchmove', quieto, { passive:false });
  sv.insertBefore(g, zona); sv.closest('.circ-g').dataset.activo = k;
  GIRO = { k, P, rot:0, sel:-2, y:window.scrollY, el:g.firstChild, sv, libre:() => zona.removeEventListener('touchmove', quieto) }; $('.circ-t').textContent = 'Gíralo, o toca otra vez para ver la lista';
  pinVibrar(18); GIRO.mudo = true; giroPoner(-26); giroIr(0, 420);
}
function giroSoltar(){
  if (!GIRO) return; cancelAnimationFrame(GIRO.raf); GIRO.libre(); const g = GIRO.sv.closest('.circ-g'); GIRO = null; if (!g) return;
  const r = g.querySelector('.aro-r'); if (r) r.remove(); delete g.dataset.activo;
  const c = g.querySelector('.circ-c'), t = $('.circ-t'); if (c) c.innerHTML = circCentro(mesDatos(period(ui.offset))); if (t) t.textContent = CIRC_T;
}
/* qué parada está bajo el marcador (-1 = el total) */
const giroSel = (P, rot) => { const a = ((rot % 360) + 360) % 360; return P.l.findIndex(x => a >= x.i && a < x.i + x.w); };
/* el centro de la parada donde está ahora */
function giroCentro(G){ const s = giroSel(G.P, G.rot); return s < 0 ? Math.round(G.rot / 360) * 360 : Math.floor(G.rot / 360) * 360 + G.P.l[s].c; }
function giroPoner(rot){
  const G = GIRO; if (!G) return; G.rot = rot; G.el.setAttribute('transform', 'rotate(' + rot.toFixed(2) + ' 100 100)');
  const s = giroSel(G.P, rot); if (s === G.sel) return; const primera = G.sel === -2; G.sel = s; if (!primera && !G.mudo) pinVibrar(s < 0 ? 22 : 11);
  G.el.querySelectorAll('[data-tr]').forEach(x => { x.style.opacity = s < 0 || +x.dataset.tr === s ? 1 : .34; });
  const x = G.P.l[s], pc = x && x.v / G.P.total * 100;
  G.sv.parentNode.querySelector('.circ-c').innerHTML = x ? '<span>' + esc(x.n) + '</span><b class="cp">' + (pc < .5 ? '<1' : Math.round(pc)) + '%</b><small class="num">' + money(x.v) + '</small>'
    : G.k === 'gasto' ? circCentro(mesDatos(period(ui.offset))) : '<b class="cp">100%</b><small>entró</small>';
}
/* sigue solo hasta un ángulo, frenando */
function giroIr(fin, ms){
  const G = GIRO, a = G.rot, t0 = performance.now(); cancelAnimationFrame(G.raf);
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return giroPoner(fin);
  const paso = t => { if (GIRO !== G) return; const x = Math.min(1, Math.max(0, (t - t0) / ms)); giroPoner(a + (fin - a) * (1 - Math.pow(1 - x, 3))); if (x < 1) G.raf = requestAnimationFrame(paso); };
  G.raf = requestAnimationFrame(paso);
}
/* el centro de parada más cercano a donde llegaría con el impulso. Si no salió de la parada pero giró con intención
   (más de 9 grados), pasa a la vecina: así una categoría grande no se siente trabada */
function giroCaer(v, giro){
  const G = GIRO, meta = G.rot + Math.max(-320, Math.min(320, v * 230)), s = giroSel(G.P, meta), base = Math.round(meta / 360) * 360;
  let fin = s < 0 ? base : Math.floor(meta / 360) * 360 + G.P.l[s].c;
  if (Math.abs(giro) > 9 && Math.abs(fin - G.de) < 1) { const n = G.P.l.length, j = s + (giro > 0 ? 1 : -1), v0 = Math.round((fin - (s < 0 ? 0 : G.P.l[s].c)) / 360) * 360; /* -1 y n son el total */
    fin = j >= n ? v0 + 360 : j < -1 ? v0 - 360 + G.P.l[n - 1].c : j < 0 ? v0 : v0 + G.P.l[j].c; }
  giroIr(fin, Math.max(180, Math.min(900, Math.abs(fin - G.rot) * 4)));
}
(() => {
  let d = null, giro = false; /* giro = el último gesto fue un giro: el clic que llega después no cuenta como toque */
  const ang = (e, s) => { const b = s.getBoundingClientRect(); return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 180 / Math.PI; };
  document.addEventListener('pointerdown', e => {
    giro = false; d = null; if (!GIRO || !e.isPrimary || e.button || !e.target.closest) return; const z = e.target.closest('.circ-g [data-aro]');
    if (!z) { if (!e.target.closest('.circ-g') || e.target.nodeName === 'svg') giroSoltar(); return; }
    if (z.dataset.aro !== GIRO.k) return;
    cancelAnimationFrame(GIRO.raf); GIRO.mudo = false; GIRO.de = giroCentro(GIRO); d = { suma:0, id:e.pointerId, a:ang(e, GIRO.sv), x:e.clientX, y:e.clientY, l:[] }; try { z.setPointerCapture(e.pointerId); } catch (_) {}
  });
  document.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id || !GIRO) return; if (!giro && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    const a = ang(e, GIRO.sv); let x = a - d.a; if (x > 180) x -= 360; if (x < -180) x += 360; d.a = a; d.suma += x; giro = true;
    d.l.push([e.timeStamp, x]); if (d.l.length > 6) d.l.shift(); giroPoner(GIRO.rot + x);
  });
  const fin = e => { if (!d || e.pointerId !== d.id) return; const l = d.l, suma = d.suma, t = l.length > 1 ? e.timeStamp - l[0][0] : 0; d = null; if (!GIRO) return;
    giroCaer(giro && t > 0 && e.timeStamp - l[l.length - 1][0] < 60 ? l.slice(1).reduce((s, x) => s + x[1], 0) / t : 0, suma); };
  document.addEventListener('pointerup', fin); document.addEventListener('pointercancel', fin);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-circ]'); if (b) { giroSoltar(); return b.dataset.circ === 'queda' ? mesSheet('queda') : catsSheet(b.dataset.circ); }
    const z = e.target.closest('.circ-g [data-aro]'); if (!z) return; if (giro) { giro = false; return; }
    const k = z.dataset.aro; if (k === 'queda') return GIRO ? giroSoltar() : mesSheet('queda');
    if (GIRO && (k === 'centro' || k === GIRO.k)) { const x = GIRO.k; giroSoltar(); return catsSheet(x); }
    giroActivar(k === 'centro' ? 'gasto' : k);
  });
  window.addEventListener('scroll', () => { if (GIRO && !d && Math.abs(window.scrollY - GIRO.y) > 40) giroSoltar(); }, { passive:true });
})();
