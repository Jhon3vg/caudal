/* Cómo va el mes: un solo bloque en Inicio que junta lo que entró, lo que salió y lo que quedó.
   El anillo enciende en lima lo que te queda de lo que entró (ámbar si es alto, naranja si es muy alto); al lado las tres
   cifras, debajo la barra salió / queda y una frase que dice qué significa la etiqueta.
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
/* anillo con brillo, como los módulos de la referencia: la parte encendida es lo que te queda (used es la parte gastada, 0 a 1);
   el resto del anillo queda apagado. Lleva rayitas cada 10 % para leerlo de un vistazo */
function mesArco(used){
  const f = Math.max(0, Math.min(1, used)), R = 50, C = 2 * Math.PI * R, on = used > 1 ? C : (1 - f) * C; /* si te pasaste, todo el anillo en el color de alerta */
  let ticks = ''; for (let k = 0; k < 20; k++) { const a = k / 20 * 2 * Math.PI - Math.PI / 2; ticks += '<line x1="' + (60 + 40 * Math.cos(a)).toFixed(1) + '" y1="' + (60 + 40 * Math.sin(a)).toFixed(1) + '" x2="' + (60 + 37 * Math.cos(a)).toFixed(1) + '" y2="' + (60 + 37 * Math.sin(a)).toFixed(1) + '" stroke="' + PAL.velo(.12) + '" stroke-width="1.2"/>'; }
  return '<svg viewBox="0 0 120 120" aria-hidden="true"><defs><filter id="mes-glow" filterUnits="userSpaceOnUse" x="-20" y="-20" width="160" height="160"><feGaussianBlur stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
    ticks + '<circle cx="60" cy="60" r="' + R + '" fill="none" style="stroke:var(--track)" stroke-width="9"/>' +
    (on > .5 ? '<circle cx="60" cy="60" r="' + R + '" fill="none" style="stroke:var(--gc)" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + on.toFixed(2) + ' ' + C.toFixed(2) + '" transform="rotate(-90 60 60)" filter="url(#mes-glow)"/>' : '') + '</svg>';
}
function mesCard(p){
  const d = mesDatos(p), today = iso(new Date()), isCurrent = today >= p.s && today <= p.e, N = daysIn(p), ti = todayIdx(p), budget = expenseBudgetTotal(p);
  const bexp = budget > 0 ? dailyExp(p, true).reduce((a, v) => a + v, 0) : d.exp;
  /* qué mide el arco: la parte de lo que entró que ya salió; sin ingresos, la parte del presupuesto que ya se gastó */
  const modo = d.inc > 0 ? 'ingresos' : budget > 0 ? 'presupuesto' : null;
  const usado = modo === 'ingresos' ? d.exp / d.inc : modo === 'presupuesto' ? bexp / budget : 0, pct = Math.round(usado * 100);
  const est = !modo ? ['', ''] : pct <= 60 ? ['ok', 'Equilibrado'] : pct <= 85 ? ['alto', 'Alto'] : pct <= 100 ? ['mucho', 'Muy alto'] : ['mucho', 'Te pasaste'];
  let h = '<section class="card hero mes ' + est[0] + '"><div class="card-h"><span class="label">Cómo va el mes · solo tu plata</span><span class="pill">' + (isCurrent ? 'Día ' + (ti + 1) + ' de ' + N : 'Cerrado') + '</span></div>';
  /* arriba: el anillo con lo que queda y, al lado, lo que entró, salió y queda en cifras grandes */
  const pS = pctDe(d.exp, d.inc), pQ = d.inc > 0 ? Math.max(0, 100 - pS) : 0;
  let anillo = '';
  if (modo) { const sobra = pct > 100, big = sobra ? pct - 100 : 100 - pct, de = modo === 'ingresos' ? 'lo que entró' : 'el presupuesto';
    anillo = '<div class="mes-g">' + mesArco(usado) + '<div class="gv"><span class="pct num">' + big + '%</span><span class="cap">' + (sobra ? 'por encima de ' + de : 'de ' + de + ' te queda') + '</span><span class="est">' + est[1] + '</span></div></div>'; }
  h += '<div class="mes-top"' + (modo ? '' : ' style="grid-template-columns:1fr"') + '>' + anillo + '<div class="mes-nums">' +
    '<div><span>Entró</span><b class="num">' + money(d.inc) + '</b></div>' +
    '<div><span>Salió' + (d.inc > 0 ? ' · ' + pS + '%' : '') + '</span><b class="num">' + money(d.exp) + '</b></div>' +
    '<div><span>' + (d.queda < 0 ? 'Faltó' : 'Queda') + (d.inc > 0 && d.queda >= 0 ? ' · ' + pQ + '%' : '') + '</span><b class="num ' + (d.queda < 0 ? 'neg' : 'lima') + '">' + (d.queda < 0 ? '−' : '') + money(Math.abs(d.queda)) + '</b></div></div></div>';
  if (d.inc > 0) h += '<div class="flowbar mes-bar" role="img" aria-label="Salió ' + pS + '%, queda ' + pQ + '%">' + (pS ? '<i style="flex:' + Math.min(100, pS) + ';background:var(--brand-lo)"></i>' : '') + (pQ ? '<i style="flex:' + pQ + ';background:var(--gc);box-shadow:0 0 10px -1px var(--gcg)"></i>' : '') + '</div>';
  if (!modo) h += '<p class="insight" style="margin:0">Cuando registres ingresos, aquí verás qué parte ya salió y qué parte te queda.</p>';
  /* qué quiere decir la etiqueta del arco, con datos: cuánto llevas gastado y cómo va frente a los días del mes */
  if (modo) { const de = modo === 'ingresos' ? 'lo que entró' : 'tu presupuesto', diasPct = isCurrent ? Math.round((ti + 1) / N * 100) : 100;
    const regla = pct <= 60 ? 'Hasta 60% gastado es equilibrado.' : pct <= 85 ? 'Entre 60% y 85% gastado es alto: te queda poco margen.' : pct <= 100 ? 'Más de 85% gastado es muy alto.' : '';
    const ritmo = isCurrent && pct <= 100 ? (pct > diasPct + 5 ? ' Vas más rápido que el mes: llevas el ' + diasPct + '% de los días.' : pct < diasPct - 5 ? ' Vas más lento que el mes: llevas el ' + diasPct + '% de los días.' : ' Vas al ritmo del mes.') : '';
    h += '<p class="mes-exp">' + (pct > 100 ? 'Gastaste ' + money(bexp - (modo === 'ingresos' ? d.inc : budget)) + ' más de ' + de + '; ese faltante salió de lo que ya tenías.' : 'Ya gastaste el <b>' + pct + '%</b> de ' + de + '. ' + regla + ritmo) + '</p>'; }
  /* lo que queda para gastar según tu plan, con lo que falta por pagar de fijos */
  if (budget > 0 && isCurrent) {
    const pl = planFor(p), R = pl ? planReal(pl, p) : null, left = pl ? planQueda(pl, p, R) : budget - bexp, daysLeft = N - ti;
    const fx = !pl ? [] : pl.items.filter(i => isFijo(i) && !fijoPaid(R.r[i.id] || 0, itemBudget(pl, i, p))).map(i => ({ i, f:Math.max(0, itemBudget(pl, i, p) - (R.r[i.id] || 0)) })).filter(x => x.f > 0);
    const fijoLeft = fx.reduce((a, x) => a + x.f, 0);
    h += '<div class="mes-queda"><span>Te queda para gastar</span><b class="num' + (left < 0 ? ' neg' : '') + '">' + (left < 0 ? '−' : '') + money(Math.abs(left)) + '</b><small>' + daysLeft + (daysLeft === 1 ? ' día' : ' días') + ' para el cierre</small></div>' +
      (fijoLeft > 0 ? '<p class="note" style="padding:0;margin:0">Incluye ' + money(fijoLeft) + ' de pagos fijos por hacer (' + esc(fx.map(x => x.i.name).join(', ')) + ').</p>' : '') +
      (R && (R.out > 0 || R.fromSaved > 0) ? '<p class="note" style="padding:0;margin:0">' + (R.out > 0 ? 'Fuera del plan: <b class="warn">' + money(R.out) + '</b>' : '') + (R.out > 0 && R.fromSaved > 0 ? ' · ' : '') + (R.fromSaved > 0 ? 'pagado con tus ahorros: ' + money(R.fromSaved) : '') + '</p>' : '');
  }
  if (d.deOtros > 0) h += '<p class="note mes-otros" style="padding:0;margin:0"><b>' + money(d.deOtros) + '</b> en tus cuentas son de otras personas: no cuentan en nada de lo de arriba: aquí solo se mide lo tuyo. <button class="lnk" data-go="personas">Ver personas</button></p>';
  return h + accesos() + '</section>';
}
