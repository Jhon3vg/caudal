/* Los datos del calendario de "Cuándo gastas", todos juntos debajo y con la misma forma: nombre, valor y una línea que lo explica. Salen siempre los cuatro.
   Un día normal es el del medio (mediana) entre los días con gasto: el arriendo o una compra grande no lo inflan, como sí pasa con el promedio. Sin gastos, 0.
   Avance es cuánto del periodo ha pasado hasta hoy, haya o no movimientos. Solo lee: no guarda nada. */
const avancePct = p => Math.round((todayIdx(p) + 1) / daysIn(p) * 100);
/* x: { normal, la mediana con que se colorea; dia y prom, el día de la semana en que más gasta (3 periodos), vacío si en este no hay gastos; zero, días sin gastos } */
function calDatos(p, x){
  const hoy = iso(new Date()), l = [
    ['Un día normal', aprox(x.normal), x.normal ? 'es lo usual' : 'sin gastos'],
    x.dia ? ['Gastas más los', x.dia.replace(/([^s])$/, '$1s'), 'unos ' + aprox(x.prom)] : ['Gastas más los', 'Sin dato', 'sin gastos'],
    ['Sin gastos', plural(x.zero, 'día', 'días'), 'del periodo'],
    ['Avance', avancePct(p) + '%', hoy < p.s ? 'no ha empezado' : hoy > p.e ? 'periodo cerrado' : 'día ' + (todayIdx(p) + 1) + ' de ' + daysIn(p)]];
  return '<div class="cdatos">' + l.map(([n, v, s]) => '<div><span>' + n + '</span><b class="num">' + v + '</b><small>' + s + '</small></div>').join('') + '</div>';
}
