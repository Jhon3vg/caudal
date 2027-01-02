/* ---------- Marcas: lo que la persona ya vio, quitó o mandó al final ----------
   Lo que se decide en Pendientes y en Para hoy vale en todos los equipos (pedido de Yeferson, 1 ene): mandar algo al final (fin:), terminar el
   cierre del periodo (cierre:), quitar un aviso de Para hoy, dejar los intereses para mañana (int.luego) y la última captura para cuadrar (foto).
   Cada marca es una fila de la bandeja (S.inbox, src.kind 'marca') con id fijo: viaja como los movimientos, fila por fila, también si se hizo
   sin internet, y llega sola al otro equipo. No cambia la base ni toca saldos. Antes iban en ia_notas, que no avisa al otro equipo. */
const esMarca = x => !!(x && x.src && x.src.kind === 'marca');
const marca = k => { const x = (S.inbox || []).find(y => y.rowId === 'mk-' + k && esMarca(y)); return x ? x.src.v : ''; };
const marcaFila = (k, v) => ({ id:'mk-' + k + '#0', rowId:'mk-' + k, raw:'', src:{ kind:'marca', k, v, date:iso(new Date(v.length > 10 ? v : v + 'T12:00')) }, at:Date.now(), item:{} });
/* de paso olvida lo que ya no sirve: los "al final" de otros días y lo de hace más de 60 días */
const marcaVieja = x => x.src.k.startsWith('fin:') ? x.src.date !== iso(new Date()) : daysAgo(x.src.date) >= 60;
function marcar(ks, v){
  const nuevas = ks.map(k => marcaFila(k, v || iso(new Date()))), ids = new Set(nuevas.map(x => x.rowId));
  S.inbox = (S.inbox || []).filter(x => !ids.has(x.rowId) && !(esMarca(x) && marcaVieja(x))).concat(nuevas); save();
}
/* lo que este equipo había marcado con versiones anteriores pasa una sola vez */
function marcasDeAntes(){
  if (S.demo) return; const off = (JSON.parse(lsGet('hoyoff') || '{}') || {}).off || {}, foto = lsGet('foto'), hoy = iso(new Date());
  const l = Object.entries(off).filter(([k]) => !k.startsWith('fin:')).map(([k, v]) => [k, typeof v === 'string' ? v : hoy]).concat(foto ? [['foto', foto]] : []).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(v) && daysAgo(v) < 60 && !marca(k));
  for (const [k, v] of l) marcar([k], v); lsSet('hoyoff', ''); lsSet('foto', ''); if (l.length) render();
}
setTimeout(() => { try { marcasDeAntes(); } catch (e) { console.warn('marcas', e); } }, 4000);
