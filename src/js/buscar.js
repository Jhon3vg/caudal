/* Buscar movimientos en toda la historia: por periodo, categoría, persona, cuenta, tipo o lo que diga el comentario.
   Todo se combina: por ejemplo Transporte en noviembre. Los filtros siempre están a la vista y el resultado se puede
   ver por fecha o juntar por periodo, categoría, persona o comentario, con lo que suma cada grupo. Solo lee.
   BQ = { q, tipo, per:''|número (0 es el actual, -1 el anterior…)|'fechas', desde, hasta, cat, persona, cuenta, ver, lim } */
let BQ = null;
const BQ_VER = [['fecha','Fecha'],['periodo','Periodo'],['cat','Categoría'],['nota','Comentario'],['persona','Persona']];
const bqTexto = t => {
  const c = cat(t.categoryId), pc = c ? parentOf(c) : null;
  return normP([t.note, t.persona, t.de, c && c.name, pc && pc.name, accShort(t.accountId), t.toAccountId ? accShort(t.toAccountId) : '', TIPOS[t.type] ? TIPOS[t.type].nombre : ''].filter(Boolean).join(' '));
};
/* los periodos desde el primer movimiento hasta el actual (o el que se está mirando), del más nuevo al más viejo */
function bqPeriodos(){
  const ini = S.transactions.reduce((m, t) => t.date < m ? t.date : m, iso(new Date())), out = [];
  for (let o = Math.max(0, ui.offset); o > -240; o--) { const p = period(o); out.push({ o, p }); if (p.s <= ini && o <= Math.min(0, ui.offset)) break; }
  return out;
}
/* de qué fecha a qué fecha se busca; null si es en todos */
function bqRango(){
  if (BQ.per === '') return null;
  if (BQ.per !== 'fechas') { const p = period(+BQ.per); return { s:p.s, e:p.e }; }
  const s = BQ.desde || '0000', e = BQ.hasta || '9999'; return s <= e ? { s, e } : { s:e, e:s };
}
function bqResultados(){
  const q = normP(BQ.q), palabras = q.split(' ').filter(Boolean), num = q.replace(/[.$\s]/g, ''), r = bqRango();
  const bols = BQ.cuenta ? [BQ.cuenta, ...S.accounts.filter(a => a.parentAcc === BQ.cuenta).map(a => a.id)] : null;
  return S.transactions.filter(t => {
    if (hiddenTx(t) || (r && !inP(t, r)) || (BQ.tipo && t.type !== BQ.tipo)) return false;
    if (BQ.cat && (BQ.cat === '_' ? !!parentOf(cat(t.categoryId)) || t.type === 'transferencia' || t.type === 'ajuste' : t.categoryId !== BQ.cat && catParentOf(t.categoryId) !== BQ.cat)) return false;
    if (BQ.persona && normP(t.persona) !== BQ.persona && normP(t.de) !== BQ.persona) return false;
    if (bols && !bols.includes(t.accountId) && !bols.includes(t.toAccountId)) return false;
    if (!palabras.length) return true;
    const x = bqTexto(t); return palabras.every(w => x.includes(w)) || (/^\d{3,}$/.test(num) && String(t.amount).includes(num));
  }).sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
}
/* al escribir: las personas y categorías que se llaman así, para fijarlas con un toque */
function bqSugerencias(){
  const q = normP(BQ.q); if (q.length < 2) return [];
  const out = [];
  if (!BQ.cat) for (const c of S.categories.filter(c => !c.hidden && !c.parentId)) if (normP(c.name).includes(q)) out.push({ k:'cat', v:c.id, txt:(c.emoji ? c.emoji + ' ' : '') + c.name });
  if (!BQ.persona) for (const p of personasLista()) if (p.key !== '_' && p.key.includes(q)) out.push({ k:'persona', v:p.key, txt:p.nombre });
  return out.slice(0, 3);
}
const bqHayFiltro = () => !!(BQ.q.trim() || BQ.tipo || BQ.per !== '' || BQ.cat || BQ.persona || BQ.cuenta);
function buscarSheet(ini){
  BQ = { q:'', tipo:'', per:'', desde:'', hasta:'', cat:'', persona:'', cuenta:'', ver:'fecha', lim:60, ...(ini || {}) };
  openSheet('<div class="sheet-h"><b id="sheet-title">Buscar movimientos</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form bq"></div>', 'movs');
  bqDibujar();
}
/* el formulario completo (al abrir y al limpiar); al escribir solo se repinta el resultado, para no perder el teclado */
function bqDibujar(){
  const box = $('#sheet .bq'); if (!box) return;
  const op = (v, t, sel) => '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + esc(t) + '</option>';
  const sel = (id, l, opts) => '<label class="bqf"><span class="label">' + l + '</span><select class="inp" data-bqsel="' + id + '">' + opts + '</select></label>';
  const pers = bqPeriodos().map(({ o, p }) => op(o, (o === 0 ? 'Este periodo' : o === -1 ? 'El anterior' : pLabel(p)) + (o === 0 || o === -1 ? ' (' + pLabel(p) + ')' : ''), BQ.per)).join('');
  const cats = k => S.categories.filter(c => c.type === k && !c.parentId && (!c.hidden || c.id === BQ.cat)).sort((a, b) => (a.order || 0) - (b.order || 0)).map(c => op(c.id, (c.emoji ? c.emoji + ' ' : '') + c.name, BQ.cat)).join('');
  box.innerHTML = '<label class="bqq"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="bq-q" type="search" autocomplete="off" placeholder="Comentario, nombre o valor" aria-label="Buscar" value="' + esc(BQ.q) + '"></label>' +
    '<div class="pills tipos">' + [['','Todo'],['ingreso','Ingresos'],['gasto','Gastos'],['transferencia','Transferencias']].map(([k, l]) => '<button type="button" class="pill" data-bqtipo="' + k + '" aria-pressed="' + (BQ.tipo === k) + '">' + l + '</button>').join('') + '</div>' +
    '<div class="bqs">' + sel('per', 'Periodo', op('', 'Todos', BQ.per) + pers + op('fechas', 'Elegir fechas…', BQ.per)) +
    sel('cat', 'Categoría', op('', 'Todas', BQ.cat) + (BQ.cat === '_' ? op('_', 'Sin categoría', '_') : '') + '<optgroup label="Gastos">' + cats('gasto') + '</optgroup><optgroup label="Ingresos">' + cats('ingreso') + '</optgroup>') +
    sel('persona', 'Persona', op('', 'Todas', BQ.persona) + personasLista().filter(p => p.key !== '_').map(p => op(p.key, p.nombre, BQ.persona)).join('')) +
    sel('cuenta', 'Cuenta', op('', 'Todas', BQ.cuenta) + S.accounts.filter(a => !esDeuda(a) && (!a.hidden || a.id === BQ.cuenta)).map(a => op(a.id, accShort(a.id), BQ.cuenta)).join('')) + '</div>' +
    '<div class="two" id="bq-fechas"' + (BQ.per === 'fechas' ? '' : ' hidden') + '><label class="bqf"><span class="label">Desde</span><input class="inp" type="date" data-bqsel="desde" value="' + esc(BQ.desde) + '"></label><label class="bqf"><span class="label">Hasta</span><input class="inp" type="date" data-bqsel="hasta" value="' + esc(BQ.hasta) + '"></label></div>' +
    '<div id="bq-res"></div>';
  bqPintar();
}
/* lo que suma una lista: gastos en rojo, ingresos en blanco y transferencias en gris, solo lo que haya */
function bqSuma(l){
  const s = k => l.reduce((a, t) => a + (t.type === k ? t.amount : 0), 0);
  return [['ingreso', 'pos', 'Ingresos', '+'], ['gasto', 'gas', 'Gastos', '−'], ['transferencia', 'mov', 'Transferencias', '']].map(([k, c, n, g]) => ({ c, n, g, v:s(k) })).filter(x => x.v);
}
function bqGrupos(l){
  const g = new Map(), pers = BQ.ver === 'periodo' ? bqPeriodos() : [];
  const claves = { periodo:t => { const x = pers.find(x => inP(t, x.p)); return x ? [x.p.s, (x.o === 0 ? 'Este periodo · ' : '') + pLabel(x.p)] : ['9', 'Más adelante']; },
    cat:t => { const c = parentOf(cat(t.categoryId)); return c ? [c.id, (c.emoji ? c.emoji + ' ' : '') + c.name] : t.type === 'transferencia' ? ['_t', 'Transferencias'] : t.type === 'ajuste' ? ['_a', 'Ajustes'] : ['_', 'Sin categoría']; },
    persona:t => { const n = t.persona || t.de; return n ? [normP(n), n.trim()] : ['_', 'Sin persona']; },
    nota:t => t.note ? [normP(t.note), t.note.trim()] : ['_', 'Sin comentario'] }[BQ.ver];
  for (const t of l) { const [k, n] = claves(t), x = g.get(k) || { k, n, l:[], v:0 }; x.l.push(t); x.v += t.amount; g.set(k, x); }
  return [...g.values()].sort((a, b) => BQ.ver === 'periodo' ? b.k.localeCompare(a.k) : b.v - a.v);
}
function bqLista(l){
  let ult = '', h = '';
  for (const t of l) { if (t.date !== ult) { const d = parseISO(t.date); h += '<div class="bq-d">' + DIAL[d.getDay()].slice(0, 3) + ' ' + fmtShort(d) + ' ' + d.getFullYear() + '</div>'; ult = t.date; } h += txRow(t); }
  return h;
}
function bqPintar(){
  const box = $('#bq-res'); if (!box || !BQ) return;
  document.querySelectorAll('.bq [data-bqsel]').forEach(s => s.classList.toggle('on', !!s.value));
  document.querySelectorAll('.bq [data-bqtipo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.bqtipo === BQ.tipo));
  const fe = $('#bq-fechas'); if (fe) fe.hidden = BQ.per !== 'fechas';
  const l = bqResultados(), sug = BQ.sug = bqSugerencias(), suma = bqSuma(l);
  let h = sug.length ? '<div class="chips">' + sug.map((x, i) => '<button type="button" class="chip" data-bqs="' + i + '">Solo ' + esc(x.txt) + '</button>').join('') + '</div>' : '';
  h += '<section class="card bqr"><div class="card-h"><h2>' + plural(l.length, 'movimiento', 'movimientos') + '</h2>' + (bqHayFiltro() ? '<button type="button" class="pill" data-bqx>Limpiar</button>' : '') + '</div>' +
    (suma.length ? '<div>' + suma.map(x => dato(x.n, x.g + money(x.v), x.c)).join('') + '</div>' : '') + '</section>';
  if (!l.length) h += '<div class="empty">Nada coincide. Prueba con otro periodo o quita un filtro.</div>';
  else {
    h += '<div class="field"><span class="label">Ver por</span><div class="pills bqv">' + BQ_VER.map(([k, n]) => '<button type="button" class="pill" data-bqver="' + k + '" aria-pressed="' + (BQ.ver === k) + '">' + n + '</button>').join('') + '</div></div>';
    if (BQ.ver === 'fecha') h += '<div>' + bqLista(l.slice(0, BQ.lim)) + '</div>' + (l.length > BQ.lim ? '<button type="button" class="btn ghost block" data-bqmas>Ver más (' + (l.length - BQ.lim) + ')</button>' : '');
    else { BQ.gr = bqGrupos(l); h += '<div class="bqg">' + BQ.gr.slice(0, BQ.lim).map((g, i) => '<details data-bqgr="' + i + '"><summary><span class="t"><b>' + esc(g.n) + '</b><small>' + plural(g.l.length, 'movimiento', 'movimientos') + '</small></span><span class="v">' + bqSuma(g.l).map(x => '<b class="num ' + x.c + '">' + x.g + money(x.v) + '</b>').join('') + '</span></summary></details>').join('') + '</div>' + (BQ.gr.length > BQ.lim ? '<button type="button" class="btn ghost block" data-bqmas>Ver más (' + (BQ.gr.length - BQ.lim) + ')</button>' : ''); }
  }
  box.innerHTML = h;
}
/* los movimientos de un grupo se dibujan al abrirlo */
document.addEventListener('toggle', e => { const d = e.target; if (!BQ || !BQ.gr || !d.dataset || d.dataset.bqgr === undefined || !d.open || d.children.length > 1) return;
  const g = BQ.gr[+d.dataset.bqgr]; if (g) d.insertAdjacentHTML('beforeend', '<div>' + bqLista(g.l) + '</div>'); }, true);
document.addEventListener('input', e => { if (e.target.id === 'bq-q' && BQ) { BQ.q = e.target.value; BQ.lim = 60; bqPintar(); } });
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.bqsel; if (!k || !BQ) return; BQ[k] = e.target.value; BQ.lim = 60; bqPintar(); });
document.addEventListener('click', e => {
  const el = e.target.closest('[data-buscar],[data-bqs],[data-bqx],[data-bqmas],[data-bqtipo],[data-bqver]'); if (!el) return;
  e.stopPropagation(); const d = el.dataset;
  if (d.buscar !== undefined) { /* vacío, "persona:clave", "tipo:gasto" y "cat:id" (en el periodo que se está mirando) o "catper:id" (todos, juntos por periodo) */
    const i = d.buscar.indexOf(':'), k = d.buscar.slice(0, i), v = d.buscar.slice(i + 1);
    if (d.foco) setTimeout(() => { const q = $('#bq-q'); if (q) q.focus(); }, 280);
    return buscarSheet(i < 1 ? null : k === 'persona' ? { persona:v } : k === 'catper' ? { cat:v, ver:'periodo' } : { [k]:v, per:ui.offset }); }
  if (!BQ) return;
  if (d.bqs !== undefined) { const s = BQ.sug[+d.bqs]; if (!s) return; BQ[s.k] = s.v; BQ.q = ''; return bqDibujar(); }
  if (d.bqx !== undefined) { const ver = BQ.ver; Object.assign(BQ, { q:'', tipo:'', per:'', desde:'', hasta:'', cat:'', persona:'', cuenta:'', ver, lim:60 }); return bqDibujar(); }
  if (d.bqtipo !== undefined) { BQ.tipo = d.bqtipo; BQ.lim = 60; return bqPintar(); }
  if (d.bqver) { BQ.ver = d.bqver; BQ.lim = 60; return bqPintar(); }
  if (d.bqmas !== undefined) { BQ.lim += 100; return bqPintar(); }
}, true);
