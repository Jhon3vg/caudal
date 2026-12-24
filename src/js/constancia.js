/* Constancia: qué tan seguido registras. Vive en Análisis, dentro de "Cuándo gastas": racha de días seguidos
   con algo registrado (hasta hoy o ayer), la mejor racha y el % de días con registro del periodo.
   Cuenta los movimientos visibles por su fecha; no cuenta lo oculto ni los traslados pendientes. Solo lee: no guarda nada. */
function constanciaDias(){
  const m = new Map();
  for (const t of S.transactions) { if (hiddenTx(t) || (t.pending && t.type === 'transferencia')) continue; m.set(t.date, (m.get(t.date) || 0) + 1); }
  return m;
}
const masDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function constanciaPct(p, dias){
  const hoy = iso(new Date()); if (p.s > hoy) return null;
  let total = 0, con = 0;
  for (let d = new Date(p.start); iso(d) <= p.e && iso(d) <= hoy; d = masDias(d, 1)) { total++; if (dias.has(iso(d))) con++; }
  return total ? Math.round(con / total * 100) : null;
}
function constanciaResumen(p){
  if (S.demo || !S.transactions.length) return '';
  const dias = constanciaDias(), hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  /* racha actual: si hoy aún no registras, sigue viva desde ayer */
  let racha = 0, d = dias.has(iso(hoy)) ? hoy : masDias(hoy, -1);
  while (dias.has(iso(d))) { racha++; d = masDias(d, -1); }
  let mejor = 0, run = 0, prev = null;
  for (const f of [...dias.keys()].filter(f => f <= iso(hoy)).sort()) { const t = parseISO(f); run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; mejor = Math.max(mejor, run); prev = t; }
  const pct = constanciaPct(p, dias);
  const dato = (v, n) => '<div><b class="num">' + v + '</b><span>' + n + '</span></div>';
  return '<div class="racha">' + dato(racha, 'Racha de días') + dato(mejor, 'Mejor racha') + dato(pct === null ? '–' : pct + '%', 'Días anotados') + '</div>';
}
