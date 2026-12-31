/* El mes en tres carpetas (solo Inicio): lo que entró (blanco), lo que salió (rojo) y lo que queda.
   Tocar una abre su detalle (mesSheet). El círculo con el porcentaje y si el periodo va bien o mal vive en Análisis (circulo.js).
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
  const pAntes = { ...pp, e:actual ? iso(new Date(pp.start.getFullYear(), pp.start.getMonth(), pp.start.getDate() + ti)) : pp.e }, antes = totalsTuyo(pAntes);
  return { pAntes, p, inc, exp, queda:inc - exp, actual, N, ti, dias:N - ti, pct:pctDe(exp, inc), antes };
}
/* cómo va: compara lo gastado con los días que han pasado (la misma cuenta del ritmo ideal) */
function mesEstado(m){
  if (!m.inc) return { k:'', t:'Sin ingresos', d:m.exp ? 'Registra lo que entró para saber cómo vas.' : 'Aún no hay movimientos en este periodo.' };
  if (m.exp > m.inc) return { k:'mal', t:m.actual ? 'Vas mal' : 'Cerró mal', d:(m.actual ? 'Llevas ' : 'Gastaste ') + '<b>' + money(m.exp - m.inc) + '</b> más de lo que entró.' };
  if (!m.actual) return { k:'bien', t:'Cerró bien', d:'Te quedó el <b>' + (100 - m.pct) + '%</b> de lo que entró.' };
  const dia = Math.round((m.ti + 1) / m.N * 100);
  return m.exp - m.inc * (m.ti + 1) / m.N > m.inc * .02
    ? { k:'ojo', t:'Con cuidado', d:'Va el ' + dia + '% de los días y ya gastaste el <b>' + m.pct + '%</b>.' }
    : { k:'bien', t:'Vas bien', d:'Va el ' + dia + '% de los días y gastaste el <b>' + m.pct + '%</b>.' };
}
const vsAntes = (v, antes, actual) => { if (!antes) return ''; const d = Math.round((v - antes) / antes * 100);
  return (Math.abs(d) < 1 ? 'igual que' : Math.abs(d) + '% ' + (d > 0 ? 'más' : 'menos') + ' que') + ' el periodo anterior' + (actual ? ' a hoy' : ''); };
function mesTiles(p){
  const m = mesDatos(p);
  return '<section class="mes"><div class="tiles">' +
    carpeta('rojo', tipoIcono('gasto', 20), money(m.exp), 'Salió', 'data-mesver="gasto"') +
    carpeta('blanco', tipoIcono('ingreso', 20), money(m.inc), 'Entró', 'data-mesver="ingreso"') +
    carpeta((m.queda >= 0 ? 'gris' : 'falta') + ' wide', ICO_BILLETERA, money(Math.abs(m.queda)), m.queda >= 0 ? (m.actual ? 'Te queda' : 'Te quedó') : m.inc ? 'Gastaste de más' : 'Gastado sin ingresos registrados', 'data-mesver="queda"') +
    '</div></section>';
}
/* renglón de detalle: nombre a la izquierda y valor a la derecha, siempre en una línea */
const dato = (n, v, cls) => '<div class="dato"><span>' + n + '</span><b class="num ' + (cls || '') + '">' + v + '</b></div>';
/* renglón de categoría con su barra: lo usan la lista de categorías del círculo y el detalle de Entró y Salió */
function catFila(id, v, total, extra, tipo){
  const c = cat(id), x = total ? v / total : 0;
  return '<button type="button" class="catrow ' + tipo + '" ' + (tipo === 'gasto' ? 'data-cid="' + esc(id) + '"' : 'data-buscar="cat:' + esc(id) + '"') + '><span class="fico">' + esc(c && c.emoji ? c.emoji : '•') + '</span><span class="nm"><span class="l1"><b>' + esc(c ? c.name : 'Sin categoría') + '</b><b class="num">' + money(v) + '</b></span>' +
    '<i class="cbar"><i style="width:' + Math.max(2, x * 100).toFixed(1) + '%"></i></i><small>' + (x < .005 ? '<1' : Math.round(x * 100)) + '%' + (extra ? ' · ' + extra : '') + '</small></span></button>';
}
/* gasto por categoría principal en un periodo */
function gastoPorCat(p){ const r = {}; for (const t of S.transactions) if (t.type === 'gasto' && inP(t, p)) { const c = parentOf(cat(t.categoryId)), id = c ? c.id : '_'; r[id] = (r[id] || 0) + t.amount; } return r; }
/* la categoría que más creció frente al periodo anterior al mismo día (null si no hay con qué comparar o nada subió) */
function mesSubio(m){
  if (!m.antes.exp) return null;
  const a = gastoPorCat(m.pAntes), x = Object.entries(gastoPorCat(m.p)).map(([id, v]) => [id, v - (a[id] || 0)]).sort((p, q) => q[1] - p[1])[0];
  return x && x[1] > 0 ? { n:(cat(x[0]) || {}).name || 'Sin categoría', v:x[1] } : null;
}
/* lo que ayuda a decidir con lo que queda, sin repetir Entró y Salió: lo usan la hoja de Inicio y el círculo de Análisis */
function quedaDatos(p, m){
  const pl = planFor(p), libre = pl ? planQueda(pl, p, planReal(pl, p)) : m.queda, l = [], subio = mesSubio(m);
  if (m.actual && libre > 0) l.push(dato(m.dias > 1 ? 'Por día hasta el ' + fmtShort(p.end) : 'Para hoy, último día', aprox(libre / Math.max(1, m.dias))));
  if (m.antes.inc || m.antes.exp) l.push(dato('El anterior' + (m.actual ? ' a hoy' : '') + (m.antes.inc >= m.antes.exp ? ' te quedaba' : ' te faltaba'), money(Math.abs(m.antes.inc - m.antes.exp))));
  if (subio) l.push(dato('Subió más: ' + esc(subio.n), money(subio.v, true)));
  return l;
}
function mesSheet(k){
  const p = period(ui.offset), m = mesDatos(p), cab = (t, v, cls, s) => '<div class="sheet-h"><b id="sheet-title">' + t + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form"><section class="card glow"><span class="label">' + esc(pLabel(p)) + '</span><div class="tile-v num ' + cls + '">' + v + '</div>' + (s ? '<span class="tile-s">' + s + '</span>' : '') + '</section>';
  if (k === 'queda') {
    const l = quedaDatos(p, m);
    return openSheet(cab(m.queda >= 0 ? (m.actual ? 'Te queda' : 'Te quedó') : 'Gastaste de más', money(Math.abs(m.queda)), m.queda >= 0 ? 'que' : 'warn', '') +
      (l.length ? '<div>' + l.join('') + '</div>' : '') +
      (ui.view === 'analisis' ? '' : '<button class="btn ghost block" type="button" data-menugo="analisis">Ver cómo va el periodo</button>') + '</div>', m.queda >= 0 ? 'analisis' : 'avisos');
  }
  const gasto = k === 'gasto', l = S.transactions.filter(t => t.type === k && inP(t, p) && (gasto || !esDeOtros(t)));
  const total = gasto ? m.exp : m.inc, porCat = {}, porDia = {};
  for (const t of l) { const c = parentOf(cat(t.categoryId)), id = c ? c.id : '_'; porCat[id] = (porCat[id] || 0) + t.amount; porDia[t.date] = (porDia[t.date] || 0) + t.amount; }
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]), dia = Object.entries(porDia).sort((a, b) => b[1] - a[1])[0], max = l.slice().sort((a, b) => b.amount - a.amount)[0];
  let h = cab(gasto ? 'Salió' : 'Entró', money(total), gasto ? 'gas' : 'pos', plural(l.length, gasto ? 'gasto' : 'ingreso', gasto ? 'gastos' : 'ingresos') + (vsAntes(total, gasto ? m.antes.exp : m.antes.inc, m.actual) ? ' · ' + vsAntes(total, gasto ? m.antes.exp : m.antes.inc, m.actual) : ''));
  if (!l.length) return openSheet(h + '<div class="empty">' + (gasto ? 'Sin gastos' : 'Sin ingresos') + ' en este periodo.</div></div>', gasto ? 'sale' : 'entra');
  const deOtros = gasto ? 0 : S.transactions.reduce((s, t) => s + (t.type === 'ingreso' && inP(t, p) && esDeOtros(t) ? t.amount : 0), 0);
  h += '<div>' + dato((gasto ? 'Día que más gastaste: ' : 'Día que más entró: ') + fmtShort(parseISO(dia[0])), money(dia[1])) + dato((gasto ? 'Gasto' : 'Ingreso') + ' más grande: ' + esc(max.note || 'sin comentario'), money(max.amount)) + (deOtros ? dato('No cuenta: plata de otras personas', money(deOtros)) : '') + '</div>' +
    '<div class="field"><span class="label">' + (gasto ? 'En lo que más gastaste' : 'De dónde entró más') + '</span><div data-kind="tree">' + cats.slice(0, 3).map(([id, v]) => catFila(id, v, total, '', k)).join('') + '</div></div>' +
    '<button class="btn block" type="button" data-buscar="tipo:' + k + '">Ver ' + (l.length === 1 ? 'el movimiento' : 'los ' + l.length + ' movimientos') + '</button></div>';
  openSheet(h, gasto ? 'sale' : 'entra');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-mesver]'); if (b) mesSheet(b.dataset.mesver); });
