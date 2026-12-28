/* Notas habituales: al registrar, Caudal propone las notas que más usas (del mismo tipo y, si ya elegiste,
   de la misma categoría o con la misma persona), y filtra mientras escribes. Al guardar, una nota que ya existe
   escrita de otra forma ("pago mamá", "Pago Mamá") queda escrita como la usas más, así todo queda unificado. */
const notaClave = s => normP(s).replace(/[^\p{L}\p{N} ]/gu, '').trim();
/* notas usadas: clave → { txt (la forma más usada), n, ult } */
function notasUsadas(filtro){
  const m = new Map();
  for (const t of S.transactions) {
    const n = (t.note || '').trim(); if (!n || n.length > 60 || (filtro && !filtro(t))) continue;
    const k = notaClave(n); if (!k) continue;
    const x = m.get(k) || { formas:new Map(), n:0, ult:'' }; x.n++; x.formas.set(n, (x.formas.get(n) || 0) + 1); if (t.date > x.ult) x.ult = t.date; m.set(k, x);
  }
  for (const x of m.values()) x.txt = [...x.formas].sort((a, b) => b[1] - a[1])[0][0];
  return m;
}
/* la nota tal como la escribió la persona, solo sin espacios de sobra: Caudal sugiere, nunca cambia lo escrito */
function notaCanon(n){ return (n || '').trim().replace(/\s+/g, ' '); }
/* comentarios que la app puso sola: no se sugieren como tuyos */
const NOTAS_APP = new Set(['cuadre de cuenta', 'ajuste de saldo', 'saldo inicial', 'sin identificar cuadre', 'acomodo de plata']);
const notasTuyas = filtro => [...notasUsadas(t => !hiddenTx(t) && (!filtro || filtro(t))).entries()].filter(([k]) => !NOTAS_APP.has(k)).map(([, x]) => x);
/* diferencia entre dos palabras (letras cambiadas, de más o de menos), para reconocer un error de dedo */
function distancia(a, b){
  if (Math.abs(a.length - b.length) > 2) return 9;
  let f = Array.from({ length:b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const g = [i]; for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); f = g; }
  return f[b.length];
}
/* qué tanto se parece un comentario a lo que vas escribiendo (0 = nada) */
function parecido(nota, escrito){
  const n = notaClave(nota), e = notaClave(escrito); if (!e) return 1;
  if (n === e) return 0; if (n.startsWith(e)) return 4; if (n.includes(e)) return 3;
  const pn = n.split(' '), pe = e.split(' ');
  return pe.every(w => pn.some(x => x.startsWith(w) || (w.length > 3 && distancia(w, x.slice(0, w.length)) <= 1) || (w.length >= 5 && distancia(w, x) <= 2))) ? 2 : 0;
}
/* las mejores de una lista según lo escrito; extra desempata a favor de las del mismo tipo y categoría */
function mejores(lista, escrito, extra){
  const reciente = d => d >= iso(new Date(Date.now() - 90 * 864e5)) ? 2 : 1;
  return lista.map(x => ({ x, s:parecido(x.txt, escrito), m:extra && extra.has(x.txt) ? 1 : 0 })).filter(y => y.s)
    .sort((a, b) => b.s - a.s || b.m - a.m || b.x.n * reciente(b.x.ult) - a.x.n * reciente(a.x.ult) || b.x.ult.localeCompare(a.x.ult)).slice(0, 3).map(y => y.x.txt);
}
/* máximo 3, solo mientras escribes: los comentarios tuyos que se parecen, primero los del mismo tipo y categoría.
   Sin escribir no sale nada aquí: arriba están los Rápidos */
function notasSug(){
  if (!F) return [];
  const cat = F.sub || F.parent, escrito = (F.note || '').trim();
  const mismo = t => t.type === F.type && (!cat || t.categoryId === cat || catParentOf(t.categoryId) === cat);
  if (!escrito) return [];
  return mejores(notasTuyas(), escrito, new Set(notasTuyas(mismo).map(x => x.txt)));
}
const catParentOf = id => { const c = cat(id); return c ? c.parentId || c.id : null; };
function notasChips(){
  const l = notasSug(); if (!l.length) return '<div class="chips nsug" id="f-nsug"></div>';
  return '<div class="chips nsug" id="f-nsug">' + l.map(n => '<button type="button" class="chip" data-nsug="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div>';
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-nsug]'); if (!el || !F) return; e.stopPropagation();
  const i = $('#f-note'); F.note = el.dataset.nsug; if (i) { i.value = F.note; notaAlto(i); }
  const box = $('#f-nsug'); if (box) box.outerHTML = notasChips();
}, true);
document.addEventListener('input', e => { if (e.target.id !== 'f-note' || !F) return; F.note = e.target.value; const box = $('#f-nsug'); if (box) box.outerHTML = notasChips(); });

/* ----- comentario de los movimientos con personas (pagar, devolver, te pagó, apartar, deudas nuevas) -----
   Siempre se pide, pero lo escribe la persona: el campo empieza vacío y debajo salen sugerencias: primero las que más
   ha usado con esa persona y ese tipo (tal como las escribe) y al final la de su tipo ("Pago a Laura"…). Solo cambia si la persona
   toca una sugerencia; lo escrito se guarda tal cual. */
function notasPersonaHab(k, n, de, escrito){
  const key = normP(n), por = new Map(deudasTodas().map(it => [it.t.id, it])), sug = notaPersona(k, n, de);
  const suyas = notasTuyas(t => !!t.persona && normP(t.persona) === key && (k === 'mover' || movClase(t, por) === k));
  if ((escrito || '').trim()) { const l = mejores(notasTuyas(), escrito, new Set(suyas.map(x => x.txt))); return l; }
  /* primero los que ya usas con ella; si no hay ninguno, uno de ejemplo */
  const l = mejores(suyas, '');
  return l.length || k === 'mover' ? l : [sug];
}
const chipsPersona = (id, l, val) => l.map(x => '<button type="button" class="chip" data-pnota="' + esc(x) + '" data-pnfor="' + id + '" aria-pressed="' + (notaClave(val) === notaClave(x)) + '">' + esc(x) + '</button>').join('');
function notaPersonaCampo(id, k, n, v, de){
  n = (n || '').trim();
  const val = v || '', l = n ? notasPersonaHab(k, n, de, val) : [];
  return '<div class="field"><label class="label" for="' + id + '">Comentario</label><input class="inp" id="' + id + '" value="' + esc(val) + '" placeholder="Escribe tu comentario" autocomplete="off" autocapitalize="sentences" data-npk="' + esc(k) + '" data-npn="' + esc(n) + '" data-npde="' + esc(de || '') + '">' +
    '<div class="chips" id="' + id + '-sug" style="margin:8px 0 4px">' + chipsPersona(id, l, val) + '</div></div>';
}
document.addEventListener('input', e => { const i = e.target; if (!i.dataset || i.dataset.npk === undefined || !i.dataset.npn) return;
  const box = document.getElementById(i.id + '-sug'); if (box) box.innerHTML = chipsPersona(i.id, notasPersonaHab(i.dataset.npk, i.dataset.npn, i.dataset.npde, i.value), i.value); });
/* lo escrito en el campo, limpio y con su forma habitual ('' si está vacío) */
const notaPersonaLeer = id => { const i = document.getElementById(id); return i ? notaCanon(i.value) : ''; };
document.addEventListener('click', e => {
  const el = e.target.closest('[data-pnota]'); if (!el) return;
  const i = document.getElementById(el.dataset.pnfor); if (!i) return; i.value = el.dataset.pnota;
  el.parentNode.querySelectorAll('[data-pnota]').forEach(b => b.setAttribute('aria-pressed', b === el));
}, true);
