/* Los datos del calendario de "Cuándo gastas", todos juntos debajo y con la misma forma: nombre, valor y una línea que lo explica.
   Un día normal es el del medio (mediana) entre los días con gasto: el arriendo o una compra grande no lo inflan, como sí pasa con el promedio.
   Días anotados cuenta los movimientos visibles por su fecha, sin lo oculto ni los traslados pendientes. Solo lee: no guarda nada. */
function constanciaPct(p){
  const hoy = iso(new Date()), dias = new Set(); if (p.s > hoy) return null;
  for (const t of S.transactions) if (inP(t, p) && t.date <= hoy && !hiddenTx(t) && !(t.pending && t.type === 'transferencia')) dias.add(t.date);
  return Math.round(dias.size / (todayIdx(p) + 1) * 100);
}
/* x: { normal, la mediana con que se colorea; dia y prom, el día de la semana en que más gasta (3 periodos); zero, días sin gastos }. Sin dato, no sale */
function calDatos(p, x){
  const pct = constanciaPct(p), l = [];
  if (x.normal) l.push(['Un día normal', aprox(x.normal), 'es lo usual']);
  if (x.dia) l.push(['Gastas más los', x.dia.replace(/([^s])$/, '$1s'), 'unos ' + aprox(x.prom)]);
  if (x.zero !== null) l.push(['Sin gastos', plural(x.zero, 'día', 'días'), 'del periodo']);
  if (pct !== null) l.push(['Días anotados', pct + '%', 'del periodo']);
  return l.length ? '<div class="cdatos">' + l.map(([n, v, s]) => '<div><span>' + n + '</span><b class="num">' + v + '</b><small>' + s + '</small></div>').join('') + '</div>' : '';
}
