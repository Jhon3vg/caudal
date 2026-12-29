/* Debajo del calendario de "Cuándo gastas": cuánto gastas en un día normal y qué parte de los días tiene algo anotado.
   Un día normal es el del medio (mediana) entre los días con gasto: el arriendo o una compra grande no lo inflan, como sí pasa con el promedio.
   Días anotados cuenta los movimientos visibles por su fecha, sin lo oculto ni los traslados pendientes. Solo lee: no guarda nada. */
function constanciaPct(p){
  const hoy = iso(new Date()), dias = new Set(); if (p.s > hoy) return null;
  for (const t of S.transactions) if (inP(t, p) && t.date <= hoy && !hiddenTx(t) && !(t.pending && t.type === 'transferencia')) dias.add(t.date);
  return Math.round(dias.size / (todayIdx(p) + 1) * 100);
}
/* normal: la mediana de los días con gasto, la misma con que se colorea el calendario */
function constanciaResumen(p, normal){
  if (!S.transactions.length) return '';
  const pct = constanciaPct(p), dato = (v, n) => '<div><b class="num">' + v + '</b><span>' + n + '</span></div>';
  return '<div class="racha">' + (normal ? dato(aprox(normal), 'Gastas en un día normal') : '') + (pct === null ? '' : dato(pct + '%', 'Días anotados')) + '</div>';
}
