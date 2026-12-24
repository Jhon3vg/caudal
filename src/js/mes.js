/* El mes en cuatro carpetas (solo Inicio): lo que entró, lo que salió, lo que queda y cuánto te queda por día.
   Las gráficas del mes viven en Análisis, las cuentas en Cuentas y las deudas en Personas: aquí no se repiten.
   La plata de otras personas no cuenta: solo se mide lo tuyo (totalsTuyo, consultas.js). */
const pctDe = (v, base) => base > 0 ? Math.round(v / base * 100) : 0;
const ICO = d => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const ICO_BILLETERA = ICO('<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.5h2"/>');
const ICO_CALENDARIO = ICO('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/>');
/* carpeta: el ícono en un círculo negro, la cifra grande y su nombre; con attrs se puede tocar */
function carpeta(color, icono, valor, nombre, attrs){
  const tag = attrs ? 'button' : 'div';
  return '<' + tag + (attrs ? ' type="button" ' + attrs : '') + ' class="folder tile c-' + color + '"><span class="fico">' + icono + '</span><b class="num">' + valor + '</b><span class="fn">' + nombre + '</span></' + tag + '>';
}
const signo = v => (v < 0 ? '−' : '') + money(Math.abs(v));
function mesTiles(p){
  const { inc, exp } = totalsTuyo(p), today = iso(new Date()), isCurrent = today >= p.s && today <= p.e;
  const N = daysIn(p), ti = todayIdx(p), queda = inc - exp, pl = planFor(p);
  let cuarta;
  if (isCurrent) {
    const libre = pl ? planQueda(pl, p, planReal(pl, p)) : queda, dias = N - ti;
    cuarta = carpeta('teal', ICO_CALENDARIO, money(Math.max(0, libre) / Math.max(1, dias)), 'Por día · quedan ' + dias + (dias === 1 ? ' día' : ' días'));
  } else cuarta = carpeta('teal', ICO_CALENDARIO, money(exp / N), 'Gasto por día');
  let frase = 'Cuando registres ingresos verás qué parte ya gastaste.';
  if (inc > 0) { const pct = pctDe(exp, inc), est = pct <= 60 ? 'Equilibrado' : pct <= 85 ? 'Alto' : pct <= 100 ? 'Muy alto' : 'Te pasaste';
    frase = (pct > 100 ? 'Gastaste <b>' + money(exp - inc) + '</b> más de lo que entró.' : (isCurrent ? 'Llevas gastado el' : 'Gastaste el') + ' <b>' + pct + '%</b> de lo que entró.') + ' <em class="est ' + (pct <= 60 ? 'ok' : pct <= 85 ? 'alto' : 'mucho') + '">' + est + '</em>'; }
  return '<section class="mes"><div class="tiles">' +
    carpeta('green', tipoIcono('ingreso', 20), money(inc), 'Entró', 'data-txf="ingreso" data-vermovs') +
    carpeta('coral', tipoIcono('gasto', 20), money(exp), 'Salió', 'data-txf="gasto" data-vermovs') +
    carpeta('lime', ICO_BILLETERA, signo(queda), queda < 0 ? 'Faltó' : 'Queda', 'data-txf="todos" data-vermovs') +
    cuarta + '</div><p class="mes-exp">' + frase + '</p></section>';
}
/* al tocar una carpeta, la lista de abajo se filtra y se trae a la vista */
document.addEventListener('click', e => { if (!e.target.closest('[data-vermovs]')) return; setTimeout(() => { const m = document.getElementById('movs'); if (m) m.scrollIntoView({ behavior:'smooth', block:'start' }); }, 30); });
