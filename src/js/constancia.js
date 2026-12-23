/* Constancia: qué tan seguido registras, como el panel de la referencia.
   Racha actual (días seguidos con algo registrado, hasta hoy o ayer), mejor racha, un mapa de las últimas 16 semanas
   (más movimientos ese día, más encendido el cuadrito) y el % de días con registro del periodo actual y del mejor periodo.
   Cuenta los movimientos visibles por su fecha; no cuenta lo oculto ni los traslados pendientes. Solo lee: no guarda nada. */
const ICO_FUEGO = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.6-7.9.4 1.6 1.2 2.7 2.3 3.3.2-2.9 1.6-5.4 3.8-7.2-.2 2.8.9 4.6 2.3 6.4 1.2 1.6 1.9 3.2 1.9 5.2C19.4 18.4 16.2 21 12 21z"/><path d="M12 21c-1.6 0-2.8-1.2-2.8-2.8 0-1.7 1.4-2.6 1.9-4 .6.8 1.1 1.2 1.8 1.4.1-1 .5-1.8 1.1-2.4.6 1.2 1.4 2.1 1.4 3.6 0 2.4-1.5 4.2-3.4 4.2z"/></svg>';
const ICO_COPA = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/></svg>';
function constanciaDias(){
  const m = new Map();
  for (const t of S.transactions) { if (hiddenTx(t) || (t.pending && t.type === 'transferencia')) continue; m.set(t.date, (m.get(t.date) || 0) + 1); }
  return m;
}
const masDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
/* % de días con registro en un periodo, hasta hoy si está en curso */
function constanciaPct(p, dias){
  const n = todayIdx(p) + 1; if (n <= 0) return null;
  let k = 0; for (let i = 0; i < n; i++) if (dias.has(iso(masDias(p.start, i)))) k++;
  return Math.round(k / n * 100);
}
function constanciaCard(){
  if (S.demo || !S.transactions.length) return '';
  const dias = constanciaDias(), hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  /* racha actual: si hoy aún no registras, sigue viva desde ayer */
  let racha = 0, d = dias.has(iso(hoy)) ? hoy : masDias(hoy, -1);
  while (dias.has(iso(d))) { racha++; d = masDias(d, -1); }
  let mejor = 0, run = 0, prev = null;
  for (const f of [...dias.keys()].filter(f => f <= iso(hoy)).sort()) { const t = parseISO(f); run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; mejor = Math.max(mejor, run); prev = t; }
  /* mapa: 16 semanas de lunes a domingo, la última es la actual */
  const SEM = 16, lunes = masDias(hoy, -((hoy.getDay() + 6) % 7) - (SEM - 1) * 7);
  let celdas = '', meses = '', mesAnt = -1;
  for (let w = 0; w < SEM; w++) {
    const d0 = masDias(lunes, w * 7);
    if (d0.getMonth() !== mesAnt) { if (w < SEM - 1) meses += '<span style="left:' + (w / SEM * 100).toFixed(2) + '%">' + MES[d0.getMonth()] + '</span>'; mesAnt = d0.getMonth(); }
    for (let r = 0; r < 7; r++) { const x = masDias(d0, r), n = dias.get(iso(x)) || 0;
      celdas += x > hoy ? '<i class="fut"></i>' : '<i' + (n ? ' class="l' + (n >= 5 ? 4 : n >= 3 ? 3 : n === 2 ? 2 : 1) + '"' : '') + ' title="' + esc(longDate(x)) + ': ' + plural(n, 'movimiento', 'movimientos') + '"></i>'; }
  }
  const pAct = constanciaPct(period(0), dias);
  let pMejor = null; for (let o = -1; o >= -6; o--) { const v = constanciaPct(period(o), dias); if (v !== null && (pMejor === null || v > pMejor)) pMejor = v; }
  if (pAct !== null && (pMejor === null || pAct > pMejor)) pMejor = pAct;
  return '<section class="card constancia"><div class="card-h"><h2>Constancia</h2><span class="aside">días con registro</span></div>' +
    '<div class="racha"><div><span class="label">Racha actual</span><div class="racha-v"><b class="num">' + racha + '</b>' + ICO_FUEGO + '</div><span class="racha-u">' + (racha === 1 ? 'día' : 'días') + '</span></div>' +
      '<div><span class="label">Mejor racha</span><div class="racha-b">' + ICO_COPA + '<b class="num">' + mejor + '</b><small>' + (mejor === 1 ? 'día' : 'días') + '</small></div></div></div>' +
    '<div class="const"><div><div class="heat-m">' + meses + '</div><div class="heat"><div class="heat-d">' + ['L', '', 'M', '', 'V', '', 'D'].map(x => '<span>' + x + '</span>').join('') + '</div><div class="heat-g" role="img" aria-label="Días con registro de las últimas ' + SEM + ' semanas">' + celdas + '</div></div></div>' +
      '<div class="const-s"><span>Este mes</span><b class="num">' + (pAct === null ? '–' : pAct + '%') + '</b><span>Mejor mes</span><b class="num sm">' + (pMejor === null ? '–' : pMejor + '%') + '</b></div></div>' +
    '<p class="note">' + (racha ? 'Llevas ' + plural(racha, 'día seguido', 'días seguidos') + ' registrando. ' : 'Registra algo hoy para empezar una racha. ') + 'Anotar todos los días hace que tus cuentas cuadren con el banco.</p></section>';
}
