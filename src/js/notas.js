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
/* hasta 6 sugerencias para el formulario abierto */
function notasSug(){
  if (!F) return [];
  const cat = F.sub || F.parent, escrito = notaClave(F.note || '');
  const mismo = t => t.type === F.type && (!cat || t.categoryId === cat || (cat && catParentOf(t.categoryId) === cat));
  let l = [...notasUsadas(mismo).values()];
  if (l.length < 3) l = l.concat([...notasUsadas(t => t.type === F.type).values()].filter(x => !l.some(y => y.txt === x.txt)));
  const reciente = d => d >= iso(new Date(Date.now() - 90 * 864e5)) ? 2 : 1;
  return l.filter(x => x.n >= 2 && (!escrito || (notaClave(x.txt).includes(escrito) && notaClave(x.txt) !== escrito)))
    .sort((a, b) => b.n * reciente(b.ult) - a.n * reciente(a.ult) || b.ult.localeCompare(a.ult)).slice(0, 6).map(x => x.txt);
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
function notasPersonaHab(k, n, de){
  const key = normP(n), por = new Map(deudasTodas().map(it => [it.t.id, it])), sug = notaPersona(k, n, de);
  const l = [...notasUsadas(t => !!t.persona && normP(t.persona) === key && movClase(t, por) === k).values()]
    .sort((a, b) => b.n - a.n || b.ult.localeCompare(a.ult)).map(x => x.txt);
  /* primero los que la persona ya usa con ella (su forma de escribirlos); la de su tipo solo como última opción */
  return l.concat(l.some(x => notaClave(x) === notaClave(sug)) ? [] : [sug]).slice(0, 5);
}
function notaPersonaCampo(id, k, n, v, de){
  n = (n || '').trim();
  const val = v || '', l = n ? notasPersonaHab(k, n, de) : [];
  return '<div class="field"><label class="label" for="' + id + '">Comentario</label><input class="inp" id="' + id + '" value="' + esc(val) + '" placeholder="Escribe tu comentario" autocomplete="off">' +
    (l.length ? '<div class="chips" style="margin:8px 0 4px">' + l.map(x => '<button type="button" class="chip" data-pnota="' + esc(x) + '" data-pnfor="' + id + '" aria-pressed="' + (notaClave(val) === notaClave(x)) + '">' + esc(x) + '</button>').join('') + '</div>' : '') +
    '<span class="tile-s">Escríbelo a tu manera' + (l.length ? ' o toca una sugerencia' : '') + '.</span></div>';
}
/* lo escrito en el campo, limpio y con su forma habitual ('' si está vacío) */
const notaPersonaLeer = id => { const i = document.getElementById(id); return i ? notaCanon(i.value) : ''; };
document.addEventListener('click', e => {
  const el = e.target.closest('[data-pnota]'); if (!el) return;
  const i = document.getElementById(el.dataset.pnfor); if (!i) return; i.value = el.dataset.pnota;
  el.parentNode.querySelectorAll('[data-pnota]').forEach(b => b.setAttribute('aria-pressed', b === el));
}, true);
