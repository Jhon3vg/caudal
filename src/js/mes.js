/* Cómo va el mes: un solo bloque en Inicio que junta lo que entró, lo que salió y lo que quedó, con sus porcentajes.
   El anillo muestra en rojo lo que ya salió y en verde lo que te queda de lo que entró; debajo, una frase dice qué significa la etiqueta.
   La plata de otras personas se muestra aparte dentro del mismo bloque: está en tus cuentas, pero no es tuya. */
const esAhorroAcc = a => !!a && !a.hidden && !esDeuda(a) && !isCard(a) && (!!a.apart || /ahorro/i.test(a.group || ''));
function mesDatos(p){
  const { inc, exp } = totalsTuyo(p);
  let pasado = 0; /* lo que pasaste de tus cuentas a las de ahorro en el periodo (entre cuentas de ahorro no cuenta) */
  for (const t of S.transactions) if (t.type === 'transferencia' && !t.pending && inP(t, p)) {
    const a = accById(t.accountId), b = accById(t.toAccountId); if (esDeuda(a) || esDeuda(b)) continue;
    pasado += (esAhorroAcc(b) ? t.amount : 0) - (esAhorroAcc(a) ? t.amount : 0);
  }
  const queda = inc - exp, ahorro = Math.max(0, Math.min(pasado, Math.max(0, queda))), mantiene = Math.max(0, queda - ahorro);
  return { inc, exp, queda, ahorro, mantiene, deOtros:ajenaTotales().cuentas };
}
const pctDe = (v, base) => base > 0 ? Math.round(v / base * 100) : 0;
/* anillo completo con brillo (como el resumen de la referencia): en verde lo que te queda, en rojo lo que salió.
   used es la parte gastada (0 a 1; más de 1 = te pasaste, todo el anillo en rojo) */
function mesAnillo(used){
  const f = Math.max(0, Math.min(1, used)), R = 78, C = 2 * Math.PI * R, gap = f > 0 && f < 1 ? 4 : 0;
  const verde = (1 - f) * C, rojo = f * C;
  return '<svg viewBox="0 0 200 200" aria-hidden="true"><defs><filter id="mes-glow" filterUnits="userSpaceOnUse" x="-20" y="-20" width="240" height="240"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
    '<circle cx="100" cy="100" r="' + R + '" fill="none" style="stroke:var(--track)" stroke-width="14"/>' +
    (verde > gap ? '<circle cx="100" cy="100" r="' + R + '" fill="none" style="stroke:var(--in)" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + (verde - gap).toFixed(2) + ' ' + C.toFixed(2) + '" transform="rotate(-90 100 100)" filter="url(#mes-glow)"/>' : '') +
    (rojo > gap ? '<circle cx="100" cy="100" r="' + R + '" fill="none" style="stroke:var(--out)" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + (rojo - gap).toFixed(2) + ' ' + C.toFixed(2) + '" stroke-dashoffset="' + (-verde).toFixed(2) + '" transform="rotate(-90 100 100)" filter="url(#mes-glow)"/>' : '') + '</svg>';
}
function mesCard(p){
  const d = mesDatos(p), today = iso(new Date()), isCurrent = today >= p.s && today <= p.e, N = daysIn(p), ti = todayIdx(p), budget = expenseBudgetTotal(p);
  const bexp = budget > 0 ? dailyExp(p, true).reduce((a, v) => a + v, 0) : d.exp;
  /* qué mide el arco: la parte de lo que entró que ya salió; sin ingresos, la parte del presupuesto que ya se gastó */
  const modo = d.inc > 0 ? 'ingresos' : budget > 0 ? 'presupuesto' : null;
  const usado = modo === 'ingresos' ? d.exp / d.inc : modo === 'presupuesto' ? bexp / budget : 0, pct = Math.round(usado * 100);
  const est = !modo ? ['', ''] : pct <= 60 ? ['ok', 'Equilibrado'] : pct <= 85 ? ['alto', 'Alto'] : pct <= 100 ? ['mucho', 'Muy alto'] : ['mucho', 'Te pasaste'];
  let h = '<section class="card mes ' + est[0] + '"><div class="card-h"><span class="label">Cómo va el mes · solo tu plata</span><span class="pill">' + (isCurrent ? 'Día ' + (ti + 1) + ' de ' + N : 'Cerrado') + '</span></div>';
  if (modo) { const sobra = pct > 100, big = sobra ? pct - 100 : 100 - pct, de = modo === 'ingresos' ? 'lo que entró' : 'el presupuesto';
    h += '<div class="mes-g">' + mesAnillo(usado) + '<div class="gv"><span class="cap">' + (sobra ? 'Te pasaste' : 'Te queda') + '</span><span class="pct num">' + big + '%</span><span class="cap">' + (sobra ? 'por encima de ' + de : 'de ' + de) + '</span><span class="est">' + est[1] + '</span></div></div>'; }
  else h += '<p class="insight" style="margin:0">Cuando registres ingresos, aquí verás qué parte ya salió y qué parte te queda.</p>';
  /* qué quiere decir la etiqueta del arco, con datos: cuánto llevas gastado y cómo va frente a los días del mes */
  if (modo) { const de = modo === 'ingresos' ? 'lo que entró' : 'tu presupuesto', diasPct = isCurrent ? Math.round((ti + 1) / N * 100) : 100;
    const regla = pct <= 60 ? 'Hasta 60% gastado es equilibrado.' : pct <= 85 ? 'Entre 60% y 85% gastado es alto: te queda poco margen.' : pct <= 100 ? 'Más de 85% gastado es muy alto.' : '';
    const ritmo = isCurrent && pct <= 100 ? (pct > diasPct + 5 ? ' Vas más rápido que el mes: llevas el ' + diasPct + '% de los días.' : pct < diasPct - 5 ? ' Vas más lento que el mes: llevas el ' + diasPct + '% de los días.' : ' Vas al ritmo del mes.') : '';
    h += '<p class="mes-exp">' + (pct > 100 ? 'Gastaste ' + money(bexp - (modo === 'ingresos' ? d.inc : budget)) + ' más de ' + de + '; ese faltante salió de lo que ya tenías.' : 'Ya gastaste el <b>' + pct + '%</b> de ' + de + '. ' + regla + ritmo) + '</p>'; }
  /* lo tuyo del periodo en filas, como el resumen de la referencia: Entró, Salió y Queda, cada uno con su % */
  const pS = pctDe(d.exp, d.inc), pQ = d.inc > 0 ? Math.max(0, 100 - pS) : 0;
  const fila = (lbl, val, cls, extra) => '<div class="kv"><span>' + lbl + '</span><b class="num ' + (cls || '') + '">' + val + (extra ? '<small>' + extra + '</small>' : '') + '</b></div>';
  h += '<div class="kvs">' + fila('Entró', money(d.inc)) + fila('<i style="background:var(--out)"></i>Salió', money(d.exp), '', d.inc > 0 ? pS + '%' : '') +
    fila('<i style="background:var(--in)"></i>' + (d.queda < 0 ? 'Faltó' : 'Queda'), (d.queda < 0 ? '−' : '') + money(Math.abs(d.queda)), d.queda < 0 ? 'neg' : 'pos', d.inc > 0 && d.queda >= 0 ? pQ + '%' : '');
  /* lo que queda para gastar según tu plan, con lo que falta por pagar de fijos */
  if (budget > 0 && isCurrent) {
    const pl = planFor(p), R = pl ? planReal(pl, p) : null, left = pl ? planQueda(pl, p, R) : budget - bexp, daysLeft = N - ti;
    const fx = !pl ? [] : pl.items.filter(i => isFijo(i) && !fijoPaid(R.r[i.id] || 0, itemBudget(pl, i, p))).map(i => ({ i, f:Math.max(0, itemBudget(pl, i, p) - (R.r[i.id] || 0)) })).filter(x => x.f > 0);
    const fijoLeft = fx.reduce((a, x) => a + x.f, 0);
    h += fila('Te queda para gastar', (left < 0 ? '−' : '') + money(Math.abs(left)), left < 0 ? 'neg' : 'pos', daysLeft + (daysLeft === 1 ? ' día' : ' días') + ' al cierre') +
      (fijoLeft > 0 ? '<p class="note" style="padding:0;margin:0">Incluye ' + money(fijoLeft) + ' de pagos fijos por hacer (' + esc(fx.map(x => x.i.name).join(', ')) + ').</p>' : '') +
      (R && (R.out > 0 || R.fromSaved > 0) ? '<p class="note" style="padding:0;margin:0">' + (R.out > 0 ? 'Fuera del plan: <b class="warn">' + money(R.out) + '</b>' : '') + (R.out > 0 && R.fromSaved > 0 ? ' · ' : '') + (R.fromSaved > 0 ? 'pagado con tus ahorros: ' + money(R.fromSaved) : '') + '</p>' : '');
  }
  if (d.deOtros > 0) h += fila('De otras personas <button class="lnk" data-go="personas">ver</button>', money(d.deOtros), 'muted', 'no cuenta');
  h += '</div>';
  return h + accesos() + '<button class="foot" type="button" data-go="analisis">Ver el análisis completo<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></section>';
}
