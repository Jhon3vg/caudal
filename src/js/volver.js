/* Volver a la ventana anterior (pedido de Yeferson, 28 dic): si desde una ventana de consulta (una persona, una cuenta, una
   categoría, un día, una búsqueda…) se abre un movimiento o un pago, al cerrarlo, guardarlo o borrarlo se vuelve a esa misma
   ventana, ya actualizada, en el punto donde estaba y con lo que estaba desplegado. Nunca se cierra lo que se estaba revisando.
   La nueva sale desde abajo encima de la anterior, que se queda quieta y oscurecida detrás: la pantalla nunca cambia (28 dic).
   Lo que queda detrás es una copia sin ids ni toques (.hojabajo); la hoja real siempre es una sola (#sheet).
   HOJA es la ventana de consulta que se ve; PILA, las que esperan debajo. Al cambiar de sección se olvidan todas. */
let HOJA = null, PILA = [], HOJA_N = 0, HOJA_NUEVA = false;
/* copia quieta de la hoja que se ve */
function hojaCopia(cls){ const sh = $('#sheet'), c = sh.cloneNode(true); c.removeAttribute('id'); c.setAttribute('aria-hidden', 'true'); c.inert = true; c.classList.add(cls); c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
  if (cls === 'hojasale') sh.after(c); else sh.before(c); c.scrollTop = sh.scrollTop; return c; }
/* lo que se ve bajar al cerrar una hoja */
function hojaBaja(){ const sh = $('#sheet'); if (LINEA || sh.hidden || !sh.classList.contains('on')) return; const fx = hojaCopia('hojasale'); requestAnimationFrame(() => fx.classList.remove('on')); setTimeout(() => fx.remove(), 340); }
/* la hoja que se dibuja encima de otra entra desde abajo */
function hojaEntra(){ if (!HOJA_NUEVA) return; HOJA_NUEVA = false; const sh = $('#sheet'); if (sh.hidden || LINEA) return;
  sh.style.transition = 'none'; sh.classList.remove('on'); void sh.offsetWidth; sh.style.transition = ''; sh.scrollTop = 0; requestAnimationFrame(() => requestAnimationFrame(() => { if (!sh.hidden) sh.classList.add('on'); })); }
const pilaSuelta = l => l.forEach(v => v.bajo && v.bajo.remove());
function pilaFuera(){ pilaSuelta(PILA); PILA = []; }
const VUELVE = '[data-tx],[data-dver],[data-dpay],[data-accsheet],[data-accedit],[data-persona],[data-perspagar],[data-ppagar],[data-pnueva],[data-dnueva],[data-acomodar],[data-buscar],[data-cid],[data-cs],[data-cated],[data-dayadd]';
const hojaDet = () => [...$('#sheet').querySelectorAll('details')].map(d => d.open);
function hojaComo(v){ const sh = $('#sheet'); [...sh.querySelectorAll('details')].forEach((d, i) => { if (v.det[i]) d.open = true; }); sh.scrollTop = v.y; }
/* una ventana de consulta sabe volver a abrirse: clave la identifica y estado() guarda lo que se estaba viendo */
function hojaVuelve(clave, abre, estado){
  const i = PILA.findIndex(x => x.clave === clave); let v = null; if (i >= 0) { v = PILA[i]; pilaSuelta(PILA.slice(i)); PILA.length = i; } /* se volvió a ella por otro camino (p. ej. al pagar) */
  HOJA = { clave, abre, estado }; if (v) hojaComo(v);
}
const conVuelta = (nombre, f, clave, estado) => { const abre = (...a) => { const k = nombre + ':' + (clave ? clave(a) : a.join('|')); if (PILA.some(x => x.clave === k)) hojaBaja(); /* se guardó y vuelve a la de atrás */
  const r = f(...a); if (!$('#sheet').hidden) hojaVuelve(k, x => abre(...(x || a)), estado); return r; }; return abre; };
personaSheet = conVuelta('persona', personaSheet); deudaVerSheet = conVuelta('deuda', deudaVerSheet);
catSheet = conVuelta('cat', catSheet); daySheet = conVuelta('dia', daySheet); catsSheet = conVuelta('cats', catsSheet); mesSheet = conVuelta('mes', mesSheet);
accSheet = conVuelta('cuenta', accSheet, a => a[0], () => [CQ && CQ.id, CQ ? CQ.real : null, CQ && CQ.modo]);
budSheet = conVuelta('bud', budSheet); xCellSheet = conVuelta('celda', xCellSheet); /* también se abren en la misma pantalla (linea.js) */
buscarSheet = conVuelta('buscar', buscarSheet, () => '', () => [{ ...BQ }]);
window.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest(LINEA ? VUELVE + ',' + FLOTA : VUELVE); if (!el || !el.closest('#sheet')) return;
  const l = LINEA, flota = l && el.matches(FLOTA); if (flota && (!HOJA || el.dataset.cqadd)) { LINEA_FLOTO = l; $('#sheet').hidden = true; lineaQuita(); LINEA = null; HOJA = null; return; } /* sin a dónde volver, o vuelve sola (CQ_RET) */
  if (!HOJA) return;
  const h = HOJA, n = HOJA_N, v = { clave:h.clave, abre:h.abre, e:h.estado && h.estado(), y:$('#sheet').scrollTop, det:hojaDet(), bajo:l && !flota ? { remove(){} } : hojaCopia('hojabajo'), linea:l }; PILA.push(v); HOJA = null; HOJA_NUEVA = !l || flota;
  if (flota) { $('#sheet').hidden = true; lineaQuita(true); LINEA = null; } /* la ventana sube y atrás queda la copia */
  /* si el botón no abrió nada, todo sigue como estaba */
  setTimeout(() => { HOJA_NUEVA = false; if (flota && $('#sheet').hidden && PILA[PILA.length - 1] === v) { PILA.pop(); v.bajo.remove(); LINEA = l; $('#sheet').hidden = false; lineaPone(); HOJA = h; return; }
    if (HOJA_N === n && !$('#sheet').hidden && PILA[PILA.length - 1] === v) { PILA.pop(); v.bajo.remove(); HOJA = h; } }, 0);
}, true);
/* la llama closeSheet: espera a que termine lo que la cerró (guardar, borrar) y, si no se abrió otra, vuelve */
function hojaVolver(){
  HOJA = null; if (!PILA.length) return;
  queueMicrotask(() => { const sh = $('#sheet'), sc = $('#scrim'); if (!sh.hidden || !PILA.length) return; const v = PILA.pop(); LINEA_SIG = v.linea || null; TOQUE = null; v.abre(v.e); LINEA_SIG = null; v.bajo.remove(); if (sh.hidden) return; if (LINEA) return hojaComo(v);
    /* aparece de una vez debajo de la que baja, sin animación */
    sh.style.transform = ''; sh.style.transition = sc.style.transition = 'none'; sh.classList.add('on', 'hojavuelve'); sc.classList.add('on'); hojaComo(v); void sh.offsetWidth; sh.style.transition = sc.style.transition = ''; });
}
