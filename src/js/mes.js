/* El mes en tres carpetas (solo Inicio): lo que entró (verde), lo que salió (rojo) y lo que queda.
   Tocar una abre su detalle (mesSheet). El círculo con el porcentaje y si el periodo va bien o mal vive en Análisis (mesCirculo).
   La plata de otras personas no cuenta: solo se mide lo tuyo (totalsTuyo, consultas.js). */
const pctDe = (v, base) => base > 0 ? Math.round(v / base * 100) : 0;
const ICO = d => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const ICO_BILLETERA = ICO('<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.5h2"/>');
/* carpeta: el ícono en un círculo negro, la cifra grande y su nombre; con attrs se puede tocar y lleva una flecha */
function carpeta(color, icono, valor, nombre, attrs){
  const tag = attrs ? 'button' : 'div';
  return '<' + tag + (attrs ? ' type="button" ' + attrs : '') + ' class="folder tile c-' + color + '"><span class="fico">' + icono + '</span>' + (attrs ? '<span class="tgo">' + CHEV + '</span>' : '') + '<b class="num">' + valor + '</b><span class="fn">' + nombre + '</span></' + tag + '>';
}
const signo = v => (v < 0 ? '−' : '') + money(Math.abs(v));
/* todo lo que se dice del periodo sale de aquí, para que Inicio, su detalle y Análisis nunca se contradigan */
function mesDatos(p){
  const { inc, exp } = totalsTuyo(p), today = iso(new Date()), actual = today >= p.s && today <= p.e;
  const N = daysIn(p), ti = todayIdx(p), pp = period(ui.offset - 1);
  /* el periodo anterior, hasta el mismo día */
  const antes = totalsTuyo({ ...pp, e:actual ? iso(new Date(pp.start.getFullYear(), pp.start.getMonth(), pp.start.getDate() + ti)) : pp.e });
  return { p, inc, exp, queda:inc - exp, actual, N, ti, dias:N - ti, pct:pctDe(exp, inc), antes };
}
/* cómo va: compara lo gastado con los días que han pasado (la misma cuenta del ritmo ideal) */
function mesEstado(m){
  if (!m.inc) return { k:'', t:'Sin ingresos', d:m.exp ? 'Registra lo que entró para saber cómo vas.' : 'Aún no hay movimientos en este periodo.' };
  if (m.exp > m.inc) return { k:'mal', t:m.actual ? 'Vas mal' : 'Cerró mal', d:(m.actual ? 'Llevas ' : 'Gastaste ') + '<b>' + money(m.exp - m.inc) + '</b> más de lo que entró.' };
  if (!m.actual) return { k:'bien', t:'Cerró bien', d:'Te quedó el <b>' + (100 - m.pct) + '%</b> de lo que entró.' };
  const dia = Math.round((m.ti + 1) / m.N * 100);
  return m.exp - m.inc * (m.ti + 1) / m.N > m.inc * .02
    ? { k:'ojo', t:'Con cuidado', d:'Va el ' + dia + '% de los días y ya gastaste el <b>' + m.pct + '%</b>.' }
    : { k:'bien', t:'Vas bien', d:'Va el ' + dia + '% de los días y has gastado el <b>' + m.pct + '%</b>.' };
}
const vsAntes = (v, antes, actual) => { if (!antes) return ''; const d = Math.round((v - antes) / antes * 100);
  return (Math.abs(d) < 1 ? 'igual que' : Math.abs(d) + '% ' + (d > 0 ? 'más' : 'menos') + ' que') + ' el periodo anterior' + (actual ? ' a hoy' : ''); };
function mesTiles(p){
  const m = mesDatos(p);
  return '<section class="mes"><div class="tiles">' +
    carpeta('green', tipoIcono('ingreso', 20), money(m.inc), 'Entró', 'data-mesver="ingreso"') +
    carpeta('coral', tipoIcono('gasto', 20), money(m.exp), 'Salió', 'data-mesver="gasto"') +
    carpeta('gray wide', ICO_BILLETERA, money(Math.abs(m.queda)), m.queda >= 0 ? (m.actual ? 'Te queda' : 'Te quedó') : m.inc ? 'Gastaste de más' : 'Gastado sin ingresos registrados', 'data-mesver="queda"') +
    '</div></section>';
}
/* renglón de detalle: nombre a la izquierda y valor a la derecha, siempre en una línea */
const dato = (n, v, cls) => '<div class="dato"><span>' + n + '</span><b class="num ' + (cls || '') + '">' + v + '</b></div>';
/* renglón de categoría con su barra: lo usan En qué se va y el detalle de Entró y Salió */
function catFila(id, v, total, extra, tipo){
  const c = cat(id), x = total ? v / total : 0;
  return '<button type="button" class="catrow ' + tipo + '" ' + (tipo === 'gasto' ? 'data-cid="' + esc(id) + '"' : 'data-buscar="cat:' + esc(id) + '"') + '><span class="fico">' + esc(c && c.emoji ? c.emoji : '•') + '</span><span class="nm"><span class="l1"><b>' + esc(c ? c.name : 'Sin categoría') + '</b><b class="num">' + money(v) + '</b></span>' +
    '<i class="cbar"><i style="width:' + Math.max(2, x * 100).toFixed(1) + '%"></i></i><small>' + (x < .005 ? '<1' : Math.round(x * 100)) + '%' + (extra ? ' · ' + extra : '') + '</small></span></button>';
}
function mesSheet(k){
  const p = period(ui.offset), m = mesDatos(p), cab = (t, v, cls, s) => '<div class="sheet-h"><b id="sheet-title">' + t + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form"><section class="card glow"><span class="label">' + esc(pLabel(p)) + '</span><div class="tile-v num ' + cls + '">' + v + '</div>' + (s ? '<span class="tile-s">' + s + '</span>' : '') + '</section>';
  if (k === 'queda') {
    const pl = planFor(p), libre = pl ? planQueda(pl, p, planReal(pl, p)) : m.queda;
    return openSheet(cab(m.queda >= 0 ? (m.actual ? 'Te queda' : 'Te quedó') : 'Gastaste de más', money(Math.abs(m.queda)), m.queda >= 0 ? 'pos' : 'gas', '') +
      '<div>' + dato('Entró', money(m.inc, true), 'pos') + dato('Salió', signo(-m.exp), 'gas') + dato(m.queda >= 0 ? 'Queda' : 'Faltó', signo(m.queda)) + '</div>' +
      (m.actual ? '<p class="insight">' + (libre > 0 ? 'Puedes gastar hasta <b>' + money(libre / Math.max(1, m.dias)) + (m.dias > 1 ? ' por día' : ' hoy') + '</b>' + (pl ? ' según tu Plan' : '') + (m.dias > 1 ? ' y te alcanza hasta el ' + fmtShort(p.end) + ' (' + m.dias + ' días).' : ': es el último día del periodo.') : 'Ya no queda plata libre para ' + (m.dias > 1 ? 'los ' + m.dias + ' días que faltan.' : 'hoy, el último día del periodo.')) + '</p>' : '') +
      '<button class="btn ghost block" type="button" data-menugo="analisis">Ver cómo va el periodo</button></div>');
  }
  const gasto = k === 'gasto', l = S.transactions.filter(t => t.type === k && inP(t, p) && (gasto || !esDeOtros(t)));
  const total = gasto ? m.exp : m.inc, porCat = {}, porDia = {};
  for (const t of l) { const c = parentOf(cat(t.categoryId)), id = c ? c.id : '_'; porCat[id] = (porCat[id] || 0) + t.amount; porDia[t.date] = (porDia[t.date] || 0) + t.amount; }
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]), dia = Object.entries(porDia).sort((a, b) => b[1] - a[1])[0], max = l.slice().sort((a, b) => b.amount - a.amount)[0];
  let h = cab(gasto ? 'Salió' : 'Entró', money(total), gasto ? 'gas' : 'pos', plural(l.length, gasto ? 'gasto' : 'ingreso', gasto ? 'gastos' : 'ingresos') + (vsAntes(total, gasto ? m.antes.exp : m.antes.inc, m.actual) ? ' · ' + vsAntes(total, gasto ? m.antes.exp : m.antes.inc, m.actual) : ''));
  if (!l.length) return openSheet(h + '<div class="empty">' + (gasto ? 'Sin gastos' : 'Sin ingresos') + ' en este periodo.</div></div>');
  const deOtros = gasto ? 0 : S.transactions.reduce((s, t) => s + (t.type === 'ingreso' && inP(t, p) && esDeOtros(t) ? t.amount : 0), 0);
  h += '<div>' + (gasto ? dato('Promedio por día', money(total / (m.ti + 1))) + dato('Día de más gasto: ' + fmtShort(parseISO(dia[0])), money(dia[1])) : '') + dato((gasto ? 'Gasto' : 'Ingreso') + ' más grande: ' + esc(max.note || 'sin comentario'), money(max.amount)) + (deOtros ? dato('No cuenta: plata de otras personas', money(deOtros)) : '') + '</div>' +
    '<div class="field"><span class="label">' + (gasto ? 'En lo que más gastaste' : 'De dónde entró') + '</span><div data-kind="tree">' + cats.slice(0, gasto ? 3 : 8).map(([id, v]) => catFila(id, v, total, '', k)).join('') + '</div></div>' +
    '<button class="btn block" type="button" data-buscar="tipo:' + k + '">Ver ' + (l.length === 1 ? 'el movimiento' : 'los ' + l.length + ' movimientos') + '</button></div>';
  openSheet(h);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-mesver]'); if (b) mesSheet(b.dataset.mesver); });
/* el círculo del periodo (Análisis): de lo que entró, cuánto salió y cuánto queda, y si va bien o mal */
function mesCirculo(p){
  const m = mesDatos(p), e = mesEstado(m), r = 50, L = 2 * Math.PI * r, f = m.inc ? Math.min(1, m.exp / m.inc) : 0, hueco = f > 0 && f < 1 ? 5 : 0;
  const arco = (col, ini, largo) => largo > 0 ? '<circle cx="64" cy="64" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="15" stroke-dasharray="' + largo.toFixed(1) + ' ' + (L - largo).toFixed(1) + '" stroke-dashoffset="' + (-ini).toFixed(1) + '" transform="rotate(-90 64 64)"/>' : '';
  const fila = (k, col, n, v, x) => '<button type="button" data-mesver="' + k + '"><i style="background:' + col + '"></i><span>' + n + (x ? '<small>' + x + '</small>' : '') + '</span><b class="num">' + v + '</b></button>';
  const vs = vsAntes(m.exp, m.antes.exp, m.actual);
  return '<section class="card circ"><div class="card-h"><h2>Cómo va el periodo</h2><em class="est ' + e.k + '">' + e.t + '</em></div>' +
    '<div class="circ-in"><svg viewBox="0 0 128 128" role="img" aria-label="' + (m.inc ? 'Salió el ' + m.pct + '% de lo que entró' : 'Sin ingresos en el periodo') + '"><circle cx="64" cy="64" r="' + r + '" fill="none" stroke="' + PAL.velo(.08) + '" stroke-width="15"/>' +
    (m.inc ? arco(PAL.coral, 0, L * f - hueco) + arco(PAL.verde, L * f, L * (1 - f) - hueco) : '') +
    '<text x="64" y="' + (m.inc ? 67 : 70) + '" text-anchor="middle" class="cp">' + (m.inc ? m.pct + '%' : '–') + '</text>' + (m.inc ? '<text x="64" y="82" text-anchor="middle" class="cs">gastado</text>' : '') + '</svg>' +
    '<div class="circ-l">' + fila('ingreso', 'transparent;box-shadow:inset 0 0 0 2px ' + PAL.tinta, 'Entró', money(m.inc)) + fila('gasto', PAL.coral, 'Salió', money(m.exp), m.inc ? m.pct + '%' : '') +
    fila('queda', m.queda >= 0 ? PAL.verde : PAL.rojo, m.queda >= 0 ? 'Queda' : 'Faltó', money(Math.abs(m.queda)), m.inc && m.queda >= 0 ? (100 - m.pct) + '%' : '') + '</div></div>' +
    '<p class="insight">' + e.d + (vs ? ' Gasto: ' + vs + '.' : '') + '</p></section>';
}
