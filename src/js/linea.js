/* ---------- Desplegar en la misma pantalla (pedido de Yeferson, 30 dic) ----------
   Las ventanas que suben quedan solo en Inicio, el historial y al agregar o editar un movimiento. En lo demás, lo que se toca se abre ahí
   mismo, uno a la vez; tocarlo otra vez, o tocar otra cosa, lo guarda. Personas sigue con su ventana hasta que se decida cómo cambia.
   Cómo funciona: es la misma hoja (#sheet) con sus mismos campos y botones, pero puesta dentro de la página. Así nada de lo que guarda,
   valida o calcula cambia. LINEA_REGLAS dice qué botones de cada sección se abren así y dónde; un botón nuevo se agrega ahí.
   - modo: 'en' toma el lugar de la fila, 'tras' va debajo de ella, 'antes' va encima, 'tabla' es un renglón nuevo de la tabla.
   - estilo: 'blanca' (carpeta), 'sub' (recuadro dentro de una carpeta abierta), 'gris' (el tono de la tarjeta: Ajustes y Asistente).
   render() redibuja la página, así que antes la hoja se guarda (lineaGuarda) y después vuelve a su lugar (lineaRepone). Si su fila ya
   no existe o se cambió de sección, se cierra. */
const LINEA_FIJAS = [];
let LINEA = null, TOQUE = null, LINEA_SIG = null, LINEA_FLOTO = null;
const deTarjeta = el => el.closest('.card').querySelector('.card-h'), filaSet = el => el.closest('.set,.catord');
const LINEA_REGLAS = [
  ['plan', '[data-pbud],[data-bill],[data-ing]', 'en', 'blanca'],
  ['plan', '[data-newbill],[data-bsug],[data-ingnuevo],[data-ingsug]', 'tras', 'blanca', deTarjeta],
  ['analisis', '.cats [data-cid],[data-pbud],.cui[data-cs]', 'en', 'blanca'],
  ['analisis', '[data-xcell]', 'tabla', 'blanca', el => el.closest('tr')],
  ['cuentas', '.ctab [data-accsheet],.ctab [data-accedit]', 'tras', 'sub', el => el.closest('.ctab')],
  ['cuentas', '.tb-acc [data-accsheet],.tb-acc [data-accedit]', 'tras', 'sub', el => el.closest('.card-h')],
  ['cuentas', '[data-accsheet]', 'tras', 'sub'],
  ['cuentas', '[data-newacc],[data-acomodar],[data-foto]', 'antes', 'blanca', () => $('#ctapila')],
  ['ajustes', '[data-cated],[data-accedit]:not([data-accedit=""]),[data-avedit],[data-avpedit],#copias,#pastejson', 'tras', 'gris', filaSet],
  ['ajustes', '[data-newcat],[data-accedit=""]', 'tras', 'gris', deTarjeta],
  ['ajustes', '[data-avnuevo]', 'tras', 'gris', el => el.closest('.pgroup')],
  ['asistente', '[data-iaver]', 'tras', 'gris'],
  ['asistente', '[data-cierre]', 'tras', 'gris', filaSet],
  ['asistente', '[data-bill],[data-ing]', 'tras', 'gris', el => el.closest('.ase-p')],
];
/* lo que, desde una hoja en línea, sí abre una ventana: movimientos, buscar y lo de una persona. Al cerrarla se vuelve a donde estaba */
const FLOTA = '[data-tx],[data-buscar],[data-dayadd],[data-cqadd],[data-persona],[data-perspagar],[data-dver],[data-dpay]';
const LINEA_CASA = $('#sheet').nextSibling, HOJA_EL = $('#sheet'), HOJA_PADRE = HOJA_EL.parentNode;

/* cómo volver a encontrar el botón tocado después de redibujar: su atributo, su valor y qué número es entre los iguales */
function lineaMarca(el, r){
  const at = [...el.attributes].filter(a => a.name === 'id' || (a.name.startsWith('data-') && (r[1].includes('[' + a.name) || a.name === 'data-cqm')));
  const sel = at.map(a => '[' + a.name + '="' + CSS.escape(a.value) + '"]').join(''), l = lineaIguales(sel); return { sel, i:Math.max(0, l.indexOf(el)) };
}
const lineaIguales = sel => [...document.querySelectorAll('#main ' + sel)].filter(x => !x.closest('.sheet'));
const lineaBoton = l => { const x = lineaIguales(l.sel); return x[l.i] || x[0] || null; };
/* true si la hoja que se va a dibujar queda en la página: para acortar listas largas */
const enLinea = () => !!(LINEA || LINEA_SIG || (TOQUE && Date.now() - TOQUE.t < 1500));
/* los primeros renglones a la vista y el resto tras un despliegue, solo en línea */
const listaCorta = (l, n, que) => !enLinea() || l.length <= n + 1 ? '<div>' + l.map(txRow).join('') + '</div>' : '<div><div>' + l.slice(0, n).map(txRow).join('') + '</div><details class="lmas"><summary><span class="v">Ver los ' + l.length + ' ' + que + '</span><span class="m">Ver menos</span></summary><div>' + l.slice(n).map(txRow).join('') + '</div></details></div>';

function lineaPara(){
  const s = LINEA_SIG, t = TOQUE; LINEA_SIG = null; if (s) return s.vista === ui.view ? s : null;
  TOQUE = null; return t && Date.now() - t.t < 1500 && t.l.vista === ui.view ? { ...t.l, y:t.y } : null;
}
/* pone la hoja en su lugar; false si ya no hay dónde */
function lineaPone(nueva){
  const L = LINEA, sh = HOJA_EL, b = L && L.vista === ui.view && lineaBoton(L), d = b && (L.regla[4] ? L.regla[4](b) : b); if (!d) return false;
  const sola = L.regla[1].includes('.cui') && d.matches('.cui') && tbVecina(d.closest('.card')), f = isDesk() && !sola && d.closest('.tb-f,.tb-cc');
  if (f) for (const c of f.querySelectorAll(f.matches('.tb-f') ? ':scope>.card' : ':scope>.tb-gente,.tb-ctas>:not(.tb-panel)')) if (!c.contains(d) && c !== d) { c.style.height = c.getBoundingClientRect().height + 'px'; c.style.alignSelf = 'start'; LINEA_FIJAS.push(c); }
  if (f && L.modo === 'antes') { d.style.height = d.getBoundingClientRect().height + 'px'; d.style.flex = 'none'; LINEA_FIJAS.push(d); } /* las de al lado no cambian de tamaño */
  if (sola) { document.querySelectorAll('.tb-vez.lado-h').forEach(tbLadoQuita); tbLado(sola, 'lado-h').append(sh); }
  else if (L.modo === 'tabla') { const tr = document.createElement('tr'), td = document.createElement('td'); tr.className = 'linea-tr'; td.colSpan = d.children.length; td.append(sh); tr.append(td); d.after(tr); }
  else if (L.modo === 'antes') d.before(sh); else d.after(sh);
  if (L.modo === 'en' && !sola) d.classList.add('linea-no'); b.setAttribute('aria-expanded', 'true');
  sh.classList.add('linea', 'on'); if (L.estilo === 'blanca') sh.classList.add('folder', 'c-blanco', 'front'); else sh.classList.add(L.estilo);
  sh.setAttribute('role', 'region'); sh.removeAttribute('aria-modal');
  if (nueva && sola) { sh.classList.add('entra'); return true; }
  if (nueva) { const caja = sh.closest('.tb-vez'), ref = L.modo === 'en' || L.modo === 'antes' ? sh : b, y = ref.getBoundingClientRect().top;
    if (L.modo !== 'antes' && L.y !== undefined && Math.abs(y - L.y) > 1) (caja || window).scrollBy(0, y - L.y); /* lo tocado no se mueve de su sitio aunque arriba se haya guardado otra cosa */
    sh.classList.remove('entra'); void sh.offsetWidth; sh.classList.add('entra'); lineaVer(sh, ref); }
  return true;
}
/* si no cabe en lo que se ve, sube la página lo justo, sin esconder nunca su comienzo */
function lineaVer(sh, ref){
  const caja = sh.closest('.tb-vez'); if (caja) { const a = caja.getBoundingClientRect(), b = sh.getBoundingClientRect(), d = b.top - a.top - 10; if (b.bottom > a.bottom || d < 0) caja.scrollBy({ top:d, behavior:'smooth' }); return; }
  const r = sh.getBoundingClientRect(), arriba = Math.min(r.top, ref.getBoundingClientRect().top) - (isDesk() ? 96 : 76), abajo = r.bottom - innerHeight + (isDesk() ? 24 : 110);
  const d = arriba < 0 ? arriba : abajo > 0 ? Math.min(abajo, arriba) : 0; if (Math.abs(d) > 4) window.scrollBy({ top:d, behavior:'smooth' });
}
/* saca la hoja de la página. queda = deja la fila como está (hay una ventana encima y se va a volver) */
function lineaQuita(queda){
  const sh = HOJA_EL, tr = sh.closest('.linea-tr'), lado = sh.closest('.tb-vez.lado-h'); HOJA_PADRE.insertBefore(sh, LINEA_CASA); if (tr && !queda) tr.remove(); if (lado && !queda) tbLadoQuita(lado);
  if (!queda) LINEA_FIJAS.splice(0).forEach(c => { c.style.height = c.style.alignSelf = c.style.flex = ''; });
  sh.classList.remove('linea', 'folder', 'c-blanco', 'front', 'sub', 'gris', 'entra'); sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  if (queda) return; document.querySelectorAll('.linea-no').forEach(x => x.classList.remove('linea-no')); const b = LINEA && lineaBoton(LINEA); if (b) b.setAttribute('aria-expanded', 'false'); return b;
}
/* la usa closeSheet: guarda lo abierto y deja a la vista la fila desde donde se abrió */
function lineaFuera(){
  if (!LINEA) return; const L = LINEA, b = lineaQuita(); LINEA = null; if (!b || L.modo === 'antes' || b.closest('.tb-vez')) return;
  const y = b.getBoundingClientRect().top, tope = isDesk() ? 96 : 76; if (y < tope) window.scrollBy(0, y - tope);
}
const lineaCierra = () => { pilaFuera(); CQ_RET = null; closeSheet(); };
/* alrededor de cualquier redibujo de la página */
function lineaGuarda(){
  if (!LINEA) return null; const a = document.activeElement, y = window.scrollY, tr = HOJA_EL.closest('.linea-tr'), lado = HOJA_EL.closest('.tb-vez.lado-h'), cy = (HOJA_EL.closest('.tb-vez') || {}).scrollTop || 0; let s = null; try { s = [a.selectionStart, a.selectionEnd]; } catch (_) {}
  const f = HOJA_EL.contains(a) ? a : null; LINEA_MUDA = true; HOJA_PADRE.insertBefore(HOJA_EL, LINEA_CASA); LINEA_MUDA = false; if (tr) tr.remove(); if (lado) tbLadoQuita(lado); LINEA_FIJAS.splice(0).forEach(c => { c.style.height = c.style.alignSelf = c.style.flex = ''; }); return { f, s, y, cy };
}
let LINEA_MUDA = false;
function lineaRepone(g){
  if (!g || !LINEA) return; if (!lineaPone(false)) return lineaCierra(); const caja = HOJA_EL.closest('.tb-vez'); if (caja) caja.scrollTop = g.cy;
  if (Math.abs(window.scrollY - g.y) > 1) window.scrollTo(0, g.y); if (g.f && document.activeElement !== g.f) { g.f.focus({ preventScroll:true }); try { if (g.s && g.s[0] !== null) g.f.setSelectionRange(...g.s); } catch (_) {} }
}
/* red de seguridad: si algo borró el pedazo de página donde estaba la hoja, vuelve a su casa para que siempre exista */
new MutationObserver(() => { if (HOJA_EL.isConnected) return; HOJA_PADRE.insertBefore(HOJA_EL, LINEA_CASA); if (LINEA && !HOJA_EL.hidden && !lineaPone(false)) lineaCierra(); }).observe(document.body, { childList:true, subtree:true });

/* antes que nadie: qué se tocó. Si hay algo abierto en línea, tocar su botón lo guarda y tocar otra cosa también, y sigue con lo tocado */
window.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('button,a,[data-day],summary'); if (!el) return;
  if (el.closest('#sheet')) return; TOQUE = null; if (!el.closest('#main,nav,header,.top,.nav')) return; /* la pregunta de plata ajena y los avisos no la cierran */
  const r = el.closest('#main') && LINEA_REGLAS.find(x => x[0] === ui.view && el.matches(x[1])), y = el.getBoundingClientRect().top;
  if (LINEA && !HOJA_EL.hidden) { if (el.id === 'eyebtn' || el.nodeName === 'SUMMARY') return;
    const mismo = r && lineaBoton(LINEA) === el; lineaCierra(); if (mismo) { e.stopPropagation(); e.preventDefault(); return; } }
  if (r) TOQUE = { t:Date.now(), y, l:{ vista:ui.view, regla:r, modo:r[2], estilo:r[3], ...lineaMarca(el, r) } };
}, true);
/* el renglón del título también la guarda */
document.addEventListener('click', e => { if (LINEA && e.target.closest('.sheet.linea>.sheet-h') && !e.target.closest('button')) closeSheet(); });
