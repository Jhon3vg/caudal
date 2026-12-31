/* El círculo del periodo (Análisis): dos anillos a la misma escala. Afuera lo que entró (blanco); adentro lo que salió
   (rojo) y lo que queda (gris). Si salió más de lo que entró, al de afuera le falta un pedazo: lo que faltó (rojo).
   Los porcentajes son siempre del círculo completo, así cada tramo ocupa justo lo que dice (pedido de Yeferson, 29 dic): si alcanzó,
   el círculo es lo que entró; si salió más, es lo que salió. Antes Faltó decía 65% de lo que entró y ocupaba 39% del dibujo.
   Interacción (pedido de Yeferson, 27 dic):
   1. Un toque en un anillo lo activa. Sin activarlo no se mueve nada, así no estorba al bajar por la pantalla.
   2. Activado gira entero, con su mismo dibujo (también lo que queda o faltó): solo aparecen cortes finos entre categorías y un
      marcador arriba. Empieza en el total, pasa por las categorías de mayor a menor y por lo que queda, y la vuelta completa
      termina en el total. Vibra al cambiar y frena suave. Al salir vuelve solo a su posición original.
   3. En computador, el segundo toque abre el detalle: en las categorías, su lista (catsSheet); en lo que queda o faltó, el suyo (mesSheet).
      En el celular, otro toque en el mismo anillo lo suelta. El detalle ya no se abre desde el dibujo (pedido de Yeferson, 30 dic): se despliega al tocar
      Entró, Salió o Queda, los recuadros de abajo, en la misma tarjeta (circVer, ui.circ).
   El primer toque siempre es solo para girar, en cualquier parte del anillo (28 dic). El centro solo muestra el valor: tocarlo no hace nada.
   La separación más ancha marca el inicio, donde se ve el total. Tocar fuera o bajar por la pantalla lo desactiva. Solo lee. */
const ARO = { ingreso:{ r:89, g:11, de:77, a:104 }, gasto:{ r:65, g:20, de:50, a:77 } }; /* radio, grosor y zona de toque */
/* categorías que van aparte en el círculo; las demás se juntan en Otras y se ven completas en la lista que se abre debajo (pedido de
   Yeferson, 30 dic): solo las que llegan al 10%, máximo 5. Los ingresos con 5 o menos se dejan todos, así sean pequeños.
   Si ninguna llega al 10%, van las 3 mayores. Otras nunca es una sola categoría */
const ARO_MAX = 5, ARO_MIN = 10;
function aroJuntar(l, total, k){
  if (k === 'ingreso' && l.length <= ARO_MAX) return l;
  const n = Math.min(ARO_MAX, l.filter(x => Math.round(x[1] / total * 100) >= ARO_MIN).length || 3), resto = l.slice(n);
  return resto.length < 2 ? l : l.slice(0, n).concat([['*', resto.reduce((s, x) => s + x[1], 0)]]);
}
let GIRO = null; /* el anillo activo */

/* por categoría principal en un periodo, solo tu plata, de mayor a menor: [[id, valor]] */
function catsDe(p, tipo){
  const r = {}; for (const t of S.transactions) if (t.type === tipo && inP(t, p) && !esDeOtros(t)) { const c = parentOf(cat(t.categoryId)), id = c ? c.id : '_'; r[id] = (r[id] || 0) + t.amount; }
  return Object.entries(r).sort((a, b) => b[1] - a[1]);
}
/* la lista completa: %, cambio frente al periodo anterior y valor. Tocar una abre sus movimientos */
function catsLista(p, tipo, max){
  const l = catsDe(p, tipo), antes = Object.fromEntries(catsDe(period(ui.offset - 1), tipo)), total = l.reduce((s, x) => s + x[1], 0), gasto = tipo === 'gasto';
  const cambio = (id, v) => { const a = antes[id]; if (!a) return gasto ? 'nuevo' : 'nueva'; const d = Math.round((v - a) / a * 100); return Math.abs(d) < 5 ? 'igual que antes' : Math.abs(d) + '% ' + (d > 0 ? 'más' : 'menos') + ' que antes'; };
  return l.length ? '<div class="cats" data-kind="tree">' + l.slice(0, max || l.length).map(([id, v]) => catFila(id, v, total, cambio(id, v), tipo)).join('') + '</div>' : '<div class="empty">' + (gasto ? 'Sin gastos' : 'Sin ingresos') + ' en este periodo.</div>';
}
/* en computador la lista se abre en su ventana, como siempre (decisión de Yeferson, 31 dic) */
function catsSheet(tipo){
  const gasto = tipo === 'gasto';
  openSheet('<div class="sheet-h"><b id="sheet-title">' + (gasto ? 'En qué se va' : 'De dónde entra') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' + catsLista(period(ui.offset), tipo) + '</div>', gasto ? 'sale' : 'entra');
}
/* solo en el celular: lo que se despliega bajo los tres recuadros: la lista de categorías o los datos de lo que queda. Cada categoría se abre ahí mismo (linea.js) */
function circVer(p){
  const k = ui.circ; if (!k || isDesk()) return ''; const m = mesDatos(p), l = k === 'queda' && quedaDatos(p, m);
  return '<div class="circ-d"><h3>' + (k === 'gasto' ? 'En qué se va' : k === 'ingreso' ? 'De dónde entra' : m.queda >= 0 ? (m.actual ? 'Lo que te queda' : 'Lo que te quedó') : 'Lo que faltó') + '</h3>' + (l ? l.length ? '<div>' + l.join('') + '</div>' : '<div class="empty">Aún no hay con qué comparar.</div>' : catsLista(p, k)) + '</div>';
}

/* ----- dibujo ----- */
const aroCirc = (r, g, c, x) => '<circle cx="100" cy="100" r="' + r + '" fill="none" stroke="' + c + '" stroke-width="' + g + '"' + (x || '') + '/>';
/* arco entre dos ángulos en grados desde arriba, hacia la izquierda (contra el reloj, pedido de Yeferson, 28 dic) */
function aroArco(r, a, b){ const pt = x => { const t = (-x - 90) * Math.PI / 180; return (100 + r * Math.cos(t)).toFixed(2) + ' ' + (100 + r * Math.sin(t)).toFixed(2); };
  return 'M' + pt(a) + 'A' + r + ' ' + r + ' 0 ' + (b - a > 180 ? 1 : 0) + ' 0 ' + pt(b); }
const aroTrazo = (d, g, c, x) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + g + '" ' + (x || '') + '/>';
function mesCirculo(p){
  GIRO = null;
  const m = mesDatos(p), e = mesEstado(m), tope = Math.max(m.inc, m.exp), vs = vsAntes(m.exp, m.antes.exp, false), sobra = m.queda >= 0;
  /* un anillo quieto: sus tramos terminan rectos, con una separación fina entre ellos (pedido de Yeferson: sin puntas redondas) */
  const anillo = (k, tramos) => { const { r, g, de, a:hasta } = ARO[k], l = tramos.filter(t => t.v > 0), cap = l.length > 1 ? 1.6 / r * 180 / Math.PI : 0, zona = (de + hasta) / 2; let a = 0;
    const h = l.map(t => { const w = t.v / tope * 360, i = a, f = a + w; a = f; const q = Math.min(cap, w * .3); /* un tramo mínimo no desaparece */
      const x = t.k === 'queda' ? ' data-resto' : ' data-tramo'; return l.length > 1 ? aroTrazo(aroArco(r, i + q, f - q), g, t.c, x) : aroCirc(r, g, t.c, x); }).join('');
    return '<g data-arog="' + k + '">' + aroCirc(r, g, PAL.velo(.07)) + '<g class="aro-q">' + h + '</g></g>' + aroCirc(zona, hasta - de, 'transparent', ' pointer-events="stroke" data-aro="' + k + '"'); }; /* todo el anillo es una sola zona de toque, también lo que queda o faltó */
  const dat = (k, cls, n, v, x) => '<button type="button" class="c-' + cls + '" data-circ="' + k + '"' + (isDesk() ? '' : ' aria-expanded="' + (ui.circ === k) + '"') + '><span>' + n + '</span><b class="num">' + v + '</b><small>' + x + '</small></button>', P = circPct(m);
  return '<section class="card circ"><div class="card-h"><h2>Cómo va el periodo</h2><em class="est ' + e.k + '">' + e.t + '</em></div>' +
    '<div class="circ-g"><svg viewBox="-4 -4 208 208" role="img" aria-label="' + (!m.inc ? 'Sin ingresos en el periodo' : sobra ? 'Salió el ' + P.exp + ' de lo que entró' : 'Faltó el ' + P.resto + ' de lo que salió') + '">' +
    '<circle cx="100" cy="100" r="50" fill="transparent"/>' +
    anillo('ingreso', [{ v:m.inc, c:PAL.blanco }, { v:sobra ? 0 : -m.queda, c:PAL.rojo, k:'queda' }]) + anillo('gasto', [{ v:m.exp, c:PAL.rojo }, { v:sobra ? m.queda : 0, c:PAL.queda, k:'queda' }]) +
    '</svg><div class="circ-c" aria-live="polite">' + circCentro(m) + '</div></div>' +
    (m.inc || m.exp ? '<p class="circ-t">' + CIRC_T + '</p>' : '') +
    '<div class="circ-l">' + dat('ingreso', 'blanco', 'Entró', money(m.inc), P.inc) + dat('gasto', 'rojo', 'Salió', money(m.exp), P.exp) + dat('queda', sobra ? 'gris' : 'rojo', sobra ? 'Queda' : 'Faltó', money(Math.abs(m.queda)), P.resto) + '</div>' +
    '<p class="insight"><span>' + e.d + '</span>' + (vs ? ' <span>' + (m.actual ? 'Gasto a hoy: ' + vs.replace('periodo ', '') : 'Gasto: ' + vs) + '.</span>' : '') + '</p><div id="circ-v">' + circVer(p) + '</div></section>';
}
const CIRC_T = 'Toca un anillo para girarlo';
/* qué parte del círculo es cada cosa. Lo que queda o faltó es lo que completa el 100%, para que siempre sumen */
function circPct(m){
  if (!m.inc) return { inc:'–', exp:'–', resto:'–' };
  const sobra = m.queda >= 0, tope = sobra ? m.inc : m.exp, v = sobra ? m.exp : m.inc, x = v / tope * 100, r = Math.round(x), txt = (n, real) => (n < 1 && real > 0 ? '<1' : n > 99 && real < 100 ? '>99' : n) + '%', a = txt(r, x), b = txt(100 - r, 100 - x);
  return sobra ? { inc:'100%', exp:a, resto:b } : { inc:a, exp:'100%', resto:b };
}
const circCentro = m => { const P = circPct(m); return '<b class="cp">' + (m.queda >= 0 ? P.exp : P.resto) + '</b>' + (m.inc ? '<small>' + (m.queda >= 0 ? 'gastado' : 'faltó') + '</small>' : ''); };

/* ----- la rueda ----- */
/* paradas, en el orden del dibujo: el total (arriba), las categorías y lo que queda o faltó. v = centro en el dibujo; f = centro
   para el dedo. El dedo reparte la vuelta mitad pareja y mitad según el dibujo, para poder caer también en lo pequeño.
   Cada categoría ocupa justo su porcentaje de lo que salió o entró; solo una de menos de 1% se ve un poco más grande, para no perderse */
function aroParadas(k){
  const p = period(ui.offset), m = mesDatos(p), resto = k === 'gasto' ? Math.max(0, m.queda) : Math.max(0, -m.queda), tope = Math.max(m.inc, m.exp);
  let l = catsDe(p, k); const total = l.reduce((s, x) => s + x[1], 0); if (!total && !resto) return null; /* solo con lo que queda o faltó también gira */
  l = aroJuntar(l, total, k);
  const arco = total / tope * 360, min = Math.min(3.6, arco / l.length * .4), chicas = l.filter(x => x[1] / total * arco < min), resta = arco - chicas.length * min, tg = total - chicas.reduce((s, x) => s + x[1], 0); let a = 0;
  const P = [{ total:true, v:0 }].concat(l.map(([id, v]) => { const w = v / total * arco < min ? min : resta * v / tg, i = a; a += w; const c = cat(id);
    return { i, w, v:i + w / 2, n:id === '*' ? 'Otras' : c ? c.name : 'Sin categoría', pc:v / total * 100, m:v }; }));
  if (resto) P.push({ resto:true, i:arco, w:360 - arco, v:arco + (360 - arco) / 2, n:k === 'gasto' ? (m.actual ? 'Queda' : 'Quedó') : 'Faltó', pc:m.inc ? resto / tope * 100 : null, m:resto });
  let f = 0; P.forEach((x, i) => { x.f = f; f += 180 / P.length + ((i + 1 < P.length ? P[i + 1].v : 360) - x.v) / 2; });
  return P;
}
/* la parada más cercana a un giro del dedo (que no tiene tope) y su centro */
function giroCerca(P, u){ const t = Math.floor(u / 360), r = u - t * 360; let s = 0, d = 1e9, c = 0;
  P.concat([{ f:360 }]).forEach((x, i) => { const q = Math.abs(x.f - r); if (q < d) { d = q; s = i % P.length; c = t * 360 + x.f; } }); return { s, c }; }
/* la parada que está bajo el marcador en este momento: cambia apenas entra en ella, sin esperar a que se centre.
   El total es solo la unión de arriba */
function giroBajo(P, u){ const v = ((giroDibujo(P, u) % 360) + 360) % 360; if (v < Math.min(1.4, P[1].w / 3) || v > 360 - Math.min(1.4, P[P.length - 1].w / 3)) return 0; const s = P.findIndex(x => !x.total && v < x.i + x.w); return s < 0 ? P.length - 1 : s; }
/* del giro del dedo al del dibujo: coinciden en cada parada y en la vuelta completa */
function giroDibujo(P, u){ const t = Math.floor(u / 360), r = u - t * 360; let k = P.length - 1; while (P[k].f > r) k--;
  const y = P[k + 1] || { f:360, v:360 }; return t * 360 + P[k].v + (y.v - P[k].v) * (r - P[k].f) / (y.f - P[k].f); }
function giroActivar(k){
  giroSoltar(true); const P = aroParadas(k), sv = $('.circ svg'); if (!P || !sv) return;
  const { r, g } = ARO[k], q = sv.querySelector('[data-arog="' + k + '"] .aro-q'), tr = q.querySelector('[data-tramo]'), color = tr && tr.getAttribute('stroke'), NS = 'http://www.w3.org/2000/svg', y = 100 - r + g / 2 + 2;
  /* el mismo tramo pintado por categorías: la máscara es su propia forma */
  const cats = P.filter(x => !x.total && !x.resto), corte = x => { const t = (-x - 90) * Math.PI / 180, z = h => (100 + h * Math.cos(t)).toFixed(2) + ' ' + (100 + h * Math.sin(t)).toFixed(2); return 'M' + z(r - g / 2 - 1) + 'L' + z(r + g / 2 + 1); };
  const capa = document.createElementNS(NS, 'g'); capa.setAttribute('class', 'aro-r');
    if (tr) capa.innerHTML = '<mask id="aro-m" maskUnits="userSpaceOnUse" x="-4" y="-4" width="208" height="208"></mask><g mask="url(#aro-m)">' +
    cats.map(x => '<path d="' + aroArco(r, x.i, Math.min(x.i + x.w, x.i + 359.95)) + '" fill="none" stroke="' + color + '" stroke-width="' + (g + 1) + '" data-tr="' + P.indexOf(x) + '"/>').join('') +
    '<path class="aro-cortes" d="' + (cats.length > 1 ? cats.slice(1).filter(x => x.w > 2.5).map(x => corte(x.i)).join('') : '') + '" fill="none" stroke="' + PAL.superficie + '" stroke-width="1.5"/></g>';
  if (tr) { const forma = tr.cloneNode(); forma.setAttribute('stroke', '#fff'); forma.removeAttribute('data-tramo'); capa.firstChild.appendChild(forma); tr.style.visibility = 'hidden'; }
  q.appendChild(capa);
  const re = q.querySelector('[data-resto]'); if (re) re.dataset.tr = P.length - 1;
  /* el inicio: ahí la separación es más ancha que las demás y se ve el fondo, sin nada adentro (pedido de Yeferson). Gira con el anillo.
     A cada lado toma como mucho un tercio de lo vecino, para no tapar un tramo mínimo */
  const ini = document.createElementNS(NS, 'g'), lado = w => Math.min(3.1 / r * 180 / Math.PI, w * .35); ini.setAttribute('class', 'aro-ini');
  ini.innerHTML = aroTrazo(aroArco(r, -lado(P[P.length - 1].w), lado(P[1].w)), g + 1.5, PAL.superficie); q.appendChild(ini);
  const marca = document.createElementNS(NS, 'path'); marca.setAttribute('class', 'aro-marca'); marca.setAttribute('d', 'M100 ' + y + 'l4 5.6h-8z');
  ['fill', 'stroke'].forEach(x => marca.setAttribute(x, PAL.tinta)); marca.setAttribute('stroke-width', '1.6'); marca.setAttribute('stroke-linejoin', 'round');
  const zona = sv.querySelector('[data-aro="' + k + '"]'); sv.insertBefore(marca, zona); marca.getBoundingClientRect(); sv.closest('.circ-g').dataset.activo = k;
  /* con el dedo en el anillo activo la pantalla no se mueve; touch-action no basta en un trazo transparente. Se quita al soltarlo */
  const quieto = e => { if (e.cancelable) e.preventDefault(); }; zona.addEventListener('touchmove', quieto, { passive:false });
  GIRO = { k, P, u:0, sel:0, y:window.scrollY, q, sv, limpiar(){ capa.remove(); ini.remove(); marca.remove(); if (tr) tr.removeAttribute('style'); q.removeAttribute('transform'); if (re) { re.removeAttribute('style'); re.removeAttribute('data-tr'); } }, libre:() => zona.removeEventListener('touchmove', quieto) };
  $('.circ-t').textContent = isDesk() ? 'Gíralo, o toca otra vez para ver el detalle' : 'Gíralo para ver cada categoría'; giroCentro(); pinVibrar(18);
  GIRO.vaiven = true; giroAnimar(GIRO, 420, x => 8 * Math.sin(Math.PI * x), () => { if (GIRO) GIRO.vaiven = false; }); /* un vaivén corto: dice que se puede girar */
}
/* al salir, el anillo vuelve a su posición por el lado más corto. ya = sin animación (se va a activar otro) */
let GIRO_VUELVE = null;
function giroSoltar(ya){
  if (GIRO_VUELVE) { const V = GIRO_VUELVE; GIRO_VUELVE = null; cancelAnimationFrame(V.raf); V.limpiar(); }
  const G = GIRO; if (!G) return; GIRO = null; cancelAnimationFrame(G.raf); G.libre();
  const g = G.sv.closest('.circ-g'), t = $('.circ-t'); if (!g) return; delete g.dataset.activo; G.mudo = true; G.sel = 0; giroPintar(G, 0);
  g.querySelector('.circ-c').innerHTML = circCentro(mesDatos(period(ui.offset))); if (t) t.textContent = CIRC_T;
  if (ya) return G.limpiar();
  const a = G.u, fin = Math.round(a / 360) * 360; GIRO_VUELVE = G;
  giroAnimar(G, Math.max(260, Math.min(620, Math.abs(a - fin) * 4)), x => a + (fin - a) * (1 - Math.pow(1 - x, 3)), () => { if (GIRO_VUELVE === G) { GIRO_VUELVE = null; G.limpiar(); } });
}
/* la parada elegida a color y lo demás atenuado; en el total, todo a color */
const giroPintar = (G, s) => G.q.querySelectorAll('[data-tr]').forEach(x => { x.style.opacity = !s || +x.dataset.tr === s ? 1 : .32; });
function giroCentro(){
  const G = GIRO, x = G.P[G.sel], c = G.sv.parentNode.querySelector('.circ-c');
  c.innerHTML = x.total ? (G.k === 'gasto' ? circCentro(mesDatos(period(ui.offset))) : G.P[1].resto ? '<b class="cp">–</b><small>sin ingresos</small>' : '<b class="cp">' + circPct(mesDatos(period(ui.offset))).inc + '</b><small>entró</small>')
    : '<span>' + esc(x.n) + '</span><b class="cp">' + (x.pc === null ? '–' : (x.pc < .5 ? '<1' : Math.round(x.pc)) + '%') + '</b><small class="num">' + money(x.m) + '</small>';
}
/* pone el anillo en un giro del dedo: hacia la derecha sale primero la categoría más grande */
function giroPoner(G, u){
  G.u = u; G.q.setAttribute('transform', 'rotate(' + giroDibujo(G.P, u).toFixed(2) + ' 100 100)');
  if (GIRO !== G || G.vaiven) return; const s = giroBajo(G.P, u); if (s === G.sel) return;
  G.sel = s; if (!G.mudo) pinVibrar(s ? 11 : 22); giroPintar(G, s); giroCentro();
}
function giroAnimar(G, ms, en, listo){
  cancelAnimationFrame(G.raf); const t0 = performance.now(), quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paso = t => { if (GIRO !== G && GIRO_VUELVE !== G) return; const x = quieto ? 1 : Math.min(1, Math.max(0, (t - t0) / ms)); giroPoner(G, en(x)); if (x < 1) G.raf = requestAnimationFrame(paso); else if (listo) listo(); };
  G.raf = requestAnimationFrame(paso);
}
/* al soltar el dedo: a la parada más cercana a donde llegaría con el impulso. Si giró con intención (más de 9 grados) y
   seguiría en la misma, pasa a la vecina: ninguna se siente trabada */
function giroCaer(G, v, giro){
  const n = G.P.length, a = G.u; const meta = a + Math.max(-320, Math.min(320, v * 230)); let { s, c } = giroCerca(G.P, meta);
  /* se engancha en la que estás viendo, no en la vecina; al total, si queda junto a él */
  if (s || Math.abs(meta - c) > 10) { const b = giroBajo(G.P, meta) || s; if (b !== s) { const t = Math.floor(meta / 360) * 360; s = b; c = t + G.P[b].f; } }
  if (Math.abs(giro) > 9 && Math.abs(c - G.de) < 1) { const j = s + (giro > 0 ? 1 : -1), t = Math.round((c - G.P[s].f) / 360); c = j >= n ? (t + 1) * 360 : j < 0 ? (t - 1) * 360 + G.P[n - 1].f : t * 360 + G.P[j].f; }
  giroAnimar(G, Math.max(200, Math.min(900, Math.abs(c - a) * 5)), x => a + (c - a) * (1 - Math.pow(1 - x, 3)));
}
(() => {
  let d = null, giro = false; /* giro = el último gesto fue un giro: el clic que llega después no cuenta como toque */
  const ang = (e, s) => { const b = s.getBoundingClientRect(); return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 180 / Math.PI; };
  document.addEventListener('pointerdown', e => {
    giro = false; d = null; if (!GIRO || !e.isPrimary || e.button || !e.target.closest) return; const z = e.target.closest('.circ-g [data-aro]');
    if (!z) { if (!e.target.closest('.circ-g') || e.target.nodeName === 'svg') giroSoltar(); return; }
    if (z.dataset.aro !== GIRO.k) return;
    cancelAnimationFrame(GIRO.raf); GIRO.vaiven = false; GIRO.de = giroCerca(GIRO.P, GIRO.u).c; d = { suma:0, id:e.pointerId, a:ang(e, GIRO.sv), x:e.clientX, y:e.clientY, l:[] }; try { z.setPointerCapture(e.pointerId); } catch (_) {}
  });
  document.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id || !GIRO) return; if (!giro && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    const a = ang(e, GIRO.sv); let x = a - d.a; /* a la derecha suma */ if (x > 180) x -= 360; if (x < -180) x += 360; d.a = a; d.suma += x; giro = true;
    d.l.push([e.timeStamp, x]); if (d.l.length > 6) d.l.shift(); giroPoner(GIRO, GIRO.u + x);
  });
  const fin = e => { if (!d || e.pointerId !== d.id) return; const l = d.l, suma = d.suma, t = l.length > 1 ? e.timeStamp - l[0][0] : 0; d = null; if (!GIRO) return;
    giroCaer(GIRO, giro && t > 0 && e.timeStamp - l[l.length - 1][0] < 60 ? l.slice(1).reduce((s, x) => s + x[1], 0) / t : 0, suma); };
  document.addEventListener('pointerup', fin); document.addEventListener('pointercancel', fin);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-circ]'); if (b) { giroSoltar(); const c = b.dataset.circ; if (isDesk()) return c === 'queda' ? mesSheet('queda') : catsSheet(c);
      ui.circ = ui.circ === c ? '' : c; $('#circ-v').innerHTML = circVer(period(ui.offset)); document.querySelectorAll('[data-circ]').forEach(x => x.setAttribute('aria-expanded', x.dataset.circ === ui.circ)); const d = $('.circ-d'); if (d) lineaVer(d, b); return; }
    const z = e.target.closest('.circ-g [data-aro]'); if (!z) return; if (giro) { giro = false; return; }
    const k = z.dataset.aro, G = GIRO;
    if (G && k === G.k && !isDesk()) return giroSoltar();
    /* segundo toque: abre lo de la parte que tocaste (gire como esté); bajo el marcador, lo que muestra el centro */
    if (G && k === G.k) { const u = G.P[G.P.length - 1], top = -ang(e, G.sv) - 90, v = ((giroDibujo(G.P, G.u) + top) % 360 + 360) % 360;
      const r = u.resto && (G.sel && Math.abs(((top + 540) % 360) - 180) < 12 ? G.sel === G.P.length - 1 || !u.i : v >= u.i); giroSoltar(); return r ? mesSheet('queda') : catsSheet(G.k); }
    giroActivar(k);
  });
  window.addEventListener('scroll', () => { if (GIRO && !d && Math.abs(window.scrollY - GIRO.y) > 40) giroSoltar(); }, { passive:true });
})();
